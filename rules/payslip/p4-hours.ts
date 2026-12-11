import { PAYSLIP_ASK } from "./requests";
import { formatWon } from "../helpers";
import {
  contractWeeklyMinutes,
  dailyWageOf,
  estimatedHoursOf,
  formatDays,
  formatHours,
  longestShiftMinutes,
  scheduledDaysInMonth,
  scheduledMinutesInMonth,
  wageOf,
} from "./helpers";
import { PAYSLIP_BASIS } from "./standards";
import type { PayslipCheckInput, PayslipRuleResult } from "./types";
import { monthlyHoursOf } from "./wage-basis";

const base = { id: "P4", title: "근무시간", basis: PAYSLIP_BASIS.P4 } as const;

// 계약서 일정대로 일했을 때의 시간과 명세서의 근무시간을 견준다.
// 실제로 몇 시간 일했는지는 페이체크가 알 수 없으니, 차이가 커도 "확인 필요"까지만 말한다.
// 명세서에 근무시간이 없으면 기본급 ÷ 계약서 시급으로 어림한 시간으로 견준다. 어림값이라 맞아 보여도 "확인 필요"다.
export function checkPayslipHours({ contract, weeklyHours, payslip }: PayslipCheckInput): PayslipRuleResult {
  const estimate = payslip.work_hours == null ? estimatedHoursOf(payslip, contract) : null;
  const hours = payslip.work_hours ?? estimate?.hours ?? null;
  const premise = estimate ? "명세서에 근무시간이 없어 기본급을 계약서 시급으로 나눠 어림했어요." : undefined;
  // 견주는 시간을 어디서 얻었는지: "명세서에는 76시간으로 적혀 있어요" / "기본급 …을 계약서 시급 …으로 나누면 약 16.7시간이에요"
  const shown =
    hours == null
      ? ""
      : estimate
        ? `기본급 ${formatWon(estimate.basePay)}을 계약서 시급 ${formatWon(estimate.wage)}으로 나누면 약 ${formatHours(hours)}이에요`
        : `명세서에는 ${formatHours(hours)}으로 적혀 있어요`;
  // 전제는 설명 맨 앞에 붙인다 (P1과 같은 방식)
  const withPremise = (detail: string) => (premise ? `${premise} ${detail}` : detail);
  const { year, month } = payslip.work_month;
  if (hours == null) {
    return {
      ...base,
      status: "check",
      summary: "명세서에 근무시간이 안 보여요.",
      detail: "몇 시간 일한 급여인지 적혀 있어야 계산이 맞는지 볼 수 있어요. 확인 화면에서 근무시간을 입력하면 다시 확인할 수 있어요.",
    };
  }
  if (year == null || month == null) {
    return {
      ...base,
      status: "check",
      summary: "몇 월에 일한 급여인지 몰라 계약서 일정과 비교하지 못했어요.",
      detail: "확인 화면에서 일한 연도와 달을 입력하면 다시 확인할 수 있어요.",
    };
  }

  // 요일·시간이 정해진 계약이면 달력으로 세고, 스케줄 근무면 주 근로시간으로 어림한다.
  const scheduled = scheduledMinutesInMonth(contract, year, month);
  const weeklyMinutes = contractWeeklyMinutes(contract, weeklyHours);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const expectedMinutes = scheduled ?? (weeklyMinutes != null ? Math.round((weeklyMinutes * daysInMonth) / 7) : null);
  if (expectedMinutes == null) {
    return {
      ...base,
      status: "check",
      premise,
      summary: "계약서에 근무 시간이 정해져 있지 않아 비교하지 못했어요.",
      detail: withPremise(`${estimate ? shown : `명세서의 근무시간은 ${formatHours(hours)}이에요`}. 실제로 일한 시간과 맞는지 직접 확인해 보세요.`),
    };
  }

  const expected = expectedMinutes / 60;
  // 공휴일이나 하루 결근 정도는 흔하니 하루치(스케줄 근무는 한 주치)까지는 차이로 보지 않는다
  const tolerance = (scheduled != null ? longestShiftMinutes(contract) : (weeklyMinutes as number)) / 60;
  const basisText = scheduled != null ? `계약서 일정대로면 ${year}년 ${month}월은 ${formatHours(expected)}` : `계약서 기준으로 어림하면 ${month}월은 약 ${formatHours(expected)}`;

  if (hours < expected - tolerance) {
    const gap = expected - hours;
    const wage = estimate?.wage ?? wageOf(payslip)?.wage;
    return {
      ...base,
      status: "check",
      premise,
      ...(estimate ? {} : { request: PAYSLIP_ASK.hoursShort("근무시간") }),
      summary: estimate
        ? `기본급으로 어림한 근무시간이 계약서 일정보다 ${formatHours(gap)} 적어요.`
        : `명세서 근무시간이 계약서 일정보다 ${formatHours(gap)} 적어요.`,
      detail: withPremise(`${basisText}인데, ${shown}. 공휴일이나 쉬는 날이 있었다면 적을 수 있어요. 실제로 일한 시간이 빠진 것은 아닌지 확인해 보세요.`),
      ...(wage != null && { amount: { label: "차이 나는 시간의 급여", value: Math.round(gap * wage) } }),
    };
  }
  if (estimate) {
    return {
      ...base,
      status: "check",
      premise,
      summary: "명세서에 근무시간이 안 보여요. 기본급으로 어림하면 계약서 일정과 크게 다르지 않아요.",
      detail: withPremise(`${basisText}이고, ${shown}. 기본급에 주휴수당 같은 다른 수당이 같이 들어 있으면 실제 시간은 이보다 적을 수 있어요. 실제로 일한 시간과 맞는지 직접 확인해 보세요.`),
    };
  }
  return {
    ...base,
    status: "ok",
    summary:
      hours > expected + tolerance
        ? "명세서 근무시간이 계약서 일정보다 많아요."
        : "명세서 근무시간이 계약서 일정과 비슷해요.",
    detail: `${basisText}이고, ${shown}.${
      hours > expected + tolerance ? " 추가로 일한 시간이 들어간 것으로 보여요." : ""
    } 실제로 일한 시간과 맞는지는 직접 확인해 보세요.`,
  };
}

// 월급 계약. 월급 명세서의 근무시간은 실제로 일한 시간이 아니라 월급을 계산하는 한 달 기준 시간(주 40시간이면 209시간)인 경우가 많다.
// 그 시간과 같으면 맞는 것으로 보고, 다르면 시급 계약처럼 계약서 일정과 견준다.
// 월급은 일한 시간에 따라 달라지는 임금이 아니라서 명세서에 근무시간이 없어도 된다. 없으면 이 항목을 보여 주지 않는다(null).
export function checkMonthlyHours(input: PayslipCheckInput): PayslipRuleResult | null {
  const hours = input.payslip.work_hours;
  if (hours == null) return null;
  const basisHours = monthlyHoursOf(input.contract, input.weeklyHours);
  if (basisHours && (Math.abs(hours - basisHours.rounded) <= 1 || Math.abs(hours - basisHours.exact) <= 1)) {
    return {
      ...base,
      status: "ok",
      summary: `명세서의 근무시간 ${formatHours(hours)}은 월급을 계산하는 한 달 기준 시간과 같아요.`,
      detail: `${basisHours.text} 명세서에는 ${formatHours(hours)}으로 적혀 있어요. 실제로 일한 시간이 아니라 월급을 계산할 때 쓰는 시간이에요.`,
    };
  }
  return checkPayslipHours(input);
}

const daysBase = { id: "P4", title: "근무일수", basis: PAYSLIP_BASIS.P4 } as const;

// 일급 계약. 일급은 일한 날 수로 계산하니, 계약서의 근무 요일대로 일했을 때의 날 수와 명세서의 근무일수를 견준다.
// 실제로 며칠 일했는지는 페이체크가 알 수 없으니, 차이가 커도 "확인 필요"까지만 말한다.
// 명세서에 근무일수 없이 근무시간만 있으면 시급 계약처럼 시간으로 견준다.
export function checkPayslipDays(input: PayslipCheckInput): PayslipRuleResult {
  const { contract, payslip } = input;
  const days = payslip.work_days;
  if (days == null) {
    if (payslip.work_hours != null) return checkPayslipHours(input);
    return {
      ...daysBase,
      status: "check",
      summary: "명세서에 근무일수가 안 보여요.",
      detail: "며칠 일한 급여인지 적혀 있어야 계산이 맞는지 볼 수 있어요. 확인 화면에서 근무일수를 입력하면 다시 확인할 수 있어요.",
    };
  }
  const { year, month } = payslip.work_month;
  if (year == null || month == null) {
    return {
      ...daysBase,
      status: "check",
      summary: "몇 월에 일한 급여인지 몰라 계약서 일정과 비교하지 못했어요.",
      detail: "확인 화면에서 일한 연도와 달을 입력하면 다시 확인할 수 있어요.",
    };
  }
  const expected = scheduledDaysInMonth(contract, year, month);
  if (expected == null) {
    return {
      ...daysBase,
      status: "check",
      summary: "계약서에 근무 요일이 정해져 있지 않아 비교하지 못했어요.",
      detail: `명세서의 근무일수는 ${formatDays(days)}이에요. 실제로 일한 날과 맞는지 직접 확인해 보세요.`,
    };
  }

  const basisText = `계약서의 근무 요일대로면 ${year}년 ${month}월은 ${formatDays(expected)}`;
  // 공휴일이나 하루 결근 정도는 흔하니 하루까지는 차이로 보지 않는다
  if (days < expected - 1) {
    const gap = expected - days;
    const daily = dailyWageOf(payslip)?.wage;
    return {
      ...daysBase,
      status: "check",
      request: PAYSLIP_ASK.hoursShort("근무일수"),
      summary: `명세서 근무일수가 계약서 일정보다 ${formatDays(gap)} 적어요.`,
      detail: `${basisText}인데, 명세서에는 ${formatDays(days)}로 적혀 있어요. 공휴일이나 쉬는 날이 있었다면 적을 수 있어요. 실제로 일한 날이 빠진 것은 아닌지 확인해 보세요.`,
      ...(daily != null && { amount: { label: "차이 나는 날의 급여", value: Math.round(gap * daily) } }),
    };
  }
  return {
    ...daysBase,
    status: "ok",
    summary: days > expected + 1 ? "명세서 근무일수가 계약서 일정보다 많아요." : "명세서 근무일수가 계약서 일정과 비슷해요.",
    detail: `${basisText}이고, 명세서에는 ${formatDays(days)}로 적혀 있어요.${
      days > expected + 1 ? " 추가로 일한 날이 들어간 것으로 보여요." : ""
    } 실제로 일한 날과 맞는지는 직접 확인해 보세요.`,
  };
}
