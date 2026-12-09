// 월급·일급을 시간당 금액으로 바꿀 때 나누는 시간을 계약 내용에서 구한다 (최저임금법 시행령 제5조 제1항).
// 계약서 점검(rules/wage-basis.ts)과 같은 식이다. 그쪽은 계약서에 적힌 금액을 나누고, 여기서는 명세서에서 실제로 받은 금액을 나눈다.
// 그래서 금액은 받지 않고 "나누는 시간"만 돌려준다.
import { formatDuration, netWorkMinutes, spanMinutes, splitSchedule } from "../helpers";
import { LEGAL_DAILY_MINUTES, LEGAL_WEEKLY_MINUTES } from "../standards";
import { monthlyBaseHours } from "../wage-basis";
import { contractWeeklyMinutes } from "./helpers";
import type { ContractForPayslip } from "./types";

// 요일·시간이 정해진 근무에서, 근로시간을 아는 날의 하루 근로시간(분). 스케줄 근무면 빈 배열.
function knownDayMinutes(c: ContractForPayslip) {
  if (c.schedule_fixed === false) return { days: [], unknown: 0 };
  const { known, unread, impossible } = splitSchedule(c.schedule);
  return {
    days: known.map((e) => ({ day: e.day, minutes: netWorkMinutes(e) ?? 0 })).filter((d) => d.minutes > 0),
    unknown: unread.length + impossible.length,
  };
}

export type MonthlyHours = {
  weeklyMinutes: number; // 계약서 기준 주 소정근로시간(분)
  exact: number; // 한 달 기준 시간. 법의 계산식 그대로(주 40시간이면 208.57…시간)이고, 판정은 이 값으로 한다
  rounded: number; // 소수점을 올린 값(209시간). 고용노동부가 월 환산액을 안내할 때 쓰는 값이라 화면에는 이 값을 보여 준다
  text: string; // 한 달 기준 시간을 어떻게 구했는지
  overLegal: boolean; // 하루 8시간이나 주 40시간을 넘는 계약. 넘는 시간의 수당이 월급에 섞여 있을 수 있다
};

// 주 근로시간을 모르면 null
export function monthlyHoursOf(c: ContractForPayslip, weeklyHours?: number | null): MonthlyHours | null {
  const weeklyMinutes = contractWeeklyMinutes(c, weeklyHours);
  if (weeklyMinutes == null || weeklyMinutes <= 0) return null;
  const { exact, rounded, holidayMinutes } = monthlyBaseHours(weeklyMinutes);
  const week = formatDuration(weeklyMinutes);
  const counted = weeklyMinutes > LEGAL_WEEKLY_MINUTES ? ` 가운데 ${formatDuration(LEGAL_WEEKLY_MINUTES)}까지만 세고,` : "에";
  const text =
    holidayMinutes > 0
      ? `계약서 기준 주 ${week}${counted} 주휴시간 ${formatDuration(Math.round(holidayMinutes))}을 더하면 한 달 기준 시간은 ${rounded}시간이에요.`
      : `계약서 기준 주 ${week}이면 한 달 기준 시간은 ${rounded}시간이에요(주 15시간 미만이라 주휴시간은 더하지 않아요).`;
  const longest = Math.max(0, ...knownDayMinutes(c).days.map((d) => d.minutes));
  return {
    weeklyMinutes,
    exact,
    rounded,
    text,
    overLegal: weeklyMinutes > LEGAL_WEEKLY_MINUTES || longest > LEGAL_DAILY_MINUTES,
  };
}

// 이 근무 시간에서 최저임금을 맞추려면 한 달에 받아야 하는 금액.
// exact: 법의 계산식 그대로. 이보다 적으면 확실히 모자란 것이라 판정과 덜 받은 금액에 쓴다.
// shown: 고용노동부가 안내하는 월 환산액(주 40시간이면 209시간 기준). 설명에 보여 준다.
// 소수점까지 계산해도 되고 올려서 계산해도 되며, 버려서 근로자에게 불리하게 하는 것만 안 된다 (1350 상담, 2026-12-08).
export function monthlyNeed(h: MonthlyHours, minWage: number): { exact: number; shown: number } {
  return { exact: Math.ceil(minWage * h.exact - 1e-6), shown: Math.ceil(minWage * h.rounded - 1e-6) };
}

export type DailyHours = {
  dayMinutes: number; // 기준으로 삼은 날의 근로시간(분, 휴게 제외)
  hours: number; // 일급을 나누는 시간. 하루 8시간(법정 근로시간)까지만 센다
  uniform: boolean; // 근무일마다 근로시간이 같은지. 다르면 가장 긴 날을 기준으로 삼은 것이다
  which: string; // "하루 근무 시간 8시간", "근무 시간이 가장 긴 토요일의 8시간"
  unknownDays: boolean; // 근무 시간을 모르는 날이 있다
  overLegal: boolean; // 하루 8시간을 넘는 계약
};

// 요일 없이 적힌 하루 근로시간. rules/helpers.ts의 dailyWorkOf와 같은 기준이다:
// 근무 시각이 적혀 있으면 시각으로 계산하고, 없거나 휴게가 말이 안 되면 적힌 하루 근로시간을 쓴다.
function statedDayMinutes(c: ContractForPayslip): number | null {
  const stated = c.daily_work_hours != null && c.daily_work_hours > 0 ? Math.round(c.daily_work_hours * 60) : null;
  const d = c.daily_schedule ?? null;
  if (c.schedule.length > 0 || d == null || spanMinutes(d) == null) return stated;
  return netWorkMinutes(d) ?? stated;
}

// 일급: 최저임금은 시간당 금액이라 8시간 일하는 날은 8시간분, 5시간 일하는 날은 5시간분 이상이어야 한다 (1350 상담, 2026-12-08).
// 근무일마다 같은 금액을 받으니 근로시간이 가장 긴 날의 시간당 금액이 가장 낮다. 그날을 기준으로 본다.
// 하루 근로시간을 모르면 null
export function dailyHoursOf(c: ContractForPayslip): DailyHours | null {
  const { days, unknown } = knownDayMinutes(c);
  const longest = Math.max(0, ...days.map((d) => d.minutes));
  const dayMinutes = days.length > 0 ? longest : statedDayMinutes(c);
  if (dayMinutes == null || dayMinutes <= 0) return null;
  const uniform = days.every((d) => d.minutes === longest);
  const longestDays = [...new Set(days.filter((d) => d.minutes === longest).map((d) => d.day))].join("·");
  const counted =
    dayMinutes > LEGAL_DAILY_MINUTES ? ` 가운데 ${formatDuration(LEGAL_DAILY_MINUTES)}(법으로 정한 하루 근로시간)` : "";
  return {
    dayMinutes,
    hours: Math.min(dayMinutes, LEGAL_DAILY_MINUTES) / 60,
    uniform,
    which: `${uniform ? "하루 근무 시간" : `근무 시간이 가장 긴 ${longestDays}요일의`} ${formatDuration(dayMinutes)}${counted}`,
    unknownDays: unknown > 0 && days.length > 0,
    overLegal: dayMinutes > LEGAL_DAILY_MINUTES,
  };
}
