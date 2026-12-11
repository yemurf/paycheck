// 로그인한 사용자의 급여명세서 대조 결과 저장·조회 (docs/plan-home.md 6단계). 짜임은 lib/saved-results.ts와 같다.
// 로그인해서 대조하면 자동으로 저장한다(app/api/payslip/check). 계약서 하나에 일한 달마다 한 줄이고, 같은 달을 다시 대조하면 덮어쓴다.
// 사진과 명세서에서 읽은 값(항목 이름, 지급일, 금액 칸 등)은 저장하지 않는다. 항목별 판정 결과는 통째로 저장하는데,
// 판정 문장 안에는 시급·금액 같은 숫자가 들어 있다(개인정보처리방침에 적었다). 처리 방식을 바꾸면 app/privacy도 같이 고친다.
import { db, eq } from "./db";
import { nextResolved } from "./issue-key";
import type { PayslipExtraction } from "./payslip-schema";
import type { SavedContract } from "./saved-results";
import type { PayslipCheckResult, PayslipRuleId, PayslipRuleResult } from "../rules/payslip/types";
import type { Status } from "../rules/types";

type Row = {
  id: string;
  user_id: string;
  contract_id: string;
  created_at: string;
  pay_month: string; // "2026-11"
  rules_version: string;
  shortfall: number;
  notice: string | null;
  results: PayslipRuleResult[];
  resolved_rules: string[];
};

// 사장님께 말할 것에 보여 줄 항목: "기준과 달라요"와 "확인이 필요해요"만. 제목과 요약은 판정 결과의 것을 그대로 쓴다.
export type SavedPayslipIssue = {
  ruleId: PayslipRuleId;
  status: Exclude<Status, "ok">;
  title: string;
  summary: string;
  shortfall?: number;
};

export type SavedPayslipSummary = {
  id: string;
  contractId: string;
  createdAt: string; // 저장한 때. 다시 대조해서 덮어쓰면 그때로 바뀐다
  payMonth: string; // 일한 달 "2026-11"
  shortfall: number; // 덜 받은 금액 합계(원)
  counts: Record<Status, number>;
  issues: SavedPayslipIssue[]; // 판정 순서 그대로. 해결한 것도 들어 있다(거르는 것은 화면 쪽)
  resolved: PayslipRuleId[]; // "해결됐어요"를 누른 항목
  rulesVersion: string;
};

export type SavedPayslipDetail = SavedPayslipSummary & {
  result: PayslipCheckResult; // 대조 결과 화면(PayslipResult)에 그대로 넣을 수 있게 다시 짠 것
  contract: { workplace: string | null; createdAt: string }; // 출처 칩("카페 봄날 11월 급여명세서")에 쓴다
};

// 대조 API(POST /api/payslip/check)의 응답에 더하는 저장 여부. 저장이 실패해도 대조 결과는 그대로 준다.
export type PayslipSaveState =
  | { status: "saved"; id: string; payMonth: string } // 저장했다(새로 저장했든 덮어썼든)
  | { status: "no-month" } // 일한 연도나 달을 몰라 저장하지 않았다
  | { status: "failed" }; // DB 오류나 설정 없음. 대조 결과는 정상이다

export type PayslipCheckResponse = PayslipCheckResult & { saved: PayslipSaveState };

// 일한 달 { year: 2026, month: 3 } → "2026-03". 하나라도 모르거나 범위 밖이면 null(저장하지 않는다)
export function payMonthOf(workMonth: PayslipExtraction["work_month"]): string | null {
  const { year, month } = workMonth;
  if (year == null || month == null) return null;
  if (!Number.isInteger(year) || !Number.isInteger(month) || year < 1000 || year > 9999 || month < 1 || month > 12) return null;
  return `${year}-${String(month).padStart(2, "0")}`;
}

// 저장할 줄. 서버가 방금 계산한 대조 결과만 넣는다(브라우저가 보낸 결과를 믿지 않는다).
// AI 설명(explanation)은 빼고, created_at을 지금으로 resolved_rules를 비워서 넣는다:
// 같은 달을 다시 대조해 덮어쓰면 새 결과가 목록 맨 위로 오고, 값이 바뀌어 새로 판정했으니 해결 표시도 비운다.
export function buildPayslipRow(
  userId: string,
  contractId: string,
  result: PayslipCheckResult,
  payMonth: string,
  now: Date = new Date(),
) {
  return {
    user_id: userId,
    contract_id: contractId,
    created_at: now.toISOString(),
    pay_month: payMonth,
    rules_version: result.version,
    shortfall: result.shortfall,
    notice: result.notice ?? null,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- 저장하지 않을 필드를 빼낸다
    results: result.results.map(({ explanation, ...rest }) => rest),
    resolved_rules: [] as PayslipRuleId[],
  };
}

export function summarizePayslip(
  row: Pick<Row, "id" | "contract_id" | "created_at" | "pay_month" | "shortfall" | "results" | "resolved_rules" | "rules_version">,
): SavedPayslipSummary {
  const counts: Record<Status, number> = { problem: 0, check: 0, ok: 0 };
  const issues: SavedPayslipIssue[] = [];
  for (const r of row.results) {
    counts[r.status]++;
    if (r.status !== "ok") {
      issues.push({
        ruleId: r.id,
        status: r.status,
        title: r.title,
        summary: r.summary,
        ...(r.shortfall != null && { shortfall: r.shortfall }),
      });
    }
  }
  return {
    id: row.id,
    contractId: row.contract_id,
    createdAt: row.created_at,
    payMonth: row.pay_month,
    shortfall: row.shortfall,
    counts,
    issues,
    resolved: (row.resolved_rules ?? []) as PayslipRuleId[],
    rulesVersion: row.rules_version,
  };
}

// 같은 계약서·같은 달이 이미 있으면 덮어쓴다(unique (user_id, contract_id, pay_month)).
// 덮어써도 줄의 id는 그대로라서 상세 주소는 계속 살아 있다(id는 보내지 않는다).
export async function savePayslipResult(
  userId: string,
  contractId: string,
  result: PayslipCheckResult,
  payMonth: string,
): Promise<SavedPayslipSummary> {
  if (!userId) throw new Error("savePayslipResult: userId가 비었어요.");
  const [row] = await db<Row[]>("payslip_results?on_conflict=user_id,contract_id,pay_month", {
    method: "POST",
    body: buildPayslipRow(userId, contractId, result, payMonth),
    prefer: "resolution=merge-duplicates,return=representation",
  });
  return summarizePayslip(row);
}

// 대조한 뒤 저장한다. 저장은 덤이라 실패해도 던지지 않고 상태만 돌려준다(대조 결과가 먼저다).
// contractId는 서버가 본인 것인지 확인한 계약서 id만 넘긴다.
export async function saveAfterCheck(
  userId: string,
  contractId: string,
  result: PayslipCheckResult,
  workMonth: PayslipExtraction["work_month"],
): Promise<PayslipSaveState> {
  const payMonth = payMonthOf(workMonth);
  if (!payMonth) return { status: "no-month" };
  try {
    const saved = await savePayslipResult(userId, contractId, result, payMonth);
    return { status: "saved", id: saved.id, payMonth: saved.payMonth };
  } catch (e) {
    console.error("payslip save", e);
    return { status: "failed" };
  }
}

const LIST_COLUMNS = "id,contract_id,created_at,pay_month,rules_version,shortfall,results,resolved_rules";

// 최근 100개, 최근에 저장한 것부터
export async function listPayslipResults(userId: string): Promise<SavedPayslipSummary[]> {
  const rows = await db<Row[]>(
    `payslip_results?user_id=${eq(userId)}&select=${LIST_COLUMNS}&order=created_at.desc&limit=100`,
  );
  return rows.map(summarizePayslip);
}

// 다른 사람의 결과는 id를 알아도 못 보게 user_id를 같이 건다. 가게 이름은 계약서를 한 번 더 읽어 채운다.
// 짝인 계약서가 없으면(계약서를 지우면 DB가 함께 지우므로 보통은 없는 일) 없는 것으로 본다.
export async function getPayslipResult(userId: string, id: string): Promise<SavedPayslipDetail | null> {
  const [row] = await db<Row[]>(`payslip_results?id=${eq(id)}&user_id=${eq(userId)}&select=*&limit=1`);
  if (!row) return null;
  const [contract] = await db<{ created_at: string; contract: Pick<SavedContract, "workplace"> }[]>(
    `check_results?id=${eq(row.contract_id)}&user_id=${eq(userId)}&select=created_at,contract&limit=1`,
  );
  if (!contract) return null;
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

export async function deletePayslipResult(userId: string, id: string): Promise<boolean> {
  const rows = await db<{ id: string }[]>(`payslip_results?id=${eq(id)}&user_id=${eq(userId)}&select=id`, {
    method: "DELETE",
    prefer: "return=representation",
  });
  return rows.length > 0;
}

// 계약 내용을 고치면 그 계약서로 대조한 결과를 지운다(옛 계약으로 계산한 "덜 받은 금액"이 남지 않게). 지운 개수를 돌려준다.
// user_id 조건이 빠지면 여러 사람의 줄이 지워질 수 있으므로, 빈 값은 요청 전에 막는다.
export async function deletePayslipResultsOfContract(userId: string, contractId: string): Promise<number> {
  if (!userId) throw new Error("deletePayslipResultsOfContract: userId가 비었어요.");
  if (!contractId) throw new Error("deletePayslipResultsOfContract: contractId가 비었어요.");
  const rows = await db<{ id: string }[]>(
    `payslip_results?contract_id=${eq(contractId)}&user_id=${eq(userId)}&select=id`,
    { method: "DELETE", prefer: "return=representation" },
  );
  return rows.length;
}

// 탈퇴할 때 이 사람의 대조 결과를 모두 지운다. 지운 개수를 돌려준다.
// user_id 조건이 빠지면 표 전체가 지워지므로, 빈 id는 요청 전에 막는다.
export async function deleteAllPayslipResults(userId: string): Promise<number> {
  if (!userId) throw new Error("deleteAllPayslipResults: userId가 비었어요.");
  const rows = await db<{ id: string }[]>(`payslip_results?user_id=${eq(userId)}&select=id`, {
    method: "DELETE",
    prefer: "return=representation",
  });
  return rows.length;
}

// 급여명세서 항목의 "해결됐어요"를 켜거나 끈다. 읽고 → 고쳐서 → 쓴다(그 규칙이 problem·check인지 확인해야 해서).
// 대조 결과가 없거나 내 것이 아니거나, 그 규칙이 결과에 없거나 "문제 없어요"이면 null.
export async function setPayslipResolved(
  userId: string,
  id: string,
  ruleId: PayslipRuleId,
  resolved: boolean,
): Promise<PayslipRuleId[] | null> {
  const filter = `id=${eq(id)}&user_id=${eq(userId)}`;
  const [row] = await db<Pick<Row, "results" | "resolved_rules">[]>(
    `payslip_results?${filter}&select=results,resolved_rules&limit=1`,
  );
  if (!row) return null;
  const next = nextResolved(row.results, row.resolved_rules, ruleId, resolved);
  if (!next) return null;
  const rows = await db<{ id: string }[]>(`payslip_results?${filter}&select=id`, {
    method: "PATCH",
    body: { resolved_rules: next },
    prefer: "return=representation",
  });
  return rows.length > 0 ? next : null;
}
