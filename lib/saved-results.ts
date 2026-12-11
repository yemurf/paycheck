// 로그인한 사용자의 점검 결과 저장·조회. 급여명세서 대조(2단계)는 여기 저장한 계약 내용을 기준으로 한다.
import { z } from "zod";
import { CheckableContractSchema } from "./contract-schema";
import type { ContractExtraction } from "./contract-schema";
import { db, DbError, eq } from "./db";
import { nextResolved } from "./issue-key";
import { checkContract, refreshRequests, type CheckResult, type RuleId, type Status } from "../rules";
import { contractWeeklyMinutes } from "../rules/payslip/helpers";

export type SaveInput = { contract: ContractExtraction; weeklyHours?: number | null; minor?: boolean };

// 저장하는 계약 내용. 근거 문장(evidence)과 흐릿한 항목 목록은 판정·대조에 필요 없고,
// 근거 문장에는 이름 같은 개인정보가 섞일 수 있어서 뺀다.
export type SavedContract = Omit<ContractExtraction, "evidence" | "low_confidence_fields">;

export function toSavedContract(c: ContractExtraction): SavedContract {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- 저장하지 않을 필드를 빼낸다
  const { evidence, low_confidence_fields, ...rest } = c;
  return rest;
}

type Row = {
  id: string;
  user_id: string;
  created_at: string;
  rules_version: string;
  contract: SavedContract;
  weekly_hours: number | null;
  minor: boolean;
  result: CheckResult;
  resolved_rules?: string[]; // "해결됐어요"를 누른 항목. 예: ["R2"]. DB 기본값은 빈 배열
};

// 사장님께 말할 것(홈, /issues)에 보여 줄 항목: "기준과 달라요"와 "확인이 필요해요"만.
// 제목과 한 줄 요약은 판정 결과(RuleResult)의 것을 그대로 쓴다. 화면에서 다시 지어내지 않는다(결과 화면과 같은 말이어야 한다).
// request: 사장님께 보낼 문장. /issues의 전체 문장 복사(F 묶음, docs/plan-copy-all.md)가 모은다. 문장이 없는 항목에는 칸이 없다.
export type SavedIssue = { ruleId: RuleId; status: Exclude<Status, "ok">; title: string; summary: string; request?: string };

// 목록에 보여줄 요약. 내 계약서 카드는 급여명세서를 무엇과 대조하는지(시급, 주 근로시간, 주휴수당, 수습)를 보여준다.
export type SavedSummary = {
  id: string;
  createdAt: string;
  workplace: string | null;
  wage: SavedContract["wage"];
  period: SavedContract["contract_period"];
  weeklyMinutes: number | null; // 주 근로시간(분). 급여명세서 대조와 같은 함수로 구한다. 모르면 null
  probation: SavedContract["probation"];
  counts: Record<Status, number>;
  issues: SavedIssue[]; // 판정 결과와 같은 순서: 기준과 달라요 → 확인이 필요해요. 해결한 것도 들어 있다(거르는 것은 화면 쪽)
  resolved: RuleId[]; // "해결됐어요"를 누른 항목
  rulesVersion: string;
};

export type SavedDetail = SavedSummary & {
  contract: SavedContract;
  weeklyHours: number | null;
  minor: boolean;
  result: CheckResult;
};

// 사장님께 보낼 문장은 상세 화면(components/issues/IssueDetail.tsx)과 같은 refreshRequests로 채운다.
// 문장이 생기기 전에 저장한 계약서에도 지금 규칙의 문장이 실리고, 목록에서 모은 문장과 상세의 문장이 같다.
// 판정(상태·제목·요약·개수)은 저장한 그대로다. 문장만 채운다.
export function summarize(
  row: Pick<Row, "id" | "created_at" | "contract" | "weekly_hours" | "result" | "rules_version" | "resolved_rules"> &
    Partial<Pick<Row, "minor">>,
): SavedSummary {
  const counts: Record<Status, number> = { problem: 0, check: 0, ok: 0 };
  const issues: SavedIssue[] = [];
  for (const r of withRequests(row).results) {
    counts[r.status]++;
    if (r.status !== "ok") {
      issues.push({ ruleId: r.id, status: r.status, title: r.title, summary: r.summary, ...(r.request && { request: r.request }) });
    }
  }
  return {
    id: row.id,
    createdAt: row.created_at,
    workplace: row.contract.workplace,
    wage: row.contract.wage,
    period: row.contract.contract_period,
    weeklyMinutes: contractWeeklyMinutes(row.contract, row.weekly_hours),
    probation: row.contract.probation,
    counts,
    issues,
    resolved: (row.resolved_rules ?? []) as RuleId[],
    rulesVersion: row.rules_version,
  };
}

// 저장한 판정 결과에 지금 규칙의 사장님께 보낼 문장을 채운다. 다시 판정하지 못하면(예전 모양의 계약 내용) 저장한 것 그대로.
function withRequests(row: Pick<Row, "created_at" | "contract" | "weekly_hours" | "result"> & Partial<Pick<Row, "minor">>): CheckResult {
  try {
    return refreshRequests(
      row.result,
      {
        contract: { ...row.contract, evidence: [], low_confidence_fields: [] },
        weeklyHours: row.weekly_hours,
        minor: row.minor ?? false,
      },
      new Date(row.created_at),
    );
  } catch {
    return row.result;
  }
}

// 판정은 브라우저가 보낸 결과를 믿지 않고 서버에서 규칙 코드로 다시 한다. AI 설명은 저장하지 않는다.
export function buildRow(userId: string, input: SaveInput) {
  const result = checkContract({ contract: input.contract, weeklyHours: input.weeklyHours, minor: input.minor ?? false });
  return {
    user_id: userId,
    rules_version: result.ruleset.version,
    contract: toSavedContract(input.contract),
    weekly_hours: input.weeklyHours ?? null,
    minor: input.minor ?? false,
    result,
  };
}

export async function saveResult(userId: string, input: SaveInput): Promise<SavedSummary> {
  const [row] = await db<Row[]>("check_results", { method: "POST", body: buildRow(userId, input), prefer: "return=representation" });
  return summarize(row);
}

export async function listResults(userId: string): Promise<SavedSummary[]> {
  const rows = await db<Row[]>(
    `check_results?user_id=${eq(userId)}&select=id,created_at,contract,weekly_hours,minor,result,rules_version,resolved_rules&order=created_at.desc&limit=50`,
  );
  return rows.map(summarize);
}

// 다른 사람의 결과는 id를 알아도 못 보게 user_id를 같이 건다
export async function getResult(userId: string, id: string): Promise<SavedDetail | null> {
  const rows = await db<Row[]>(`check_results?id=${eq(id)}&user_id=${eq(userId)}&select=*&limit=1`);
  const row = rows[0];
  if (!row) return null;
  return { ...summarize(row), contract: row.contract, weeklyHours: row.weekly_hours, minor: row.minor, result: row.result };
}

export async function deleteResult(userId: string, id: string): Promise<boolean> {
  const rows = await db<Row[]>(`check_results?id=${eq(id)}&user_id=${eq(userId)}`, {
    method: "DELETE",
    prefer: "return=representation",
  });
  return rows.length > 0;
}

// 저장·고치기 요청의 모양 (POST /api/results, PUT /api/results/:id). 점검 요청(app/api/check)과 같은 값을 받는다.
export const SaveRequestSchema = z.object({
  contract: CheckableContractSchema,
  weeklyHours: z.number().min(0).max(168).nullable().optional(),
  minor: z.boolean().optional(),
});

// 저장한 계약 내용을 고친다. 판정 결과는 따로 고칠 수 없고, 고친 내용으로 서버가 다시 판정해서 함께 바꾼다.
// 그래서 계약 내용과 결과가 어긋난 채로 남지 않는다. 판정 기준 버전도 지금 것으로 바뀐다.
// 저장한 날짜(created_at)와 주인(user_id)은 그대로 둔다. 내 결과가 아니거나 없으면 null.
// 다시 판정했으니 "해결됐어요" 표시도 비운다. 이 계약서로 대조한 급여명세서 결과는 PUT 처리(app/api/results/[id])가 지운다.
export async function updateResult(userId: string, id: string, input: SaveInput): Promise<SavedSummary | null> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- 주인은 바꾸지 않으니 고칠 값에서 뺀다
  const { user_id, ...patch } = buildRow(userId, input);
  const rows = await db<Row[]>(`check_results?id=${eq(id)}&user_id=${eq(userId)}`, {
    method: "PATCH",
    body: { ...patch, resolved_rules: [] },
    prefer: "return=representation",
  });
  return rows[0] ? summarize(rows[0]) : null;
}

// 계약서 점검 항목의 "해결됐어요"를 켜거나 끈다. 읽고 → 고쳐서 → 쓴다(그 규칙이 problem·check인지 확인해야 해서).
// 계약서가 없거나 내 것이 아니거나, 그 규칙이 판정 결과에 없거나 "문제 없어요"이면 null.
export async function setResolved(userId: string, contractId: string, ruleId: RuleId, resolved: boolean): Promise<RuleId[] | null> {
  const filter = `id=${eq(contractId)}&user_id=${eq(userId)}`;
  const [row] = await db<Pick<Row, "result" | "resolved_rules">[]>(`check_results?${filter}&select=result,resolved_rules&limit=1`);
  if (!row) return null;
  const next = nextResolved(row.result.results, row.resolved_rules, ruleId, resolved);
  if (!next) return null;
  const rows = await db<{ id: string }[]>(`check_results?${filter}&select=id`, {
    method: "PATCH",
    body: { resolved_rules: next },
    prefer: "return=representation",
  });
  return rows.length > 0 ? next : null;
}

// 탈퇴할 때 이 사람의 결과를 모두 지운다. 지운 개수를 돌려준다.
// user_id 조건이 빠지면 표 전체가 지워지므로, 빈 id는 요청 전에 막는다.
export async function deleteAllResults(userId: string): Promise<number> {
  if (!userId) throw new Error("deleteAllResults: userId가 비었어요.");
  const rows = await db<{ id: string }[]>(`check_results?user_id=${eq(userId)}&select=id`, {
    method: "DELETE",
    prefer: "return=representation",
  });
  return rows.length;
}

// 저장 API의 오류 응답. DB 설정이 없으면 503(준비 중), 그 밖에는 500.
export function dbFailure(e: unknown): Response {
  console.error("results db", e);
  const [status, code, message] =
    e instanceof DbError && e.code === "UNCONFIGURED"
      ? [503, "DB_UNAVAILABLE", "저장 기능을 준비하고 있어요."]
      : [500, "DB_ERROR", "잠시 후 다시 시도해 주세요."];
  return Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });
}
