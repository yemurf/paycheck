// 급여명세서 대조: 저장해 둔 계약 내용을 기준으로 명세서가 맞는지 본다.
// 계약서 점검(rules/index.ts)과 같은 원칙이다. 판정과 계산은 이 코드가 하고, AI는 명세서의 값을 옮겨 적기만 한다.
// 모르는 값은 "문제 없음"이 아니라 "확인 필요"로 말한다.
import type { Status } from "../types";
import { normalizePayslip, payKindOf } from "./helpers";
import { checkDailyPay } from "./p1-daily";
import { checkMonthlyPay } from "./p1-monthly";
import { checkPayslipWage } from "./p1-wage";
import { checkBasePay, checkDailyBasePay } from "./p2-base-pay";
import { checkPayslipHolidayPay } from "./p3-weekly-holiday";
import { checkMonthlyHours, checkPayslipDays, checkPayslipHours } from "./p4-hours";
import { checkTotals } from "./p5-totals";
import { checkDeductions } from "./p6-deductions";
import { checkPayslipItems } from "./p7-required-items";
import { PAYSLIP_RULES_VERSION } from "./standards";
import type { PayslipCheckInput, PayslipCheckResult, PayslipRuleResult } from "./types";

const STATUS_ORDER: Record<Status, number> = { problem: 0, check: 1, ok: 2 };

// 계약한 금액대로 받았는지 보는 항목(P1~P4). 계약서 점검과 같이 시급·월급·일급 계약만 금액을 대조한다.
// 월급·일급은 계약서 점검처럼 시간당 금액으로 바꿔서 최저임금과 견준다 (rules/payslip/wage-basis.ts).
//   시급: 시급, 기본급 계산(시급 × 시간), 주휴수당, 근무시간
//   월급: 월급, 주휴수당, 근무시간(명세서에 적혀 있을 때만). 기본급이 정해진 금액이라 기본급 계산은 없다
//   일급: 일급, 기본급 계산(일급 × 일수), 주휴수당, 근무일수
function wageResults(input: PayslipCheckInput): PayslipRuleResult[] {
  switch (payKindOf(input.contract)) {
    case "hourly":
      return [checkPayslipWage(input), checkBasePay(input), checkPayslipHolidayPay(input), checkPayslipHours(input)];
    case "monthly": {
      const hours = checkMonthlyHours(input);
      return [checkMonthlyPay(input), checkPayslipHolidayPay(input), ...(hours ? [hours] : [])];
    }
    case "daily":
      return [checkDailyPay(input), checkDailyBasePay(input), checkPayslipHolidayPay(input), checkPayslipDays(input)];
    default:
      return [];
  }
}

export function checkPayslip(raw: PayslipCheckInput): PayslipCheckResult {
  // 0으로 적힌 시급·시간·일수는 적혀 있지 않은 것으로 본다
  const input = { ...raw, payslip: normalizePayslip(raw.payslip) };
  const wageType = input.contract.wage.type;
  const compared = payKindOf(input.contract) != null;
  // 주급·건당 같은 그 밖의 계약과 급여 형태를 모르는 계약은 계약과 무관한 합계·공제·필수 기재사항만 본다.
  const results: PayslipRuleResult[] = [...wageResults(input), checkTotals(input), checkDeductions(input), checkPayslipItems(input)];
  results.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);

  return {
    results,
    shortfall: results.reduce((total, r) => total + (r.shortfall ?? 0), 0),
    notice: compared
      ? undefined
      : wageType == null
        ? "급여 형태(시급·월급·일급)를 몰라 금액은 계산하지 못했어요. 합계, 공제, 필수 기재사항은 확인했어요."
        : "지금은 시급·월급·일급 계약만 금액을 계산할 수 있어요. 합계, 공제, 필수 기재사항은 확인했어요.",
    version: PAYSLIP_RULES_VERSION,
  };
}

export type { PayslipCheckInput, PayslipCheckResult, PayslipRuleId, PayslipRuleResult } from "./types";
