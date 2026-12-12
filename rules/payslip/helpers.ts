import type { PayslipExtraction } from "../../lib/payslip-schema";
import { netWorkMinutes, parseDate, weeklyWorkMinutes } from "../helpers";
import type { Status } from "../types";
import type { WageKind } from "../wage-basis";
import type { ContractForPayslip, PayslipRuleResult } from "./types";

type Earning = PayslipExtraction["earnings"][number];

export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
export const earningsOf = (p: PayslipExtraction, kind: Earning["kind"]) => p.earnings.filter((e) => e.kind === kind);
// 여러 종류의 지급 항목을 더한 금액
export const amountOf = (p: PayslipExtraction, kinds: Earning["kind"][]) =>
  sum(p.earnings.filter((e) => kinds.includes(e.kind)).map((e) => e.amount));

// 금액을 대조하는 임금 형태. 주급·건당(other)과 모름(null)은 대조하지 않는다 (계약서 점검의 wageKindOf와 같은 기준).
export function payKindOf(c: ContractForPayslip): WageKind | null {
  const type = c.wage.type;
  return type === "hourly" || type === "monthly" || type === "daily" ? type : null;
}

// 시급·일급·시간·일수가 0으로 적혀 있으면 적혀 있지 않은 것으로 본다.
// 양식의 빈칸을 0으로 채운 명세서가 있다(예: "근로일수 1, 총 근무시간 0.00").
// 0을 그대로 쓰면 "시급 × 0시간 = 0원"보다 기본급이 많으니 맞다고 판정하게 된다.
export function normalizePayslip(p: PayslipExtraction): PayslipExtraction {
  const positive = (v: number | null) => (v != null && v > 0 ? v : null);
  return {
    ...p,
    hourly_wage: positive(p.hourly_wage),
    daily_wage: positive(p.daily_wage),
    work_hours: positive(p.work_hours),
    work_days: positive(p.work_days),
    earnings: p.earnings.map((e) => ({ ...e, hours: positive(e.hours) })),
  };
}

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

// 대조에 쓸 일급. 명세서에 적혀 있으면 그 값, 없으면 기본급 ÷ 근무일수로 구한다(derived).
export function dailyWageOf(p: PayslipExtraction): { wage: number; derived: boolean } | null {
  if (p.daily_wage != null && p.daily_wage > 0) return { wage: p.daily_wage, derived: false };
  const base = basePayOf(p);
  if (base.amount != null && base.amount > 0 && p.work_days != null && p.work_days > 0) {
    return { wage: base.amount / p.work_days, derived: true };
  }
  return null;
}

// 3 → "3일", 2.5 → "2.5일"
export function formatDays(days: number): string {
  return `${Math.round(days * 10) / 10}일`;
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

// 계약서에 정해진 근무 요일대로면 그 달에 며칠 일하는지. 달력의 요일 수를 세고, 계약기간 밖의 날은 뺀다.
// 근무 요일이 정해져 있지 않으면(스케줄 근무, 날을 그때그때 정하는 일용직) null. 공휴일·결근은 알 수 없어 반영하지 않는다.
export function scheduledDaysInMonth(c: ContractForPayslip, year: number, month: number): number | null {
  if (c.schedule_fixed === false || c.schedule.length === 0) return null;
  const workDays = new Set<string>(c.schedule.map((e) => e.day));
  const start = parseDate(c.contract_period.start);
  const end = c.contract_period.indefinite ? null : parseDate(c.contract_period.end);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  let total = 0;
  for (let day = 1; day <= lastDay; day++) {
    const date = new Date(Date.UTC(year, month - 1, day));
    if ((start && date < start) || (end && date > end)) continue;
    if (workDays.has(DAY_NAMES[date.getUTCDay()])) total++;
  }
  return total;
}

// 일한 달이 계약기간에 온전히 들어 있는지. 월급은 한 달을 다 채우지 않으면 일한 날만큼만 받을 수 있어서,
// 온전한 달(full)일 때만 "계약 월급보다 적다"를 문제로 본다. why는 온전하지 않은 이유를 풀어 쓴 문장이다.
// 끝나는 날을 모르면 계속 일하고 있다고 본다 (계약서 점검의 최저임금 항목과 같다).
export function monthInContract(c: ContractForPayslip, year: number, month: number | null): { full: boolean; why: string } {
  if (month == null) {
    return { full: false, why: "몇 월에 일한 급여인지 몰라, 한 달을 다 채운 달인지 확인하지 못했어요." };
  }
  const start = parseDate(c.contract_period.start);
  const end = c.contract_period.indefinite ? null : parseDate(c.contract_period.end);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const last = new Date(Date.UTC(year, month, 0));
  const dayText = (d: Date) => `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
  if (!start) {
    return {
      full: false,
      why: "계약 시작일을 몰라 이 달이 일을 시작한 첫 달인지 확인하지 못했어요. 달 중간에 일을 시작했다면 일한 날만큼만 받을 수 있어요.",
    };
  }
  if (start > last || (end && end < first)) {
    return {
      full: false,
      why: "이 달은 계약서에 적힌 계약기간 밖이에요. 계약을 새로 했다면 새 계약서를 점검해 저장한 뒤 그 계약서로 계산해 보세요.",
    };
  }
  if (start > first) {
    return { full: false, why: `계약 시작일이 ${dayText(start)}이라 이 달은 일한 날만큼만 계산했을 수 있어요.` };
  }
  if (end && end < last) {
    return { full: false, why: `계약이 ${dayText(end)}에 끝나서 이 달은 일한 날만큼만 계산했을 수 있어요.` };
  }
  return { full: true, why: "" };
}

// 한 항목 안에서 따로 본 판정(계약서 금액과 비교, 최저임금과 비교)을 하나의 결과로 묶는다.
export type Part = Pick<PayslipRuleResult, "status" | "summary" | "detail" | "premise" | "amount" | "shortfall" | "request">;

// 판정을 무거운 순서로 늘어놓을 때 쓴다 (기준과 달라요 → 확인 필요 → 문제 없음)
export const STATUS_ORDER: Record<Status, number> = { problem: 0, check: 1, ok: 2 };

// 가장 무거운 판정을 앞세우고(같으면 덜 받은 금액이 큰 쪽, 그다음은 먼저 넣은 쪽), 나머지 설명을 뒤에 잇는다.
// 덜 받은 금액은 더하지 않고 앞세운 쪽 것만 쓴다: 계약서 금액 기준과 최저임금 기준은 같은 돈을 두 번 세는 것이라서다.
// allOk: 모두 문제 없을 때 쓸 한 줄 요약
export function mergeParts(
  base: Pick<PayslipRuleResult, "id" | "title" | "basis">,
  parts: Part[],
  allOk?: string,
): PayslipRuleResult {
  const ordered = [...parts].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (b.shortfall ?? 0) - (a.shortfall ?? 0),
  );
  const [lead, ...rest] = ordered;
  const premise = lead.premise;
  const details = [lead.detail, ...rest.map((p) => p.detail)].filter(Boolean).join(" ");
  return {
    ...base,
    status: lead.status,
    ...(premise && { premise }),
    summary: lead.status === "ok" && allOk ? allOk : lead.summary,
    detail: premise ? `${premise} ${details}` : details,
    ...(lead.amount && { amount: lead.amount }),
    ...(lead.shortfall != null && { shortfall: lead.shortfall }),
    // 사장님께 보낼 문장도 앞세운 판정의 것을 쓴다. 카드의 요약과 문장이 같은 이야기를 하게 된다
    ...(lead.request && { request: lead.request }),
  };
}
