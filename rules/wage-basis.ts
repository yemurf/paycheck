// 월급·일급을 시간당 금액으로 바꾼다 (최저임금법 시행령 제5조 제1항). 최저임금·수습 기간 급여·주휴수당 점검이 이 값을 쓴다.
// 계약서만으로는 정확한 금액을 알 수 없는 경우가 있어서, 금액이 어느 쪽으로 틀릴 수 있는지를 함께 돌려준다.
//   under: 실제 시간당 금액이 더 높을 수 있다 → 계산이 최저임금보다 낮아도 "기준과 달라요"라고 하지 않는다
//   over:  실제 시간당 금액이 더 낮을 수 있다 → 계산이 최저임금 이상이어도 "문제 없어요"라고 하지 않는다
import type { ContractExtraction } from "../lib/contract-schema";
import { dailyWorkOf, formatDuration, formatWon, netWorkMinutes, parseDate, splitSchedule } from "./helpers";
import {
  LEGAL_DAILY_MINUTES,
  LEGAL_WEEKLY_MINUTES,
  MONTHLY_CONVERSION_FROM_YEAR,
  WEEKLY_HOLIDAY_MIN_MINUTES,
  WEEKS_PER_MONTH,
} from "./standards";

export type WageKind = "hourly" | "monthly" | "daily";
export const WAGE_LABEL: Record<WageKind, string> = { hourly: "시급", monthly: "월급", daily: "일급" };

// 금액을 점검하는 임금 형태인지. 주급·건당(other)과 모름(null)은 점검하지 않는다.
export function wageKindOf(c: ContractExtraction): WageKind | null {
  const type = c.wage.type;
  return type === "hourly" || type === "monthly" || type === "daily" ? type : null;
}

export type WageBasis = {
  kind: WageKind;
  label: string; // 시급, 월급, 일급
  amount: number; // 계약서 금액 (원)
  hours: number; // 금액을 나눈 시간. 월급은 한 달 기준 시간(소수점 올림), 일급은 하루 소정근로시간, 시급은 1
  perHour: number; // amount ÷ hours. 화면에는 보통 이 값을 보여 준다
  // 법의 계산식 그대로 나눈 시간당 금액. 월급은 한 달 기준 시간의 소수점을 올리지 않고 나눈 값이고, 판정은 이 값으로 한다.
  // 판정할 때는 perHour와 이 값을 직접 견주지 말고 perHourView를 쓴다.
  perHourBest: number;
  how: string; // 계산 과정을 풀어 쓴 문장. 시급은 빈 문자열
  howBest: string; // perHourBest를 어떻게 구했는지 how 뒤에 이어 붙이는 문장. perHour와 같으면 빈 문자열
  under: string[];
  over: string[];
  uniform: boolean; // 일급: 근무일마다 근로시간이 같은지. 다르면 주휴수당 금액을 계산하지 않는다
};

// 시간당 금액을 구하지 못한 이유. 문구는 임금 형태(label)에 맞춰져 있어 결과 카드에 그대로 쓴다.
export type NoWageBasis = { basis: null; label: string; summary: string; detail: string };
export type WageBasisResult = { basis: WageBasis } | NoWageBasis;

// 1개월의 최저임금 적용기준 시간 수. 주 40시간이면 (40 + 8) × 365/7 ÷ 12 = 208.57…시간이다.
// 고용노동부는 이를 209시간으로 올려 월 환산액을 고시한다. 법의 계산은 소수점까지 하는 것이고 올려서 계산해도 되며,
// 버려서 근로자에게 불리하게 하는 것만 안 된다. 단시간 근로자도 같다 (1350 상담, 2026-12-08).
// 그래서 올린 값(rounded)과 그대로인 값(exact)을 모두 돌려주고, 화면에는 올린 값을 보여 주되 판정은 그대로인 값으로 한다 (perHourView).
export function monthlyBaseHours(weeklyMinutes: number): { exact: number; rounded: number; holidayMinutes: number } {
  const work = Math.min(weeklyMinutes, LEGAL_WEEKLY_MINUTES);
  const holidayMinutes =
    weeklyMinutes >= WEEKLY_HOLIDAY_MIN_MINUTES ? (work / LEGAL_WEEKLY_MINUTES) * LEGAL_DAILY_MINUTES : 0;
  const exact = ((work + holidayMinutes) / 60) * WEEKS_PER_MONTH;
  return { exact, rounded: Math.ceil(exact - 1e-9), holidayMinutes };
}

const OTHER_PAY_YES = "식대나 상여금 같은 수당을 따로 준다고 적혀 있어서, 수당까지 더하면 최저임금 이상일 수 있어요.";
const OTHER_PAY_UNKNOWN = "수당을 따로 주는지 확인되지 않았어요. 매달 따로 받는 수당이 있다면 그 금액까지 더해서 봐야 해요.";
const HOLIDAY_PAY_SEPARATE = "주휴수당을 월급과 따로 준다고 적혀 있어서, 월급만으로 계산하면 실제보다 낮게 나올 수 있어요.";
const OVERTIME_YES =
  "금액에 연장·야간·휴일근로수당이 포함돼 있다고 적혀 있어요. 이 수당은 최저임금 계산에 넣지 않아서, 빼고 계산하면 최저임금보다 낮을 수 있어요.";
const OVERTIME_UNKNOWN =
  "금액에 연장·야간·휴일근로수당이 포함돼 있는지 확인되지 않았어요. 포함돼 있다면 그 수당을 빼고 다시 계산해야 해요.";
const OVER_LEGAL_HOURS =
  "하루 8시간이나 일주일 40시간을 넘겨 일하는 계약이에요. 넘는 시간의 수당이 금액에 섞여 있다면 그만큼 빼고 계산해야 해요.";
const UNKNOWN_DAYS = "근무 시간을 모르는 날이 있어요. 그날 더 오래 일한다면 시간당 금액이 더 낮아져요.";

// 수당과 연장근로수당 때문에 금액이 어느 쪽으로 틀릴 수 있는지
function caveats(c: ContractExtraction, kind: WageKind, overLegalHours: boolean): Pick<WageBasis, "under" | "over"> {
  const under: string[] = [];
  const over: string[] = [];
  if (c.wage.other_pay === true) under.push(OTHER_PAY_YES);
  else if (c.wage.other_pay == null) under.push(OTHER_PAY_UNKNOWN);
  if (kind === "monthly" && c.wage.weekly_holiday_pay === "separate") under.push(HOLIDAY_PAY_SEPARATE);
  if (c.wage.overtime_included === true) over.push(OVERTIME_YES);
  else if (overLegalHours) over.push(OVER_LEGAL_HOURS);
  else if (c.wage.overtime_included == null) over.push(OVERTIME_UNKNOWN);
  return { under, over };
}

// 요일·시간이 정해진 근무에서, 근로시간을 아는 날의 하루 근로시간(분). 스케줄 근무면 빈 배열.
function knownDayMinutes(c: ContractExtraction) {
  if (c.schedule_fixed === false) return { days: [], unknown: 0 };
  const { known, unread, impossible } = splitSchedule(c.schedule);
  return {
    days: known.map((e) => ({ day: e.day, minutes: netWorkMinutes(e) ?? 0 })).filter((d) => d.minutes > 0),
    unknown: unread.length + impossible.length,
  };
}

// weeklyMinutes: 주 소정근로시간(분). 일정에서 계산했거나 사용자가 입력한 값이고, 모르면 null (rules/index.ts).
// 금액을 점검하지 않는 임금 형태(기타, 모름)면 null.
export function wageBasisOf(c: ContractExtraction, weeklyMinutes: number | null, today: Date): WageBasisResult | null {
  const kind = wageKindOf(c);
  if (kind == null) return null;
  const label = WAGE_LABEL[kind];
  const amount = c.wage.amount;
  if (amount == null || amount <= 0) {
    return {
      basis: null,
      label,
      summary: `${label}을 확인할 수 없어요.`,
      detail: `계약서에서 ${label}을 찾지 못했어요. ${label}이 적혀 있는지 확인해 보세요.`,
    };
  }
  if (kind === "hourly") {
    return {
      basis: {
        kind,
        label,
        amount,
        hours: 1,
        perHour: amount,
        perHourBest: amount,
        how: "",
        howBest: "",
        under: [],
        over: [],
        uniform: true,
      },
    };
  }

  const { days, unknown } = knownDayMinutes(c);
  const longest = Math.max(0, ...days.map((d) => d.minutes));

  if (kind === "monthly") {
    const startYear = (parseDate(c.contract_period.start) ?? today).getUTCFullYear();
    if (startYear < MONTHLY_CONVERSION_FROM_YEAR) {
      return {
        basis: null,
        label,
        summary: `${MONTHLY_CONVERSION_FROM_YEAR - 1}년 이전에 시작한 월급 계약이라 금액은 점검하지 못했어요.`,
        detail: `월급을 시간당 금액으로 바꾸는 기준이 ${MONTHLY_CONVERSION_FROM_YEAR}년 1월 1일에 바뀌었어요. 그 전에 시작한 계약은 지금 기준으로 계산하면 맞지 않을 수 있어서 점검하지 않았어요. 지금도 일하고 있다면 고용노동부 고객상담센터(1350)에서 확인해 보세요.`,
      };
    }
    if (weeklyMinutes == null || weeklyMinutes <= 0) {
      return {
        basis: null,
        label,
        summary: "근무 시간을 몰라 월급을 시간당 금액으로 바꾸지 못했어요.",
        detail:
          "월급은 일주일 근무 시간으로 한 달 기준 시간을 구하고, 그 시간으로 나눠서 최저시급과 비교해요. 확인 화면에서 근무 요일과 시간을 넣거나 일주일 근무 시간을 입력하면 다시 확인할 수 있어요.",
      };
    }
    const { exact, rounded, holidayMinutes } = monthlyBaseHours(weeklyMinutes);
    const perHour = amount / rounded;
    const week = formatDuration(weeklyMinutes);
    const counted =
      weeklyMinutes > LEGAL_WEEKLY_MINUTES ? ` 가운데 ${formatDuration(LEGAL_WEEKLY_MINUTES)}까지만 세고,` : "에";
    const hoursText =
      holidayMinutes > 0
        ? `주 ${week}${counted} 주휴시간 ${formatDuration(Math.round(holidayMinutes))}을 더하면 한 달 기준 시간은 ${rounded}시간이에요.`
        : `주 ${week}이면 한 달 기준 시간은 ${rounded}시간이에요(주 15시간 미만이라 주휴시간은 더하지 않아요).`;
    return {
      basis: {
        kind,
        label,
        amount,
        hours: rounded,
        perHour,
        perHourBest: amount / exact,
        how: `${hoursText} 월급 ${formatWon(amount)}을 ${rounded}시간으로 나누면 시간당 ${formatWon(Math.floor(perHour))}이에요.`,
        howBest:
          rounded - exact < 1e-9
            ? ""
            : `다만 ${rounded}시간은 소수점을 올린 값이고, 올리지 않은 약 ${exact.toFixed(2)}시간으로 나누면 시간당 ${formatWon(Math.floor(amount / exact))}이에요. 소수점까지 계산해도 되는 것이라서 이 금액으로 봤어요.`,
        ...caveats(c, kind, weeklyMinutes > LEGAL_WEEKLY_MINUTES || longest > LEGAL_DAILY_MINUTES),
        uniform: true,
      },
    };
  }

  // 일급: 최저임금은 시간당 금액이라 8시간 일하는 날은 8시간분, 5시간 일하는 날은 5시간분 이상이어야 한다 (1350 상담, 2026-12-08).
  // 근무일마다 같은 금액을 받으니, 근로시간이 가장 긴 날의 시간당 금액이 가장 낮다. 그날이 기준 이상이면 다른 날도 기준 이상이다.
  // 요일별 시간이 없으면 계약서에 적힌(또는 사용자가 입력한) 하루 근로시간을 쓴다.
  // 요일 없이 근무 시각이 적혀 있으면 그 시각으로 계산한 하루 근로시간을 먼저 쓴다 (rules/helpers.ts의 dailyWorkOf)
  const statedMinutes =
    dailyWorkOf(c)?.workMinutes ??
    (c.daily_work_hours != null && c.daily_work_hours > 0 ? Math.round(c.daily_work_hours * 60) : null);
  const dayMinutes = days.length > 0 ? longest : statedMinutes;
  if (dayMinutes == null) {
    return {
      basis: null,
      label,
      summary: "하루 근무 시간을 몰라 일급을 시간당 금액으로 바꾸지 못했어요.",
      detail:
        "일급은 하루 근무 시간(휴게시간 제외)으로 나눠서 최저시급과 비교해요. 확인 화면에서 근무 요일과 시간을 넣거나 하루 근무 시간을 입력하면 다시 확인할 수 있어요.",
    };
  }
  const hours = Math.min(dayMinutes, LEGAL_DAILY_MINUTES) / 60;
  const perHour = amount / hours;
  const uniform = days.every((d) => d.minutes === longest);
  const longestDays = [...new Set(days.filter((d) => d.minutes === longest).map((d) => d.day))].join("·");
  const which = uniform ? "하루 근무 시간" : `근무 시간이 가장 긴 ${longestDays}요일의`;
  const counted =
    dayMinutes > LEGAL_DAILY_MINUTES ? ` 가운데 ${formatDuration(LEGAL_DAILY_MINUTES)}(법으로 정한 하루 근로시간)` : "";
  const { under, over } = caveats(c, kind, dayMinutes > LEGAL_DAILY_MINUTES);
  if (unknown > 0 && days.length > 0) over.push(UNKNOWN_DAYS);
  return {
    basis: {
      kind,
      label,
      amount,
      hours,
      perHour,
      perHourBest: perHour,
      how: `일급 ${formatWon(amount)}을 ${which} ${formatDuration(dayMinutes)}${counted}으로 나누면 시간당 ${formatWon(Math.floor(perHour))}이에요.`,
      howBest: "",
      under,
      over,
      uniform,
    },
  };
}

// 판정에 쓸 시간당 금액과 그 계산 과정. thresholds는 견줄 기준 금액(시간당)들이다.
// 평소에는 화면에 보여 주는 값(perHour, 월급은 209시간처럼 올린 시간으로 나눈 값)을 그대로 쓴다. 두 값이 어느 기준에서도 같은 쪽에 있기 때문이다.
// 올린 시간으로 나누면 기준에 못 미치는데 소수점까지 계산하면 기준 이상인 월급만, 소수점까지 계산한 값으로 보고 그렇게 계산했다고 알린다.
export function perHourView(b: WageBasis, thresholds: number[]): { perHour: number; how: string } {
  const between = thresholds.some((t) => b.perHour < t && b.perHourBest >= t);
  return between ? { perHour: b.perHourBest, how: `${b.how} ${b.howBest}` } : { perHour: b.perHour, how: b.how };
}

// 이 근무 시간에서 최저임금을 맞추려면 받아야 하는 금액 (월급이면 한 달, 일급이면 하루).
// 고용노동부가 안내하는 월 환산액처럼 한 달 기준 시간을 올린 값으로 계산한다.
export function requiredAmount(basis: WageBasis, minWage: number): number {
  return Math.ceil(minWage * basis.hours - 1e-6);
}
