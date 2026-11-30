import type { PayslipExtraction } from "../../lib/payslip-schema";
import { netWorkMinutes, parseDate, weeklyWorkMinutes } from "../helpers";
import type { ContractForPayslip } from "./types";

type Earning = PayslipExtraction["earnings"][number];

export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
export const earningsOf = (p: PayslipExtraction, kind: Earning["kind"]) => p.earnings.filter((e) => e.kind === kind);

// 기본급(시급×시간)과 그 시간 수. 시간은 기본급 항목 옆의 시간을 먼저 쓰고, 없으면 총 근무시간을 쓴다.
export function basePayOf(p: PayslipExtraction): { amount: number | null; hours: number | null } {
  const items = earningsOf(p, "base");
  if (items.length === 0) return { amount: null, hours: p.work_hours };
  const itemHours = items.every((e) => e.hours != null) ? sum(items.map((e) => e.hours as number)) : null;
  return { amount: sum(items.map((e) => e.amount)), hours: itemHours ?? p.work_hours };
}

// 대조에 쓸 시급. 명세서에 적혀 있으면 그 값, 없으면 기본급 ÷ 시간으로 구한다(derived).
export function wageOf(p: PayslipExtraction): { wage: number; derived: boolean } | null {
  if (p.hourly_wage != null && p.hourly_wage > 0) return { wage: p.hourly_wage, derived: false };
  const base = basePayOf(p);
  if (base.amount != null && base.hours != null && base.hours > 0) return { wage: base.amount / base.hours, derived: true };
  return null;
}

// 계약서 시급. 시급 계약이 아니거나 금액을 모르면 null.
export function contractWageOf(c: ContractForPayslip): number | null {
  return c.wage.type === "hourly" && c.wage.amount != null && c.wage.amount > 0 ? c.wage.amount : null;
}

// 명세서에 시급도 근무시간도 없고 기본급만 있을 때, 기본급 ÷ 계약서 시급으로 어림한 근무시간.
// 금액만 적어 주는 명세서가 흔해서, 이때도 계약서와 견줄 수 있게 한다. 어림값이라 이 값으로는 "확인 필요"까지만 말한다.
export function estimatedHoursOf(p: PayslipExtraction, c: ContractForPayslip): { hours: number; basePay: number; wage: number } | null {
  const wage = contractWageOf(c);
  const base = basePayOf(p);
  if (wage == null || wageOf(p) != null || base.hours != null || base.amount == null || base.amount <= 0) return null;
  return { hours: base.amount / wage, basePay: base.amount, wage };
}

// 계약서 기준 주 소정근로시간(분). 요일·시간이 정해져 있으면 일정에서, 스케줄 근무면 직접 입력한 값에서.
export function contractWeeklyMinutes(c: ContractForPayslip, weeklyHours?: number | null): number | null {
  const scheduled = c.schedule_fixed === false ? null : weeklyWorkMinutes(c.schedule);
  return scheduled ?? (weeklyHours != null ? Math.round(weeklyHours * 60) : null);
}

const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"] as const;

// 계약서 일정대로 그 달에 일했다면 몇 분인지. 달력의 요일 수를 세고, 계약기간 밖의 날은 뺀다.
// 요일·시간이 정해져 있지 않거나 시간을 모르는 요일이 있으면 null.
// 공휴일·결근은 알 수 없으니 반영하지 않는다 (그래서 이 값과의 차이는 "확인 필요"까지만 쓴다).
export function scheduledMinutesInMonth(c: ContractForPayslip, year: number, month: number): number | null {
  if (c.schedule_fixed === false || weeklyWorkMinutes(c.schedule) == null) return null;
  const start = parseDate(c.contract_period.start);
  const end = c.contract_period.indefinite ? null : parseDate(c.contract_period.end);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  let total = 0;
  for (let day = 1; day <= lastDay; day++) {
    const date = new Date(Date.UTC(year, month - 1, day));
    if ((start && date < start) || (end && date > end)) continue;
    const name = DAY_NAMES[date.getUTCDay()];
    for (const entry of c.schedule) {
      if (entry.day === name) total += netWorkMinutes(entry) ?? 0;
    }
  }
  return total;
}

// 하루 중 가장 긴 근무(분). 근무시간 비교에서 "하루치 차이"를 봐주는 데 쓴다.
export function longestShiftMinutes(c: ContractForPayslip): number {
  return Math.max(0, ...c.schedule.map((e) => netWorkMinutes(e) ?? 0));
}

// 76 → "76시간", 76.5 → "76.5시간"
export function formatHours(hours: number): string {
  return `${Math.round(hours * 10) / 10}시간`;
}
