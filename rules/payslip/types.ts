import type { ContractExtraction } from "../../lib/contract-schema";
import type { PayslipExtraction } from "../../lib/payslip-schema";
import type { RuleResult } from "../types";

// 급여명세서 대조 규칙. 계약서 점검(R1~R7)과 번호가 섞이지 않게 P로 시작한다.
export type PayslipRuleId = "P1" | "P2" | "P3" | "P4" | "P5" | "P6" | "P7";

// 모양은 계약서 점검 결과와 같다 (같은 카드로 보여 준다).
// shortfall: 이 항목에서 덜 받은 금액(원). 확실히 계산되는 경우에만 넣고, 전체 합계에 더한다.
export type PayslipRuleResult = Omit<RuleResult, "id"> & { id: PayslipRuleId; shortfall?: number };

// 대조에 쓰는 계약 내용. 저장한 계약(근거 문장 없음)을 그대로 넣을 수 있게 필요한 부분만 받는다.
// daily_work_hours, daily_schedule: 일급을 시간당 금액으로 바꿀 때 쓰는 하루 근로시간 (예전에 저장한 계약에는 없다)
export type ContractForPayslip = Pick<
  ContractExtraction,
  "contract_period" | "wage" | "probation" | "schedule" | "schedule_fixed" | "daily_work_hours" | "daily_schedule"
>;

export type PayslipCheckInput = {
  contract: ContractForPayslip; // 저장해 둔, 사용자가 확인한 계약 내용
  weeklyHours?: number | null; // 스케줄 근무라 계약서 점검 때 직접 입력한 주 근로시간
  payslip: PayslipExtraction; // 사용자가 확인·수정한 명세서 값
};

export type PayslipCheckResult = {
  results: PayslipRuleResult[]; // problem → check → ok 순
  shortfall: number; // 덜 받은 금액 합계(원). 확실히 계산된 것만 더한다
  notice?: string;
  version: string; // PAYSLIP_RULES_VERSION
};
