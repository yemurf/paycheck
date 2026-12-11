// 급여명세서 대조 결과 저장·조회 (lib/payslip-results.ts). Supabase 요청은 fetch를 흉내 내서 확인한다(saved-results.test.ts와 같은 방식).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOCK_EXTRACTION } from "./mock-extraction";
import { MOCK_PAYSLIP } from "./mock-payslip";
import {
  buildPayslipRow,
  deleteAllPayslipResults,
  deletePayslipResult,
  getPayslipResult,
  listPayslipResults,
  payMonthOf,
  saveAfterCheck,
  savePayslipResult,
  setPayslipResolved,
  summarizePayslip,
} from "./payslip-results";
import { checkPayslip } from "../rules/payslip";

const USER = "kakao:12345";
const CONTRACT = "5b1f6c1e-0000-4000-8000-000000000001";
const ID = "7c2e8d3f-0000-4000-8000-000000000009";
type Call = { url: string; method: string; headers: Record<string, string>; body?: Record<string, unknown> };
let calls: Call[];
// 주소에 따라 다른 값을 돌려줄 수 있게 함수로 둔다
let reply: (url: string, method: string) => { status?: number; body: unknown };

beforeEach(() => {
  calls = [];
  reply = () => ({ body: [] });
  vi.stubEnv("SUPABASE_URL", "https://test.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_test");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const method = init.method ?? "GET";
    calls.push({
      url,
      method,
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(init.body as string) : undefined,
    });
    const { status = 200, body } = reply(url, method);
    return new Response(JSON.stringify(body), { status });
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const checked = () => checkPayslip({ contract: MOCK_EXTRACTION, weeklyHours: null, payslip: MOCK_PAYSLIP });
const row = (overrides: Record<string, unknown> = {}) => ({
  ...buildPayslipRow(USER, CONTRACT, checked(), "2023-08", new Date("2026-12-11T01:00:00Z")),
  id: ID,
  ...overrides,
});

// 값 안의 모든 키(깊이 상관없이)
function allKeys(value: unknown, keys = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => allKeys(v, keys));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      keys.add(k);
      allKeys(v, keys);
    }
  }
  return keys;
}

describe("일한 달", () => {
  it("달을 두 자리로 채운다", () => {
    expect(payMonthOf({ year: 2026, month: 3 })).toBe("2026-03");
    expect(payMonthOf({ year: 2026, month: 11 })).toBe("2026-11");
  });

  it("연도나 달을 모르거나 범위 밖이면 null", () => {
    expect(payMonthOf({ year: null, month: 3 })).toBeNull();
    expect(payMonthOf({ year: 2026, month: null })).toBeNull();
    expect(payMonthOf({ year: 2026, month: 13 })).toBeNull();
    expect(payMonthOf({ year: 2026, month: 0 })).toBeNull();
  });
});

describe("저장하는 값", () => {
  it("명세서에서 읽은 값(항목 이름, 지급일, 금액 칸)은 넣지 않는다", () => {
    const built = buildPayslipRow(USER, CONTRACT, checked(), "2023-08");
    expect(Object.keys(built).sort()).toEqual(
      ["contract_id", "created_at", "notice", "pay_month", "resolved_rules", "results", "rules_version", "shortfall", "user_id"].sort(),
    );
    const keys = allKeys(built);
    for (const field of Object.keys(MOCK_PAYSLIP)) expect(keys).not.toContain(field); // earnings, pay_date, hourly_wage …
  });

  it("판정 결과는 서버가 계산한 것을 AI 설명만 빼고 통째로 넣는다", () => {
    const result = checked();
    const withExplanation = { ...result, results: result.results.map((r) => ({ ...r, explanation: "AI 설명" })) };
    const built = buildPayslipRow(USER, CONTRACT, withExplanation, "2023-08");
    expect(built.results.every((r) => !("explanation" in r))).toBe(true);
    expect(built.results).toEqual(result.results);
    expect(built.shortfall).toBe(result.shortfall);
    expect(built.rules_version).toBe(result.version);
  });

  it("다시 대조해 덮어쓸 때 맨 위로 오고 해결 표시가 비게, 저장한 때를 지금으로 해결 표시를 빈 목록으로 넣는다", () => {
    const now = new Date("2026-12-11T01:00:00Z");
    const built = buildPayslipRow(USER, CONTRACT, checked(), "2023-08", now);
    expect(built.created_at).toBe(now.toISOString());
    expect(built.resolved_rules).toEqual([]);
  });
});

describe("Supabase 요청", () => {
  it("저장은 같은 계약서·같은 달이면 덮어쓰고(on_conflict, merge-duplicates), 내 user_id로 넣는다", async () => {
    reply = () => ({ body: [row()] });
    const item = await savePayslipResult(USER, CONTRACT, checked(), "2023-08");
    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe("https://test.supabase.co/rest/v1/payslip_results?on_conflict=user_id,contract_id,pay_month");
    expect(calls[0].headers.Prefer).toContain("resolution=merge-duplicates");
    expect(calls[0].headers.Prefer).toContain("return=representation");
    expect(calls[0].body?.user_id).toBe(USER);
    expect(calls[0].body?.contract_id).toBe(CONTRACT);
    expect(calls[0].body).not.toHaveProperty("id"); // 덮어써도 줄의 id(상세 주소)는 그대로
    expect(item.id).toBe(ID);
  });

  it("목록, 조회, 지우기, 해결 표시는 모두 내 user_id로 거른다 (남의 결과를 못 본다)", async () => {
    reply = (url) =>
      url.includes("check_results")
        ? { body: [{ created_at: "2026-11-06T01:00:00Z", contract: { workplace: "카페 봄날" } }] }
        : { body: [row()] };
    await listPayslipResults(USER);
    await getPayslipResult(USER, ID);
    await deletePayslipResult(USER, ID);
    await deleteAllPayslipResults(USER);
    const problem = row().results.find((r) => r.status !== "ok")!;
    await setPayslipResolved(USER, ID, problem.id, true);
    expect(calls.length).toBeGreaterThanOrEqual(7);
    for (const c of calls) expect(c.url).toContain("user_id=eq.kakao%3A12345");
  });

  it("목록은 최근 100개를 최근 것부터 읽는다", async () => {
    reply = () => ({ body: [row()] });
    const [item] = await listPayslipResults(USER);
    expect(calls[0].url).toContain("order=created_at.desc");
    expect(calls[0].url).toContain("limit=100");
    expect(item.payMonth).toBe("2023-08");
  });

  it("탈퇴하면 내 user_id의 대조 결과만 모두 지운다", async () => {
    reply = () => ({ body: [{ id: "a" }, { id: "b" }, { id: "c" }] });
    expect(await deleteAllPayslipResults(USER)).toBe(3);
    expect(calls[0].method).toBe("DELETE");
    expect(calls[0].url).toContain("payslip_results?user_id=eq.kakao%3A12345");
  });

  it("user_id가 비었으면 표 전체를 지우지 않게 요청하지 않는다", async () => {
    await expect(deleteAllPayslipResults("")).rejects.toThrow();
    await expect(savePayslipResult("", CONTRACT, checked(), "2023-08")).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });

  it("없는 결과는 null, 지운 게 없으면 false", async () => {
    expect(await getPayslipResult(USER, ID)).toBeNull();
    expect(await deletePayslipResult(USER, ID)).toBe(false);
  });

  it("상세는 판정 결과를 다시 짜고, 계약서를 한 번 더 읽어 가게 이름을 채운다", async () => {
    const result = checked();
    reply = (url) =>
      url.includes("check_results")
        ? { body: [{ created_at: "2026-11-06T01:00:00Z", contract: { workplace: "카페 봄날" } }] }
        : { body: [row()] };
    const item = await getPayslipResult(USER, ID);
    expect(calls[1].url).toContain(`check_results?id=eq.${CONTRACT}`);
    expect(item?.result.results).toEqual(result.results);
    expect(item?.result.shortfall).toBe(result.shortfall);
    expect(item?.result.version).toBe(result.version);
    expect(item?.contract).toEqual({ workplace: "카페 봄날", createdAt: "2026-11-06T01:00:00Z" });
  });

  it("짝인 계약서가 없으면 없는 것으로 본다", async () => {
    reply = (url) => (url.includes("check_results") ? { body: [] } : { body: [row()] });
    expect(await getPayslipResult(USER, ID)).toBeNull();
  });
});

describe("대조한 뒤 저장", () => {
  it("저장하면 saved와 대조 결과 id, 일한 달을 준다", async () => {
    reply = () => ({ body: [row()] });
    expect(await saveAfterCheck(USER, CONTRACT, checked(), { year: 2023, month: 8 })).toEqual({
      status: "saved",
      id: ID,
      payMonth: "2023-08",
    });
  });

  it("일한 달을 모르면 저장 요청을 하지 않고 no-month", async () => {
    expect(await saveAfterCheck(USER, CONTRACT, checked(), { year: 2023, month: null })).toEqual({ status: "no-month" });
    expect(calls).toHaveLength(0);
  });

  it("DB 환경변수가 없으면 던지지 않고 failed (대조 결과는 그대로 줄 수 있다)", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    expect(await saveAfterCheck(USER, CONTRACT, checked(), { year: 2023, month: 8 })).toEqual({ status: "failed" });
  });

  it("DB가 오류를 내도(예: SQL을 실행하지 않아 표가 없음) failed", async () => {
    reply = () => ({ status: 404, body: { code: "42P01", message: 'relation "public.payslip_results" does not exist' } });
    expect(await saveAfterCheck(USER, CONTRACT, checked(), { year: 2023, month: 8 })).toEqual({ status: "failed" });
  });
});

describe("목록 요약", () => {
  it("기준과 달라요·확인이 필요해요 항목만 판정 순서대로, 덜 받은 금액이 있으면 같이 준다", () => {
    const built = row();
    const summary = summarizePayslip(built);
    const expected = built.results
      .filter((r) => r.status !== "ok")
      .map((r) => ({
        ruleId: r.id,
        status: r.status,
        title: r.title,
        summary: r.summary,
        ...(r.shortfall != null && { shortfall: r.shortfall }),
        ...(r.request && { request: r.request }),
      }));
    expect(expected.length).toBeGreaterThan(0); // 샘플 명세서에는 확인이 필요한 항목이 있다
    expect(summary.issues).toEqual(expected);
    expect(summary.counts.problem + summary.counts.check + summary.counts.ok).toBe(built.results.length);
    expect(summary.contractId).toBe(CONTRACT);
  });

  it("사장님께 보낼 문장은 저장한 판정 결과의 것을 그대로 싣는다 (F 묶음 전체 복사)", () => {
    const built = row();
    const issues = summarizePayslip(built).issues;
    expect(issues.length).toBeGreaterThan(0);
    for (const issue of issues) expect(issue.request).toBe(built.results.find((r) => r.id === issue.ruleId)!.request);
  });

  it("문장이 생기기 전에 저장한 결과에는 request 칸이 없다 (다시 채우지 않는다)", () => {
    const built = row();
    const old = { ...built, rules_version: "2026-12-10", results: built.results.map((r) => ({ ...r, request: undefined })) };
    const summary = summarizePayslip(old);
    for (const issue of summary.issues) expect("request" in issue).toBe(false);
    // 판정은 그대로
    expect(summary.issues.map((i) => i.summary)).toEqual(summarizePayslip(built).issues.map((i) => i.summary));
  });

  it("해결한 항목을 resolved로 준다", () => {
    expect(summarizePayslip(row({ resolved_rules: ["P3"] })).resolved).toEqual(["P3"]);
  });
});

describe("해결됐어요", () => {
  it("읽은 뒤 그 규칙을 더해 PATCH한다", async () => {
    const problem = row().results.find((r) => r.status !== "ok")!;
    reply = (_url, method) => (method === "GET" ? { body: [row({ resolved_rules: [] })] } : { body: [{ id: ID }] });
    expect(await setPayslipResolved(USER, ID, problem.id, true)).toEqual([problem.id]);
    expect(calls[1].method).toBe("PATCH");
    expect(calls[1].url).toContain(`id=eq.${ID}`);
    expect(calls[1].body).toEqual({ resolved_rules: [problem.id] });
  });

  it("문제 없어요 항목은 null이고 쓰지 않는다", async () => {
    const ok = row().results.find((r) => r.status === "ok")!;
    reply = () => ({ body: [row()] });
    expect(await setPayslipResolved(USER, ID, ok.id, true)).toBeNull();
    expect(calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
  });

  it("대조 결과가 없거나 내 것이 아니면 null", async () => {
    expect(await setPayslipResolved(USER, ID, "P1", true)).toBeNull();
    expect(calls).toHaveLength(1);
  });
});
