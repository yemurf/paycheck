import type { ContractExtraction } from "../lib/contract-schema";
import { ASK } from "./correction-requests";
import { formatWon, parseDate } from "./helpers";
import { BASIS, BASIS_CONVERTED, LATEST_MIN_WAGE_YEAR, minWageFor } from "./standards";
import type { RuleResult } from "./types";
import { perHourView, requiredAmount, wageBasisOf, wageKindOf, type WageBasis } from "./wage-basis";

// UTC 날짜 → "2025년 6월 30일"
const formatDate = (d: Date) => `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;

const rule = { id: "R1", title: "최저임금", basis: BASIS.R1 } as const;

// 급여가 시급인지 월급인지 모를 때. 금액을 시급으로 넘겨짚으면 월급 200만 원이 "최저시급 이상"이 된다.
export function wageTypeUnknown(): RuleResult {
  return {
    ...rule,
    status: "check",
    summary: "급여 형태를 몰라 금액은 점검하지 못했어요.",
    detail:
      "급여가 시급인지 월급인지 확인되지 않았어요. 확인 화면에서 급여 형태를 고르면 최저임금, 수습 기간 급여, 주휴수당을 다시 점검할 수 있어요.",
  };
}

const WAGE_CLAIM_NOTE = "최저시급보다 적게 받았다면 임금체불로 고용노동부에 신고할 수 있어요.";

// 처음으로 최저시급보다 낮아지는 해. 계약기간이 최저시급이 오르는 해까지 이어질 때만 있다.
// 끝나는 날이 없거나(모름) 기간을 정하지 않은 계약은 지금도 일하고 있다고 보고, 최저시급 표의 마지막 해까지 본다.
function firstShortYear(c: ContractExtraction, perHour: number, startYear: number): { shortYear: number | null; end: Date | null } {
  const end = c.contract_period.indefinite ? null : parseDate(c.contract_period.end);
  const lastYear = end ? end.getUTCFullYear() : Math.max(startYear, LATEST_MIN_WAGE_YEAR);
  for (let year = startYear + 1; year <= lastYear; year++) {
    if (perHour < minWageFor(year)) return { shortYear: year, end };
  }
  return { shortYear: null, end };
}

// 월급·일급: 시간당 금액으로 바꿔서 본다 (rules/wage-basis.ts).
// weeklyMinutes는 월급을 바꿀 때 쓰는 주 소정근로시간(분)이고, 모르면 null이다.
function checkConvertedMinWage(c: ContractExtraction, today: Date, weeklyMinutes: number | null): RuleResult {
  const converted = { ...rule, basis: BASIS_CONVERTED.R1 };
  const found = wageBasisOf(c, weeklyMinutes, today);
  if (!found?.basis) {
    return { ...converted, status: "check", summary: found?.summary ?? "", detail: found?.detail ?? "" };
  }
  const b: WageBasis = found.basis;
  const per = b.kind === "monthly" ? "한 달에" : "하루에";

  const start = parseDate(c.contract_period.start);
  const startYear = (start ?? today).getUTCFullYear();
  const min = minWageFor(startYear);
  const premise = start
    ? undefined
    : `계약 시작일을 몰라서 올해(${startYear}년) 기준으로 확인했어요. 시작일을 넣으면 그해 기준으로 다시 볼 수 있어요.`;
  const note = premise ? `${premise} ` : "";
  const base = { ...converted, ...(premise && { premise }) };
  // 월급은 한 달 기준 시간의 소수점을 올려 나눈 값을 보여 주지만, 소수점까지 계산해 최저시급 이상이면 기준에 맞는 것으로 본다
  // (올려도 되고 소수점까지 계산해도 된다. 1350 상담, 2026-12-08)
  const v = perHourView(b, [min]);
  const shown = Math.floor(v.perHour);
  const need = requiredAmount(b, min);

  if (v.perHour < min) {
    if (b.under.length > 0) {
      return {
        ...base,
        status: "check",
        summary: `${b.label}만 시간당으로 계산하면 ${formatWon(shown)}으로 ${startYear}년 최저시급 ${formatWon(min)}보다 낮게 나와요.`,
        detail: `${note}${v.how} ${startYear}년 최저시급 ${formatWon(min)}보다 낮아요. 다만 이 계산만으로는 판단하기 어려워요. ${b.under.join(" ")} 사장님께 임금이 어떻게 구성되는지 확인해 보세요.`,
        request: ASK.wageMakeup(b.label),
      };
    }
    return {
      ...base,
      status: "problem",
      summary: `${b.label} ${formatWon(b.amount)}을 시간당으로 계산하면 ${formatWon(shown)}으로, ${startYear}년 최저시급 ${formatWon(min)}보다 낮아요.`,
      detail: [
        `${note}${v.how}`,
        `${startYear}년 최저시급은 ${formatWon(min)}이라서, 이 근무 시간이면 ${b.label}이 ${formatWon(need)} 이상이어야 해요.`,
        `계약서의 ${b.label}은 이보다 ${formatWon(need - b.amount)} 적어요.`,
        ...b.over,
        WAGE_CLAIM_NOTE,
      ].join(" "),
      amount: { label: `${per} 부족한 금액`, value: need - b.amount },
    };
  }

  // 여기부터는 계산으로는 최저시급 이상. 금액에 연장근로수당 등이 섞여 있을 수 있으면 "문제 없어요"라고 하지 않는다.
  if (b.over.length > 0) {
    return {
      ...base,
      status: "check",
      summary: `${b.label}을 시간당으로 계산하면 최저시급 이상인데, 확인이 더 필요해요.`,
      detail: `${note}${v.how} ${startYear}년 최저시급 ${formatWon(min)} 이상이에요. 다만 ${b.over.join(" ")}`,
      request: ASK.wageMakeup(b.label),
    };
  }

  // 다음 해 기준도 소수점까지 계산한 값으로 본다
  const { shortYear, end } = firstShortYear(c, b.perHourBest, startYear);
  if (shortYear != null && end) {
    const needNext = requiredAmount(b, minWageFor(shortYear));
    return {
      ...base,
      status: "check",
      summary: `${shortYear}년 1월 1일부터는 ${b.label}이 ${formatWon(needNext)} 이상이어야 해요.`,
      detail: `${note}${v.how} 계약이 ${formatDate(end)}까지라 ${shortYear}년 최저시급도 적용돼요. ${shortYear}년 최저시급은 ${formatWon(minWageFor(shortYear))}이라서, 그때부터는 ${b.label}이 ${formatWon(needNext - b.amount)} 올라야 해요. 인상 약속이 있는지 확인해 보세요.`,
      amount: { label: `${shortYear}년부터 ${per} 올라야 할 금액`, value: needNext - b.amount },
      request: ASK.raisePlanned(b.label, shortYear),
    };
  }
  if (shortYear != null) {
    const thisYear = today.getUTCFullYear();
    const year = Math.max(shortYear, Math.min(thisYear, LATEST_MIN_WAGE_YEAR));
    const needNow = requiredAmount(b, minWageFor(year));
    const why = c.contract_period.indefinite ? "기간을 정하지 않은 계약이라" : "계약서에 끝나는 날이 없어서";
    const already = year > shortYear;
    return {
      ...base,
      status: "check",
      summary: already
        ? `지금도 일하고 있다면 ${b.label}이 ${formatWon(needNow)} 이상이어야 해요.`
        : `${shortYear}년 1월 1일부터는 ${b.label}이 ${formatWon(needNow)} 이상이어야 해요.`,
      detail: already
        ? `${note}${v.how} ${why} 지금도 일하고 있다고 보고 확인했어요. ${year}년 최저시급은 ${formatWon(minWageFor(year))}이라 ${b.label}이 ${formatWon(needNow - b.amount)} 올라야 해요. 사장님께 ${b.label}을 올려 달라고 요청할 수 있어요.`
        : `${note}${v.how} ${why} 계속 일한다고 보고 확인했어요. ${shortYear}년 최저시급은 ${formatWon(minWageFor(year))}이라서, 그때부터는 ${b.label}이 ${formatWon(needNow - b.amount)} 올라야 해요. 인상 약속이 있는지 확인해 보세요.`,
      amount: {
        label: already ? `${year}년 기준 ${per} 올라야 할 금액` : `${shortYear}년부터 ${per} 올라야 할 금액`,
        value: needNow - b.amount,
      },
      request: already ? ASK.raiseNow(b.label) : ASK.raisePlanned(b.label, shortYear),
    };
  }

  return {
    ...base,
    status: "ok",
    summary: `${b.label} ${formatWon(b.amount)}은 시간당 ${formatWon(shown)}으로, ${startYear}년 최저시급 ${formatWon(min)} 이상이에요.`,
    detail: `${note}${v.how} ${startYear}년 최저시급 ${formatWon(min)} 이상이에요.`,
  };
}

// weeklyMinutes: 주 소정근로시간(분). 월급을 시간당 금액으로 바꿀 때만 쓴다
export function checkMinWage(c: ContractExtraction, today: Date, weeklyMinutes: number | null = null): RuleResult {
  const kind = wageKindOf(c);
  if (kind === "monthly" || kind === "daily") return checkConvertedMinWage(c, today, weeklyMinutes);

  const wage = c.wage.amount;
  if (wage == null) {
    return {
      ...rule,
      status: "check",
      summary: "시급을 확인할 수 없어요.",
      detail: "계약서에서 시급을 찾지 못했어요. 시급이 적혀 있는지 확인해 보세요.",
    };
  }

  const start = parseDate(c.contract_period.start);
  const startYear = (start ?? today).getUTCFullYear();
  const min = minWageFor(startYear);
  // 시작일을 모르면 오늘이 속한 해를 기준으로 본다. 실제 계약 연도와 다를 수 있으니 결과마다 밝힌다.
  const premise = start
    ? undefined
    : `계약 시작일을 몰라서 올해(${startYear}년) 기준으로 확인했어요. 시작일을 넣으면 그해 기준으로 다시 볼 수 있어요.`;
  const note = premise ? `${premise} ` : "";
  const base = { ...rule, ...(premise && { premise }) };

  if (wage < min) {
    return {
      ...base,
      status: "problem",
      summary: `시급 ${formatWon(wage)}이 ${startYear}년 최저시급 ${formatWon(min)}보다 낮아요.`,
      detail: `${note}${startYear}년 최저시급은 ${formatWon(min)}이에요. 계약서의 시급은 이보다 시간당 ${formatWon(min - wage)} 적어요. ${WAGE_CLAIM_NOTE}`,
      amount: { label: "시간당 부족한 금액", value: min - wage },
    };
  }

  const { shortYear, end } = firstShortYear(c, wage, startYear);

  if (shortYear != null && end) {
    const next = minWageFor(shortYear);
    return {
      ...base,
      status: "check",
      summary: `${shortYear}년 1월 1일부터는 시급이 ${formatWon(next)} 이상이어야 해요.`,
      detail: `${note}계약이 ${formatDate(end)}까지라 ${shortYear}년 최저시급도 적용돼요. ${shortYear}년 최저시급은 ${formatWon(next)}이라서, 그때부터는 시급이 시간당 ${formatWon(next - wage)} 올라야 해요. 인상 약속이 있는지 확인해 보세요.`,
      amount: { label: `${shortYear}년부터 시간당 올라야 할 금액`, value: next - wage },
      request: ASK.raisePlanned("시급", shortYear),
    };
  }

  if (shortYear != null) {
    // 지금도 일하고 있다면 올해 최저시급이 기준이다. 아직 오르기 전이면 오르는 해를 알려준다.
    const thisYear = today.getUTCFullYear();
    const year = Math.max(shortYear, Math.min(thisYear, LATEST_MIN_WAGE_YEAR));
    const nowMin = minWageFor(year);
    const why = c.contract_period.indefinite ? "기간을 정하지 않은 계약이라" : "계약서에 끝나는 날이 없어서";
    const already = year > shortYear;
    return {
      ...base,
      status: "check",
      summary: already
        ? `지금도 일하고 있다면 시급이 ${formatWon(nowMin)} 이상이어야 해요.`
        : `${shortYear}년 1월 1일부터는 시급이 ${formatWon(nowMin)} 이상이어야 해요.`,
      detail: already
        ? `${note}${why} 지금도 일하고 있다고 보고 확인했어요. ${year}년 최저시급은 ${formatWon(nowMin)}이라 시급이 시간당 ${formatWon(nowMin - wage)} 올라야 해요. 사장님께 시급을 올려 달라고 요청할 수 있어요.`
        : `${note}${why} 계속 일한다고 보고 확인했어요. ${shortYear}년 최저시급은 ${formatWon(nowMin)}이라서, 그때부터는 시급이 시간당 ${formatWon(nowMin - wage)} 올라야 해요. 인상 약속이 있는지 확인해 보세요.`,
      amount: {
        label: already ? `${year}년 기준 시간당 올라야 할 금액` : `${shortYear}년부터 시간당 올라야 할 금액`,
        value: nowMin - wage,
      },
      request: already ? ASK.raiseNow("시급") : ASK.raisePlanned("시급", shortYear),
    };
  }

  return {
    ...base,
    status: "ok",
    summary: `시급 ${formatWon(wage)}은 ${startYear}년 최저시급 ${formatWon(min)} 이상이에요.`,
    detail: `${note}${startYear}년 최저시급은 ${formatWon(min)}이고, 계약서의 시급은 그 이상이에요.`,
  };
}
