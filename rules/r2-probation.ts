import type { ContractExtraction } from "../lib/contract-schema";
import { ASK } from "./correction-requests";
import { formatPercent, formatWon, isAtLeastOneYear, parseDate } from "./helpers";
import { BASIS, BASIS_CONVERTED, minWageFor, PROBATION_MAX_MONTHS, PROBATION_MIN_PERCENT } from "./standards";
import type { RuleResult } from "./types";
import { perHourView, WAGE_LABEL, wageBasisOf, wageKindOf } from "./wage-basis";

// 단순노무 직종인지는 업무 내용만으로 정하기 어렵고 통계청 직업분류로 확인해야 한다 (1350 상담, 2026-11-03)
const SIMPLE_LABOR_NOTE =
  "다만 단순노무 직종이면 수습 기간이어도 급여를 줄일 수 없어요. 단순노무인지는 업무 내용만으로 정하기 어려워서 통계청 한국표준직업분류로 확인해야 해요.";

const WAGE_CLAIM_NOTE = "받아야 할 임금보다 적게 받았다면 임금체불로 고용노동부에 신고할 수 있어요.";

// weeklyMinutes: 주 소정근로시간(분). 월급을 시간당 금액으로 바꿀 때만 쓴다
export function checkProbation(c: ContractExtraction, today: Date, weeklyMinutes: number | null = null): RuleResult {
  // 월급·일급은 시간당 금액으로 바꿔서 같은 기준으로 본다 (rules/wage-basis.ts)
  const kind = wageKindOf(c) ?? "hourly";
  const converted = kind !== "hourly";
  const label = WAGE_LABEL[kind]; // 줄이는 임금: 시급, 월급, 일급
  const perHourName = converted ? "시간당 금액" : "시급"; // 최저시급과 견주는 값
  const base = { id: "R2", title: "수습 기간 급여", basis: converted ? BASIS_CONVERTED.R2 : BASIS.R2 } as const;

  const p = c.probation;
  const hasProbation = p.exists === true || p.months != null || p.wage_rate != null;
  if (!hasProbation) {
    return {
      ...base,
      status: "ok",
      summary: "수습 기간에 급여를 줄인다는 내용이 없어요.",
      detail: "계약서에 수습 기간이나 수습 중 급여가 따로 적혀 있지 않아요.",
    };
  }

  if (p.wage_rate == null) {
    return {
      ...base,
      status: "check",
      summary: "수습 기간 중 급여가 적혀 있지 않아요.",
      detail: `수습 기간이 있지만 그동안 급여를 얼마나 주는지 적혀 있지 않아요. 수습 중에도 ${label}이 같은지 확인해 보세요. ${SIMPLE_LABOR_NOTE}`,
      request: ASK.probationWage(label),
    };
  }

  // 비율은 반올림하지 않는다. 89.5%를 90%로 올리면 90% 경계 아래인 계약을 놓친다.
  // 0.9 같은 소수를 그대로 곱하면 9,288원이 9,287.99…원이 될 수 있어서, 1만분율 정수로 바꿔 곱한다.
  const rate = Math.round(p.wage_rate * 10_000);
  const percent = formatPercent(p.wage_rate);
  if (rate >= 10_000) {
    return {
      ...base,
      status: "ok",
      summary: "수습 기간이 있지만 급여는 줄이지 않아요.",
      detail: `수습 기간에도 같은 ${label}을 받는 계약이에요.`,
    };
  }

  const found = wageBasisOf(c, weeklyMinutes, today);
  if (!found?.basis) {
    // 금액이 없을 때와, 월급·일급인데 근무 시간을 몰라 시간당 금액으로 바꾸지 못했을 때
    const noAmount = c.wage.amount == null;
    return {
      ...base,
      status: "check",
      summary: noAmount
        ? `수습 중 ${label}을 ${percent}로 줄이는데, ${label}을 확인할 수 없어요.`
        : `수습 중 ${label}을 ${percent}로 줄이는데, 최저시급 기준에 맞는지 계산하지 못했어요.`,
      detail: noAmount
        ? `${label}이 적혀 있지 않아 수습 중 ${label}이 최저시급 기준에 맞는지 판단하지 못했어요. ${SIMPLE_LABOR_NOTE}`
        : `${found?.detail ?? ""} ${SIMPLE_LABOR_NOTE}`,
    };
  }
  const b = found.basis;

  const startYear = (parseDate(c.contract_period.start) ?? today).getUTCFullYear();
  const min = minWageFor(startYear);
  const floor = (min * PROBATION_MIN_PERCENT) / 100;
  // 줄인 금액을 최저시급, 최저시급의 90%와 견준다. 월급은 한 달 기준 시간의 소수점을 올려 나눈 값을 보여 주지만,
  // 소수점까지 계산해 기준 이상이면 기준에 맞는 것으로 본다 (rules/wage-basis.ts의 perHourView. 시급·일급은 값이 하나다)
  const v = perHourView(b, [(min * 10_000) / rate, (floor * 10_000) / rate]);
  const reduced = (v.perHour * rate) / 10_000;
  // 판정은 reduced(소수 포함)로 하고, 화면에는 원 미만을 버려서 보여준다.
  // 반올림하면 9,287.6원이 "9,288원"으로 보여 "9,288원보다 낮아요"와 어긋난다.
  const shown = Math.floor(reduced);
  // 월급·일급은 계산 과정을 앞에 붙인다
  const how = converted ? `${v.how} ` : "";
  // "수습 중 시급을 90%(9,288원)로 줄이는 계약이에요." 월급·일급은 줄인 금액을 시간당으로 따로 말한다
  const reducing = converted
    ? `수습 중 ${label}을 ${percent}로 줄이는 계약이에요. 줄인 금액을 시간당으로 계산하면 ${formatWon(shown)}이에요.`
    : `수습 중 시급을 ${percent}(${formatWon(shown)})로 줄이는 계약이에요.`;

  if (reduced >= min) {
    // 금액에 연장근로수당 등이 섞여 있을 수 있으면 "문제 없어요"라고 하지 않는다
    if (b.over.length > 0) {
      return {
        ...base,
        status: "check",
        summary: `수습 중 ${perHourName} ${formatWon(shown)}은 계산으로는 최저시급 이상인데, 확인이 더 필요해요.`,
        detail: `${how}수습 기간에 ${label}을 ${percent}로 줄여도 ${startYear}년 최저시급 ${formatWon(min)} 이상으로 계산돼요. 다만 ${b.over.join(" ")}`,
        request: ASK.wageMakeup(label),
      };
    }
    return {
      ...base,
      status: "ok",
      summary: `수습 중 ${perHourName} ${formatWon(shown)}도 최저시급 이상이에요.`,
      detail: `${how}수습 기간에 ${label}을 ${percent}로 줄여도 ${startYear}년 최저시급 ${formatWon(min)} 이상이에요.`,
    };
  }

  const oneYear = isAtLeastOneYear(c.contract_period);
  const tooLong = p.months != null && p.months > PROBATION_MAX_MONTHS;
  const reasons: string[] = [];
  // 여기까지 왔으면 줄인 금액이 최저시급보다 낮다. 급여를 줄일 수 없는 계약이어도 줄인 금액이 최저시급 이상이면 위에서 끝난다.
  if (oneYear === false) reasons.push("계약기간이 1년 미만인데 수습 기간에 급여를 줄여요.");
  if (tooLong) reasons.push(`급여를 줄이는 기간이 ${p.months}개월로 3개월을 넘어요.`);
  if (reduced < floor) {
    reasons.push(
      `수습 중 ${perHourName} ${formatWon(shown)}이 최저시급의 90%(${formatWon(floor)})보다 낮아요.`,
    );
  }

  if (reasons.length > 0) {
    // 따로 주는 수당이 있거나 있는지 모르면 실제 금액은 더 높을 수 있어서 단정하지 않는다
    if (b.under.length > 0) {
      return {
        ...base,
        status: "check",
        summary: `수습 중 ${label}만 계산하면 기준보다 낮게 나와요.`,
        detail: `${how}${reducing} ${reasons.join(" ")} 다만 이 계산만으로는 판단하기 어려워요. ${b.under.join(" ")} 수습 기간에 급여를 줄이는 건 1년 이상 계약에서 처음 3개월까지, 최저시급의 90%까지만 가능해요.`,
        request: ASK.wageMakeup(label),
      };
    }
    // 급여를 줄일 수 없는 경우는 최저시급 전액과, 그 외에는 90% 기준과 비교한다.
    const amount =
      oneYear === false || tooLong
        ? { label: "수습 중 최저시급보다 시간당 적은 금액", value: min - shown }
        : { label: "수습 중 최저시급 90%보다 시간당 적은 금액", value: floor - shown };
    return {
      ...base,
      status: "problem",
      summary: reasons[0],
      detail: `${how}${reducing} ${reasons.join(" ")} 수습 기간에 급여를 줄이는 건 1년 이상 계약에서 처음 3개월까지, 최저시급의 90%까지만 가능해요. ${WAGE_CLAIM_NOTE}`,
      amount,
    };
  }

  const notes: string[] = [];
  if (oneYear === null) notes.push("계약기간을 확인할 수 없어 1년 이상인지 판단하지 못했어요.");
  if (p.months == null) notes.push("급여를 줄이는 기간이 적혀 있지 않아요. 3개월 이내인지 확인해 보세요.");
  return {
    ...base,
    status: "check",
    summary: `수습 중 ${label}을 ${percent}로 줄여요. 업무에 따라서는 줄일 수 없어요.`,
    detail: [
      converted ? `${how}${reducing}` : `수습 기간에 시급을 ${percent}(${formatWon(shown)})로 줄이는 계약이에요.`,
      ...notes,
      SIMPLE_LABOR_NOTE,
    ].join(" "),
  };
}
