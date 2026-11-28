import { formatWon } from "../helpers";
import { basePayOf, formatHours } from "./helpers";
import { PAYSLIP_BASIS, WON_TOLERANCE } from "./standards";
import type { PayslipCheckInput, PayslipRuleResult } from "./types";

const base = { id: "P2", title: "기본급 계산", basis: PAYSLIP_BASIS.P2 } as const;

// 명세서에 적힌 시급 × 근무시간이 기본급과 맞는지 본다.
export function checkBasePay({ payslip }: PayslipCheckInput): PayslipRuleResult {
  const wage = payslip.hourly_wage;
  const { amount, hours } = basePayOf(payslip);
  const missing = [wage == null && "시급", hours == null && "근무시간", amount == null && "기본급"].filter(Boolean);
  if (wage == null || hours == null || amount == null) {
    return {
      ...base,
      status: "check",
      summary: `명세서에 ${missing.join(", ")}이 안 보여서 계산을 확인하지 못했어요.`,
      detail: "시급, 근무시간, 기본급이 모두 있어야 시급 × 시간이 맞는지 계산할 수 있어요. 확인 화면에서 빈 값을 입력하면 다시 확인할 수 있어요.",
    };
  }

  const expected = Math.round(wage * hours);
  const formula = `시급 ${formatWon(wage)} × ${formatHours(hours)} = ${formatWon(expected)}`;
  if (amount < expected - WON_TOLERANCE) {
    const shortfall = expected - amount;
    return {
      ...base,
      status: "problem",
      summary: `기본급이 시급 × 근무시간보다 ${formatWon(shortfall)} 적어요.`,
      detail: `${formula}인데, 명세서의 기본급은 ${formatWon(amount)}이에요.`,
      amount: { label: "기본급에서 덜 받은 금액", value: shortfall },
      shortfall,
    };
  }
  return {
    ...base,
    status: "ok",
    summary: "기본급이 시급 × 근무시간과 맞아요.",
    detail:
      amount > expected + WON_TOLERANCE
        ? `${formula}이고, 명세서의 기본급은 ${formatWon(amount)}으로 그보다 많아요.`
        : `${formula}이고, 명세서의 기본급도 ${formatWon(amount)}이에요.`,
  };
}
