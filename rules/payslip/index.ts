// 급여명세서 대조: 저장해 둔 계약 내용을 기준으로 명세서가 맞는지 본다.
// 계약서 점검(rules/index.ts)과 같은 원칙이다. 판정과 계산은 이 코드가 하고, AI는 명세서의 값을 옮겨 적기만 한다.
// 모르는 값은 "문제 없음"이 아니라 "확인 필요"로 말한다.
import type { Status } from "../types";
import { checkPayslipWage } from "./p1-wage";
import { checkBasePay } from "./p2-base-pay";
import { checkPayslipHolidayPay } from "./p3-weekly-holiday";
import { checkPayslipHours } from "./p4-hours";
import { checkTotals } from "./p5-totals";
import { checkDeductions } from "./p6-deductions";
import { checkPayslipItems } from "./p7-required-items";
import { PAYSLIP_RULES_VERSION } from "./standards";
import type { PayslipCheckInput, PayslipCheckResult, PayslipRuleResult } from "./types";

const STATUS_ORDER: Record<Status, number> = { problem: 0, check: 1, ok: 2 };

export function checkPayslip(input: PayslipCheckInput): PayslipCheckResult {
  // 계약서 점검과 같이 시급 계약만 금액을 대조한다. 그 밖에는 계약과 무관한 합계·공제·필수 기재사항만 본다.
  const hourly = input.contract.wage.type === "hourly";
  const results: PayslipRuleResult[] = [
    ...(hourly ? [checkPayslipWage(input), checkBasePay(input), checkPayslipHolidayPay(input), checkPayslipHours(input)] : []),
    checkTotals(input),
    checkDeductions(input),
    checkPayslipItems(input),
  ];
  results.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);

  return {
    results,
    shortfall: results.reduce((total, r) => total + (r.shortfall ?? 0), 0),
    notice: hourly ? undefined : "지금은 시급 계약만 금액을 대조할 수 있어요. 합계, 공제, 필수 기재사항은 확인했어요.",
    version: PAYSLIP_RULES_VERSION,
  };
}

export type { PayslipCheckInput, PayslipCheckResult, PayslipRuleId, PayslipRuleResult } from "./types";
