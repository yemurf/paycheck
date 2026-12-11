import { PAYSLIP_FIX } from "./requests";
import { formatWon } from "../helpers";
import { basePayOf, formatDays, formatHours } from "./helpers";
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
      request: PAYSLIP_FIX.basePayShort("hourly", shortfall),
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

// 일급 계약: 명세서에 적힌 일급 × 근무일수가 기본급과 맞는지 본다.
// 월급 계약에는 이 항목이 없다. 월급의 기본급은 정해진 금액이라 곱해서 맞춰 볼 것이 없다.
export function checkDailyBasePay({ payslip }: PayslipCheckInput): PayslipRuleResult {
  const wage = payslip.daily_wage;
  const days = payslip.work_days;
  const { amount } = basePayOf(payslip);
  const missing = [wage == null && "일급", days == null && "근무일수", amount == null && "기본급"].filter(Boolean);
  if (wage == null || days == null || amount == null) {
    return {
      ...base,
      status: "check",
      // "근무일수"만 받침이 없다
      summary: `명세서에 ${missing.join(", ")}${missing.at(-1) === "근무일수" ? "가" : "이"} 안 보여서 계산을 확인하지 못했어요.`,
      detail: "일급, 근무일수, 기본급이 모두 있어야 일급 × 일한 날이 맞는지 계산할 수 있어요. 확인 화면에서 빈 값을 입력하면 다시 확인할 수 있어요.",
    };
  }

  const expected = Math.round(wage * days);
  const formula = `일급 ${formatWon(wage)} × ${formatDays(days)} = ${formatWon(expected)}`;
  if (amount < expected - WON_TOLERANCE) {
    const shortfall = expected - amount;
    return {
      ...base,
      status: "problem",
      request: PAYSLIP_FIX.basePayShort("daily", shortfall),
      summary: `기본급이 일급 × 근무일수보다 ${formatWon(shortfall)} 적어요.`,
      detail: `${formula}인데, 명세서의 기본급은 ${formatWon(amount)}이에요.`,
      amount: { label: "기본급에서 덜 받은 금액", value: shortfall },
      shortfall,
    };
  }
  return {
    ...base,
    status: "ok",
    summary: "기본급이 일급 × 근무일수와 맞아요.",
    detail:
      amount > expected + WON_TOLERANCE
        ? `${formula}이고, 명세서의 기본급은 ${formatWon(amount)}으로 그보다 많아요.`
        : `${formula}이고, 명세서의 기본급도 ${formatWon(amount)}이에요.`,
  };
}
