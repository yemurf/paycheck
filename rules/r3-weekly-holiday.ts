import type { ContractExtraction } from "../lib/contract-schema";
import { ASK } from "./correction-requests";
import { formatDuration, formatWon, parseDate } from "./helpers";
import { BASIS, BASIS_CONVERTED, minWageFor, WEEKLY_HOLIDAY_MAX_MINUTES, WEEKLY_HOLIDAY_MIN_MINUTES } from "./standards";
import type { RuleResult } from "./types";
import { WAGE_LABEL, wageBasisOf, wageKindOf } from "./wage-basis";

// 1주 주휴수당 = min(주 소정근로시간, 40) ÷ 40 × 8 × 시급
export function weeklyHolidayPay(weeklyMinutes: number, wage: number): number {
  const minutes = Math.min(weeklyMinutes, WEEKLY_HOLIDAY_MAX_MINUTES);
  return Math.round((minutes / WEEKLY_HOLIDAY_MAX_MINUTES) * 8 * wage);
}

// 주휴수당은 근로관계가 일주일(7일) 이상 이어질 때 생긴다. 하루만 일하고 끝나는 일용직은 대상이 아니지만,
// 계약을 이어 가며 7일 이상 근로관계를 유지하고 주 15시간 이상, 정한 날에 결근 없이 일했다면 생긴다 (1350 상담, 2026-12-08).
const WEEKLY_HOLIDAY_MIN_CONTRACT_DAYS = 7;

// 계약기간이 며칠인지 (시작일과 종료일 포함). 기간을 정하지 않았거나 날짜를 모르면 null.
function contractDays(period: ContractExtraction["contract_period"]): number | null {
  if (period.indefinite) return null;
  const start = parseDate(period.start);
  const end = parseDate(period.end);
  if (!start || !end || end < start) return null;
  return Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

// 시급에 주휴수당을 포함하려면, 포함한 시급이 최저시급에 주휴수당분까지 더한 금액 이상이어야 한다.
// 주 15~40시간이면 주휴시간이 근로시간의 20%라서 최저시급 × 1.2가 된다.
export function minWageWithHolidayPay(weeklyMinutes: number, minWage: number): number {
  const holidayMinutes = (Math.min(weeklyMinutes, WEEKLY_HOLIDAY_MAX_MINUTES) / WEEKLY_HOLIDAY_MAX_MINUTES) * 8 * 60;
  return Math.ceil((minWage * (weeklyMinutes + holidayMinutes)) / weeklyMinutes);
}

export function checkWeeklyHoliday(
  c: ContractExtraction,
  weeklyMinutes: number | null,
  today: Date = new Date(),
): RuleResult {
  // 월급·일급은 시간당 금액으로 바꿔서 본다 (rules/wage-basis.ts)
  const kind = wageKindOf(c) ?? "hourly";
  const converted = kind !== "hourly";
  const label = WAGE_LABEL[kind];
  const base = { id: "R3", title: "주휴수당", basis: converted ? BASIS_CONVERTED.R3 : BASIS.R3 } as const;

  if (weeklyMinutes != null && weeklyMinutes < WEEKLY_HOLIDAY_MIN_MINUTES) {
    const hours = formatDuration(weeklyMinutes);
    return {
      ...base,
      status: "ok",
      summary: `주 ${hours}이라 주휴수당 대상이 아니에요.`,
      detail: `주휴수당은 일주일에 15시간 이상 일할 때 받아요. 이 계약은 주 ${hours}이에요.`,
    };
  }

  // 계약기간이 일주일이 안 되는 계약(하루 단위 일용직 등)은 이 계약만으로는 주휴수당이 생기지 않고, 계속 일하는지에 달려 있다.
  // 계약서만으로는 알 수 없어서, 주휴수당이 없다고 적혀 있어도 "기준과 달라요"라고 하지 않는다.
  // 따로 주거나 포함해서 준다고 적힌 계약은 아래에서 보통 계약처럼 본다.
  const periodDays = contractDays(c.contract_period);
  const pay = c.wage.weekly_holiday_pay;
  if (periodDays != null && periodDays < WEEKLY_HOLIDAY_MIN_CONTRACT_DAYS && (pay === "none" || pay == null)) {
    return {
      ...base,
      status: "check",
      summary: `계약기간이 ${periodDays}일이라, 일주일 이상 계속 일할 때만 주휴수당이 생겨요.`,
      detail: `주휴수당은 근로관계가 일주일(7일) 이상 이어질 때 생겨요. 이 계약은 기간이 ${periodDays}일이라 이 계약만으로는 주휴수당 대상이 아니에요. 다만 하루 단위로 계약하더라도 계약을 이어 가며 일주일 이상 계속 일하고, 일주일에 15시간 이상, 정한 날에 빠지지 않고 일했다면 주휴수당을 받아야 해요.`,
    };
  }

  if (weeklyMinutes == null) {
    return {
      ...base,
      status: "check",
      summary: "근무 시간이 정해져 있지 않아 주휴수당 대상인지 판단하기 어려워요.",
      detail:
        "4주 동안 평균해서 일주일에 15시간 이상(4주 합계 60시간 이상) 일하면 주휴수당을 받아요. 확인 화면에서 4주 평균 주 근무시간을 입력하면 다시 확인할 수 있어요.",
    };
  }
  const hours = formatDuration(weeklyMinutes);

  // 월급은 주휴시간까지 넣어 시간당 금액을 구하니(최저임금법 시행령 제5조 제1항 제3호), 주휴수당이 들어 있는지는 최저임금 항목이 함께 본다.
  // 여기서는 그렇게 계산했다는 것을 알리고, 계약서에 "주휴수당 없음"이라고 적혀 있을 때만 확인을 권한다.
  // 월급에는 주휴수당이 들어 있다: 주 40시간의 209시간, 주 20시간의 약 104시간이 주휴시간까지 포함한 시간이다 (1350 상담, 2026-12-08).
  if (kind === "monthly") {
    if (pay === "none") {
      return {
        ...base,
        status: "check",
        summary: `주 ${hours} 일하는 월급 계약인데 주휴수당이 없다고 적혀 있어요.`,
        detail:
          "일주일에 15시간 이상 일하면 주휴수당을 받아야 해요. 월급은 보통 주휴수당까지 들어 있는 금액으로 보는데, 이 계약서에는 주휴수당이 없다고 적혀 있어요. 월급에 주휴수당이 들어 있는 것이 맞는지 사장님께 확인해 보세요.",
        request: ASK.holidayPay(),
      };
    }
    if (pay === "separate") {
      return {
        ...base,
        status: "ok",
        summary: `주 ${hours} 일해서 주휴수당 대상이고, 따로 준다고 적혀 있어요.`,
        detail: "일주일에 15시간 이상 일하면 주휴수당을 받아요. 이 계약은 월급과 따로 준다고 적혀 있어요.",
      };
    }
    return {
      ...base,
      status: "ok",
      summary: `주 ${hours} 일해서 주휴수당 대상이고, 월급에 들어 있다고 보고 계산했어요.`,
      detail:
        "일주일에 15시간 이상 일하면 주휴수당을 받아요. 월급은 보통 주휴수당까지 들어 있는 금액이라서, 최저임금 항목에서 주휴시간까지 넣어 월급이 충분한지 계산했어요. 최저임금 항목의 결과를 함께 봐 주세요.",
    };
  }

  // 시급은 계약서 금액 그대로, 일급은 하루 근로시간으로 나눈 시간당 금액으로 본다.
  // 일급인데 근무일마다 근로시간이 다르면 시간당 금액이 날마다 달라서 주휴수당 금액은 계산하지 않는다.
  const found = wageBasisOf(c, weeklyMinutes, today);
  const b = found?.basis ?? null;
  const wage = b == null ? null : b.perHour;
  // "시급이 얼마 이상이어야 해요"에서 견주는 값의 이름
  const perHourName = converted ? `${label}을 시간당으로 계산한 금액` : "시급";
  const weekly = wage == null || (b != null && !b.uniform) ? null : weeklyHolidayPay(weeklyMinutes, wage);
  const payText = weekly == null ? "" : ` 이 계약이면 1주에 ${formatWon(weekly)}이에요.`;
  const amount = weekly == null ? undefined : { label: "1주 주휴수당", value: weekly };

  switch (pay) {
    case "none":
      return {
        ...base,
        status: "problem",
        summary: `주 ${hours} 일하는데 주휴수당이 없다고 적혀 있어요.`,
        detail: `일주일에 15시간 이상 일하면 주휴수당을 받아야 해요.${payText}`,
        amount,
      };
    case "included": {
      // 주휴수당을 시급·일급에 포함하는 방식이 법에 정해져 있지는 않고, 사업장이 계산을 편하게 하려고 쓴다.
      // 최저임금과 주휴수당을 계산한 금액 이상이면 문제 되지 않고, 모자라면 법 위반이 될 수 있다 (1350 상담, 2026-11-03, 2026-12-08).
      if (wage == null) {
        return {
          ...base,
          status: "check",
          summary: `주휴수당이 ${label}에 포함돼 있다고 적혀 있어요.`,
          detail: converted
            ? `${label}에 주휴수당을 포함하는 계약도 있어요. 다만 ${perHourName}이 최저시급에 주휴수당분까지 더한 금액 이상이어야 해요. ${found && !found.basis ? found.detail : ""}`
            : "시급에 주휴수당을 포함하는 계약도 있어요. 다만 그 시급이 최저시급에 주휴수당분까지 더한 금액 이상이어야 해요. 시급을 확인해 보세요.",
          request: ASK.holidayPayIncluded(label),
        };
      }
      const year = (parseDate(c.contract_period.start) ?? today).getUTCFullYear();
      const min = minWageFor(year);
      const required = minWageWithHolidayPay(weeklyMinutes, min);
      const how = converted && b ? `${b.how} ` : "";
      const shown = Math.floor(wage);
      if (wage >= required) {
        // 금액에 연장근로수당 등이 섞여 있을 수 있으면 "문제 없어요"라고 하지 않는다
        if (b != null && b.over.length > 0) {
          return {
            ...base,
            status: "check",
            summary: `주휴수당이 ${label}에 포함돼 있고 계산으로는 기준을 넘는데, 확인이 더 필요해요.`,
            detail: `${how}${label}에 주휴수당을 포함하려면 ${perHourName}이 ${year}년 최저시급 ${formatWon(min)}에 주휴수당분을 더한 시간당 ${formatWon(required)} 이상이어야 하고, 계산으로는 그 이상이에요. 다만 ${b.over.join(" ")}`,
            request: ASK.holidayPayIncluded(label),
          };
        }
        return {
          ...base,
          status: "ok",
          summary: `주휴수당이 ${label}에 포함돼 있고, 포함해도 최저시급 기준을 넘어요.`,
          detail: `${how}${label}에 주휴수당을 포함하는 방식이 법에 따로 정해져 있지는 않지만, 포함한 금액이 충분하면 문제 되지 않아요. 그러려면 ${perHourName}이 ${year}년 최저시급 ${formatWon(min)}에 주휴수당분을 더한 시간당 ${formatWon(required)} 이상이어야 하는데, 이 계약은 그 이상이에요.`,
        };
      }
      return {
        ...base,
        status: "check",
        summary: `주휴수당이 ${label}에 포함돼 있다고 적혀 있는데, 포함하기엔 ${label}이 낮아요.`,
        detail: `${how}${label}에 주휴수당을 포함하는 계약도 있어요. 다만 그러려면 ${perHourName}이 ${year}년 최저시급 ${formatWon(min)}에 주휴수당분을 더한 시간당 ${formatWon(required)} 이상이어야 해요. 이 계약의 ${converted ? "시간당 금액" : "시급"} ${formatWon(shown)}은 그보다 ${formatWon(required - shown)} 적어서, 주휴수당을 따로 받아야 할 수 있어요.`,
        amount: { label: "주휴수당 포함 시 시간당 부족한 금액", value: required - shown },
        request: ASK.holidayPayIncluded(label),
      };
    }
    case "separate":
      return {
        ...base,
        status: "ok",
        summary: `주 ${hours} 일해서 주휴수당 대상이고, 따로 준다고 적혀 있어요.`,
        detail: `일주일에 15시간 이상 일하면 주휴수당을 받아요.${payText}`,
        amount,
      };
    default:
      return {
        ...base,
        status: "check",
        summary: `주 ${hours} 일해서 주휴수당 대상인데, 계약서에 언급이 없어요.`,
        detail: `일주일에 15시간 이상 일하면 주휴수당을 받아야 해요.${payText} 주휴수당을 주는지 확인해 보세요.`,
        amount,
        request: ASK.holidayPay(),
      };
  }
}
