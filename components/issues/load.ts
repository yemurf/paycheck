// 사장님께 말할 것에 쓰는 두 목록(저장한 계약서, 급여명세서 대조 결과)을 함께 불러온다. 홈(/home)과 전체 목록(/issues)이 같이 쓴다.
// 대조 결과 목록만 실패하면 계약서 항목은 그대로 보여 주고 payslipsFailed로 알린다(목록 전체를 오류로 바꾸지 않는다).
import { listPayslips, type SavedPayslipSummary } from "../payslip-results-api";
import { listResults, type SavedSummary } from "../saved-results-api";

export type IssueSources =
  | { status: "ok"; contracts: SavedSummary[]; payslips: SavedPayslipSummary[]; payslipsFailed: boolean }
  | { status: "error"; message: string; preparing: boolean };

export async function fetchIssueSources(): Promise<IssueSources> {
  const [contracts, payslips] = await Promise.all([listResults(), listPayslips()]);
  // 503: 저장 기능이 아직 준비되지 않은 것. 다시 시도해도 달라지지 않는다
  if (!contracts.ok) return { status: "error", message: contracts.message, preparing: contracts.status === 503 };
  return {
    status: "ok",
    contracts: contracts.data.items,
    payslips: payslips.ok ? payslips.data.items : [],
    payslipsFailed: !payslips.ok,
  };
}
