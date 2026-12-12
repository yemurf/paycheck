// 로그인한 화면을 DB 없이 여는 가짜 서버 (docs/plan-refactor-perf.md 3.1절).
// 이 앱은 로그인 여부와 저장한 데이터를 모두 브라우저에서 /api로 불러온다. 그 요청을 가로채(page.route) 메모리의 줄로 답한다.
// 답은 실제 서버가 쓰는 함수로 만든다(summarize, buildRow, summarizePayslip, checkPayslip, nextResolved …).
// 손으로 적은 응답이 아니라서, 서버의 응답 모양이 바뀌면 화면 테스트도 바뀐 모양을 받는다.
// 여기서 흉내 내는 것은 DB에서 줄을 읽고 쓰는 부분과 로그인 확인뿐이다. 라우트 자체(상태 코드, 헤더)는 PR 5의 라우트 테스트가 본다.
import { randomUUID } from "node:crypto";
import type { Page, Route } from "@playwright/test";
import { CheckRequestSchema } from "../lib/contract-schema";
import { parseIssueKey, nextResolved } from "../lib/issue-key";
import {
  buildPayslipRow,
  payMonthOf,
  summarizePayslip,
  type PayslipCheckResponse,
  type SavedPayslipDetail,
} from "../lib/payslip-results";
import { CheckablePayslipSchema } from "../lib/payslip-schema";
import { buildRow, summarize, type SavedDetail } from "../lib/saved-results";
import { checkPayslip } from "../rules/payslip";
import type { ContractRow, PayslipRow, User } from "./fixtures";

// 가로챈 요청 하나. 테스트가 "무엇을 보냈는지"를 확인할 때 쓴다
export type Call = { method: string; path: string; body: unknown };

type Reply = { status: number; body: unknown };

const data = (body: unknown, status = 200): Reply => ({ status, body: { data: body } });
const fail = (status: number, code: string, message: string): Reply => ({ status, body: { error: { code, message } } });
const LOGIN_REQUIRED = fail(401, "LOGIN_REQUIRED", "로그인이 필요해요.");

// 여기서 답하지 않고 넘기는 요청.
// - /api/extract, /api/check, /api/payslip/extract: 실제 서버로 간다. DB 없이 도는 것들이다(모의 AI).
//   /api/payslip/extract는 로그인 쿠키를 확인한다. 쿠키는 support.ts의 signIn이 넣는다.
// - /api/visit: support.ts의 guard가 막는다
const PASS_THROUGH = ["/api/extract", "/api/check", "/api/payslip/extract", "/api/visit"];

export class FakeServer {
  user: User | null = null;
  contracts: ContractRow[] = [];
  payslips: PayslipRow[] = [];
  calls: Call[] = [];
  // 미리 정해 둔 실패. 예: fail("GET /api/results", 500). 한 번 정하면 clearFailures()까지 계속 실패한다
  private failures = new Map<string, Reply>();
  // 가짜 서버가 모르는 /api 요청. 하나라도 있으면 테스트가 실패한다(support.ts의 api 픽스처).
  // 화면이 새 API를 부르기 시작했는데 테스트가 실제 서버(DB 없음)의 503을 받으며 조용히 지나가는 일을 막는다
  unexpected: string[] = [];

  constructor(private page: Page) {}

  // 요청 가로채기를 건다. 로그인한 사람과 저장해 둔 줄을 넘긴다. user가 null이면 로그인 전이다.
  async start({ user, contracts = [], payslips = [] }: { user: User | null; contracts?: ContractRow[]; payslips?: PayslipRow[] }) {
    this.user = user;
    this.contracts = contracts;
    this.payslips = payslips;
    await this.page.route("**/api/**", (route) => this.handle(route));
  }

  fail(request: string, status: number, message = "잠시 후 다시 시도해 주세요.") {
    this.failures.set(request, fail(status, status === 503 ? "DB_UNAVAILABLE" : "DB_ERROR", message));
  }

  clearFailures() {
    this.failures.clear();
  }

  // 지금까지 가로챈 요청 가운데 method와 path가 같은 것
  callsTo(method: string, path: string): Call[] {
    return this.calls.filter((c) => c.method === method && c.path === path);
  }

  private async handle(route: Route) {
    const request = route.request();
    const method = request.method();
    const path = new URL(request.url()).pathname;

    if (PASS_THROUGH.includes(path)) return route.fallback();
    // 로그아웃은 form으로 보내는 페이지 이동이다. 실제 서버가 쿠키를 지우고 첫 화면으로 보낸다. 여기서는 로그인만 푼다
    if (method === "POST" && path === "/api/auth/logout") {
      this.calls.push({ method, path, body: null });
      this.user = null;
      return route.fallback();
    }

    let body: unknown = null;
    try {
      body = request.postDataJSON();
    } catch {
      // JSON이 아닌 본문은 null로 둔다 (서버도 받지 않는다)
    }
    this.calls.push({ method, path, body });

    const reply = this.failures.get(`${method} ${path}`) ?? this.reply(method, path, body, request.headers()["content-type"]);
    if (!reply) {
      this.unexpected.push(`${method} ${path}`);
      return route.fulfill({ status: 501, json: { error: { code: "NOT_FAKED", message: "가짜 서버가 모르는 요청이에요." } } });
    }
    return route.fulfill({ status: reply.status, json: reply.body, headers: { "Cache-Control": "no-store" } });
  }

  private reply(method: string, path: string, body: unknown, contentType = ""): Reply | null {
    const user = this.user;
    // "/api/results/:id" → ["results", ":id"]. 줄 하나를 가리키는 주소는 `${method} /api/results/:id` 모양으로 견준다
    const [group, id, ...rest] = path.split("/").slice(2);
    const one = id !== undefined && rest.length === 0 ? `${method} /api/${group}/:id` : null;

    if (method === "GET" && path === "/api/auth/me") return data({ user });
    if (!user) return LOGIN_REQUIRED;
    const isJson = contentType.toLowerCase().startsWith("application/json");

    // 계약서 점검 결과 (app/api/results)
    if (method === "GET" && path === "/api/results") {
      return data({ items: this.sorted(this.contracts).slice(0, 50).map(summarize) });
    }
    if (one === "GET /api/results/:id") {
      const row = this.contract(id);
      return row ? data({ item: this.contractDetail(row) }) : fail(404, "NOT_FOUND", "저장한 결과를 찾지 못했어요.");
    }
    if (one === "PUT /api/results/:id") {
      const row = this.contract(id);
      if (!row) return fail(404, "NOT_FOUND", "저장한 결과를 찾지 못했어요.");
      const parsed = CheckRequestSchema.safeParse(body);
      if (!parsed.success) return fail(400, "BAD_REQUEST", "고친 내용을 다시 확인해 주세요.");
      // 서버의 updateResult와 같다: 고친 내용으로 다시 판정하고, 저장한 날짜와 주인은 그대로, 해결 표시는 비운다
      Object.assign(row, { ...buildRow(user.id, parsed.data), resolved_rules: [] });
      return data({ item: summarize(row) });
    }
    if (one === "DELETE /api/results/:id") {
      if (!this.contract(id)) return fail(404, "NOT_FOUND", "저장한 결과를 찾지 못했어요.");
      this.contracts = this.contracts.filter((c) => c.id !== id);
      this.payslips = this.payslips.filter((p) => p.contract_id !== id); // DB의 on delete cascade
      return data({ deleted: true });
    }

    // 급여명세서 대조 결과 (app/api/payslips)
    if (method === "GET" && path === "/api/payslips") {
      return data({ items: this.sorted(this.payslips).slice(0, 100).map(summarizePayslip) });
    }
    if (one === "GET /api/payslips/:id") {
      const item = this.payslipDetail(id);
      return item ? data({ item }) : fail(404, "NOT_FOUND", "저장한 계산 결과를 찾지 못했어요.");
    }
    if (one === "DELETE /api/payslips/:id") {
      if (!this.payslips.some((p) => p.id === id)) return fail(404, "NOT_FOUND", "저장한 계산 결과를 찾지 못했어요.");
      this.payslips = this.payslips.filter((p) => p.id !== id);
      return data({ deleted: true });
    }

    // 대조하고 저장하기 (app/api/payslip/check). 계약 내용은 브라우저가 보낸 것이 아니라 저장해 둔 줄에서 꺼낸다
    if (method === "POST" && path === "/api/payslip/check") {
      const { contractId, payslip } = (body ?? {}) as { contractId?: string; payslip?: unknown };
      const parsed = CheckablePayslipSchema.safeParse(payslip);
      if (!contractId || !parsed.success) return fail(400, "BAD_REQUEST", "입력한 내용을 다시 확인해 주세요.");
      const row = this.contract(contractId);
      if (!row) return fail(404, "NOT_FOUND", "저장한 계약서를 찾지 못했어요.");
      const result = checkPayslip({ contract: row.contract, weeklyHours: row.weekly_hours, payslip: parsed.data });
      const payMonth = payMonthOf(parsed.data.work_month);
      if (!payMonth) return data({ ...result, saved: { status: "no-month" } } satisfies PayslipCheckResponse);
      // 같은 계약서의 같은 달은 덮어쓴다. 줄의 id는 그대로다
      const old = this.payslips.find((p) => p.contract_id === row.id && p.pay_month === payMonth);
      const saved: PayslipRow = { id: old?.id ?? randomUUID(), ...buildPayslipRow(user.id, row.id, result, payMonth) };
      this.payslips = [...this.payslips.filter((p) => p !== old), saved];
      return data({ ...result, saved: { status: "saved", id: saved.id, payMonth } } satisfies PayslipCheckResponse);
    }

    // 해결됐어요 (app/api/issues/resolve)
    if (method === "POST" && path === "/api/issues/resolve") {
      const { key, resolved } = (isJson ? (body ?? {}) : {}) as { key?: unknown; resolved?: unknown };
      const parsed = typeof key === "string" && typeof resolved === "boolean" ? parseIssueKey(key) : null;
      if (!parsed || typeof resolved !== "boolean") return fail(400, "BAD_REQUEST", "어떤 항목인지 알 수 없어요.");
      const row = parsed.kind === "contract" ? this.contract(parsed.docId) : this.payslips.find((p) => p.id === parsed.docId);
      const results = row && ("result" in row ? row.result.results : row.results);
      const next = row && results ? nextResolved(results, row.resolved_rules, parsed.ruleId, resolved) : null;
      if (!row || !next) return fail(404, "NOT_FOUND", "이 항목을 찾지 못했어요.");
      row.resolved_rules = next;
      return data({ key, resolved });
    }

    // 탈퇴 (app/api/auth/withdraw): 저장한 것을 모두 지우고 로그인을 푼다
    if (method === "POST" && path === "/api/auth/withdraw") {
      if (!isJson || (body as { confirm?: unknown } | null)?.confirm !== true) return fail(400, "BAD_REQUEST", "탈퇴 확인이 필요해요.");
      const deleted = this.contracts.length;
      const deletedPayslips = this.payslips.length;
      const provider = user.id.startsWith("google:") ? "google" : "kakao";
      this.contracts = [];
      this.payslips = [];
      this.user = null;
      return data({ withdrawn: true, deleted, deletedPayslips, provider, unlinked: provider === "kakao" });
    }

    return null;
  }

  private contract(id: string): ContractRow | undefined {
    return this.contracts.find((c) => c.id === id);
  }

  // 최근에 저장한 것부터 (서버의 order=created_at.desc)
  private sorted<T extends { created_at: string }>(rows: T[]): T[] {
    return [...rows].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }

  // lib/saved-results.ts의 getResult가 돌려주는 모양
  private contractDetail(row: ContractRow): SavedDetail {
    return { ...summarize(row), contract: row.contract, weeklyHours: row.weekly_hours, minor: row.minor, result: row.result };
  }

  // lib/payslip-results.ts의 getPayslipResult가 돌려주는 모양. 짝인 계약서가 없으면 없는 것으로 본다
  private payslipDetail(id: string): SavedPayslipDetail | null {
    const row = this.payslips.find((p) => p.id === id);
    const contract = row && this.contract(row.contract_id);
    if (!row || !contract) return null;
    return {
      ...summarizePayslip(row),
      result: {
        results: row.results,
        shortfall: row.shortfall,
        ...(row.notice != null && { notice: row.notice }),
        version: row.rules_version,
      },
      contract: { workplace: contract.contract.workplace ?? null, createdAt: contract.created_at },
    };
  }
}
