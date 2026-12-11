// 일급 계약의 P1: 명세서의 일급이 (1) 계약서 일급 이상인지 (2) 시간당으로 바꿨을 때 일한 해의 최저시급 이상인지 본다.
// 일급은 시급처럼 단가라서 결근과 상관없이 견줄 수 있다. 명세서에 일급이 없으면 기본급 ÷ 근무일수로 구한다.
// 시간당 금액은 계약서의 하루 근로시간으로 나눠 구한다 (rules/payslip/wage-basis.ts의 dailyHoursOf).
import { PAYSLIP_FIX, PAYSLIP_ASK } from "./requests";
import { formatWon } from "../helpers";
import { minWageFor, PROBATION_MIN_PERCENT } from "../standards";
import { amountOf, basePayOf, dailyWageOf, formatDays, formatHours, mergeParts, wageOf, type Part } from "./helpers";
import { PAYSLIP_BASIS_CONVERTED, WON_TOLERANCE } from "./standards";
import type { PayslipCheckInput, PayslipRuleResult } from "./types";
import { dailyHoursOf, type DailyHours } from "./wage-basis";

const base = { id: "P1", title: "일급", basis: PAYSLIP_BASIS_CONVERTED.P1 } as const;

const WAGE_CLAIM_NOTE = "최저시급보다 적게 받았다면 임금체불로 고용노동부에 신고할 수 있어요.";
const PROBATION_LIMIT = `다만 수습 기간에 급여를 줄이는 건 1년 이상 계약일 때 처음 3개월 동안만, 최저시급의 ${PROBATION_MIN_PERCENT}%까지 가능해요. 계약서 점검 결과의 수습 항목과 같이 확인해 보세요.`;

const agreedOf = (input: PayslipCheckInput) => {
  const amount = input.contract.wage.amount;
  return amount != null && amount > 0 ? amount : null;
};

// 명세서에 일급도, 일급을 구할 기본급·근무일수도, 시급도 없을 때. 금액만 적어 주는 명세서가 흔하다.
// 계약서 일급을 알려 주고, 기본급이 있으면 그 일급으로 며칠치인지 어림해 준다. 실제 일급은 모르니 "확인 필요"다.
function withoutRate(input: PayslipCheckInput, year: number, hours: DailyHours | null): PayslipRuleResult {
  const agreed = agreedOf(input);
  if (agreed == null) {
    return {
      ...base,
      status: "check",
      summary: "명세서에서 일급을 찾지 못했어요.",
      detail: "일급이나 기본급·근무일수가 적혀 있지 않아 일급을 확인하지 못했어요. 확인 화면에서 일급과 근무일수를 직접 입력하면 다시 확인할 수 있어요.",
    };
  }
  const basePay = basePayOf(input.payslip).amount;
  const min = minWageFor(year);
  const perHour = hours ? agreed / hours.hours : null;
  const parts = [
    basePay != null && basePay > 0
      ? `기본급 ${formatWon(basePay)}을 계약서 일급으로 나누면 약 ${formatDays(basePay / agreed)} 치예요. 실제로 일한 날이 이보다 많다면 덜 받았을 수 있어요.`
      : "명세서에 일급이나 근무일수가 적혀 있지 않아, 실제로 하루에 얼마로 계산했는지는 확인하지 못했어요.",
    perHour != null && hours && perHour < min
      ? `계약서 일급을 ${hours.which}으로 나누면 시간당 ${formatWon(Math.floor(perHour))}으로, ${year}년 최저시급 ${formatWon(min)}보다 낮아요. ${year}년에 일한 시간은 최저시급 이상으로 받아야 하니 같이 확인해 보세요.`
      : null,
    "확인 화면에서 일급과 근무일수를 직접 입력하면 다시 확인할 수 있어요.",
  ];
  return {
    ...base,
    status: "check",
    summary: `명세서에 일급이 적혀 있지 않아요. 계약서 일급은 ${formatWon(agreed)}이에요.`,
    detail: parts.filter(Boolean).join(" "),
  };
}

// 일급 계약인데 명세서가 시급 × 시간으로 계산돼 있을 때. 최저시급은 명세서의 시급으로 바로 견주고,
// 계약서 일급과는 시간당으로 바꾼 금액끼리 견준다. 실제로 일한 시간이 계약서와 달랐을 수 있어서 계약서 쪽은 "확인 필요"까지만 말한다.
function byHourlyWage(
  input: PayslipCheckInput,
  year: number,
  hours: DailyHours | null,
  found: { wage: number; derived: boolean },
): PayslipRuleResult {
  const { contract, payslip } = input;
  const { wage, derived } = found;
  const min = minWageFor(year);
  const premise = derived
    ? "명세서에 일급과 시급이 적혀 있지 않아 기본급을 근무시간으로 나눠 계산했어요."
    : "명세서에 일급 대신 시급이 적혀 있어서 시급으로 비교했어요.";
  const shown = formatWon(Math.floor(wage));
  const worked = basePayOf(payslip).hours;
  const agreed = agreedOf(input);
  const agreedPerHour = agreed != null && hours ? agreed / hours.hours : null;

  if (wage < min) {
    if (contract.probation.exists === true && wage >= (min * PROBATION_MIN_PERCENT) / 100) {
      return {
        ...base,
        status: "check",
        premise,
        request: PAYSLIP_ASK.probationCut("시급"),
        summary: `명세서 시급 ${shown}이 ${year}년 최저시급 ${formatWon(min)}보다 낮아요. 수습 기간이라 줄인 급여인지 확인이 필요해요.`,
        detail: `${premise} 계약서에 수습이 있어서 줄인 급여일 수 있어요. ${PROBATION_LIMIT}`,
      };
    }
    const shortfall = worked == null ? undefined : Math.ceil((min - wage) * worked);
    return {
      ...base,
      status: "problem",
      premise,
      request: PAYSLIP_FIX.belowMinWage("시급", false, shortfall),
      summary: `명세서 시급 ${shown}이 ${year}년 최저시급 ${formatWon(min)}보다 낮아요.`,
      detail: `${premise} ${year}년에 일한 시간은 시간당 ${formatWon(min)} 이상으로 받아야 해요.${
        worked != null && shortfall != null ? ` ${formatHours(worked)} 기준으로 ${formatWon(shortfall)}을 덜 받았어요.` : ""
      } ${WAGE_CLAIM_NOTE}`,
      amount:
        shortfall != null
          ? { label: "최저시급 기준 덜 받은 금액", value: shortfall }
          : { label: "시간당 덜 받은 금액", value: Math.ceil(min - wage) },
      shortfall,
    };
  }
  if (agreedPerHour == null || agreed == null || hours == null) {
    return {
      ...base,
      status: "check",
      premise,
      summary: `명세서 시급 ${shown}은 ${year}년 최저시급 이상이에요. 계약서 일급과는 비교하지 못했어요.`,
      detail: `${premise} ${year}년 최저시급은 ${formatWon(min)}이에요. 계약서의 일급이나 하루 근무 시간을 몰라 계약서 일급대로 받았는지는 확인하지 못했어요. 내 계약서에서 계약 내용을 고치면 다시 확인할 수 있어요.`,
    };
  }
  const agreedShown = formatWon(Math.floor(agreedPerHour));
  const conversion = `계약서 일급 ${formatWon(agreed)}을 ${hours.which}으로 나누면 시간당 ${agreedShown}이에요.`;
  if (Math.floor(wage) < Math.floor(agreedPerHour)) {
    return {
      ...base,
      status: "check",
      premise,
      request: PAYSLIP_ASK.hourlyNotDaily(),
      summary: `명세서 시급 ${shown}이 계약서 일급을 시간당으로 계산한 ${agreedShown}보다 낮아요.`,
      detail: `${premise} ${conversion} 명세서의 시급은 그보다 낮아요. 일한 시간이 계약서와 달랐는지, 일급 대신 시급으로 계산한 이유가 무엇인지 사장님께 확인해 보세요.`,
      amount: { label: "시간당 차이", value: Math.floor(agreedPerHour) - Math.floor(wage) },
    };
  }
  return {
    ...base,
    status: "ok",
    premise,
    summary: `명세서 시급 ${shown}은 계약서 일급을 시간당으로 계산한 금액과 ${year}년 최저시급 이상이에요.`,
    detail: `${premise} ${conversion} ${year}년 최저시급은 ${formatWon(min)}이에요.`,
  };
}

// (1) 계약서 일급만큼 받았는지
function contractPart(input: PayslipCheckInput, daily: number): Part {
  const { contract, payslip } = input;
  const agreed = agreedOf(input);
  if (agreed == null) {
    return {
      status: "check",
      summary: "계약서의 일급을 몰라 계약한 금액대로 받았는지 확인하지 못했어요.",
      detail: "계약서에서 일급을 찾지 못해 계약서 금액과는 비교하지 못했어요. 내 계약서에서 계약 내용을 고치면 다시 확인할 수 있어요.",
    };
  }
  const shown = formatWon(Math.floor(daily));
  if (daily >= agreed - WON_TOLERANCE) {
    return {
      status: "ok",
      summary: `명세서 일급 ${shown}은 계약서 일급 ${formatWon(agreed)} 이상이에요.`,
      detail: `계약서 일급은 ${formatWon(agreed)}이에요.`,
    };
  }
  const rate = contract.probation.wage_rate;
  if (contract.probation.exists === true && rate != null && rate < 1 && daily >= agreed * rate - WON_TOLERANCE) {
    return {
      status: "check",
      request: PAYSLIP_ASK.probationCut("일급"),
      summary: `명세서 일급 ${shown}이 계약서 일급 ${formatWon(agreed)}보다 낮아요. 수습 기간이라 줄인 일급인지 확인이 필요해요.`,
      detail: "계약서에 수습 기간에 급여를 줄인다고 적혀 있어서 그 일급이 적용된 것으로 보여요. 수습 기간이 끝났는데도 계속 낮은 일급이라면 사장님께 확인해 보세요.",
    };
  }
  const days = payslip.work_days;
  const shortfall = days == null ? undefined : Math.ceil((agreed - daily) * days);
  return {
    status: "problem",
    request: PAYSLIP_FIX.belowContract("일급", shortfall),
    summary: `명세서 일급 ${shown}이 계약서 일급 ${formatWon(agreed)}보다 낮아요.`,
    detail: `계약서에 적은 일급대로 받아야 해요.${
      days != null && shortfall != null ? ` ${formatDays(days)} 기준으로 ${formatWon(shortfall)}을 덜 받았어요.` : ""
    } 계약 뒤에 일급을 바꾸기로 따로 정한 적이 있는지도 확인해 보세요.`,
    amount:
      shortfall != null
        ? { label: "계약서 일급 기준 덜 받은 금액", value: shortfall }
        : { label: "하루에 덜 받은 금액", value: Math.ceil(agreed - daily) },
    shortfall,
  };
}

// (2) 시간당으로 바꿨을 때 일한 해의 최저시급 이상인지
function minWagePart(input: PayslipCheckInput, daily: number, year: number, hours: DailyHours | null): Part {
  const { contract, payslip } = input;
  if (!hours) {
    return {
      status: "check",
      summary: "하루 근무 시간을 몰라 최저시급 이상인지 확인하지 못했어요.",
      detail: "일급은 하루 근무 시간(휴게시간 제외)으로 나눠서 최저시급과 비교해요. 내 계약서에서 계약 내용을 고쳐 하루 근무 시간을 넣으면 다시 확인할 수 있어요.",
    };
  }
  const min = minWageFor(year);
  const perHour = daily / hours.hours;
  const shownDaily = formatWon(Math.floor(daily));
  const shown = formatWon(Math.floor(perHour));
  const how = `일급 ${shownDaily}을 계약서의 ${hours.which}으로 나누면 시간당 ${shown}이에요.`;

  if (perHour < min) {
    const need = Math.ceil(min * hours.hours - 1e-6);
    const standard = `${how} ${year}년 최저시급은 ${formatWon(min)}이라서, 이 근무 시간이면 일급이 ${formatWon(need)} 이상이어야 해요.`;
    // 따로 받은 수당이 있으면 그 수당까지 더해서 봐야 할 수 있다
    const extras = amountOf(payslip, ["allowance", "bonus", "other"]);
    if (extras > 0) {
      return {
        status: "check",
        request: PAYSLIP_ASK.wageMakeup("일급"),
        summary: `일급만 시간당으로 계산하면 ${shown}으로 ${year}년 최저시급 ${formatWon(min)}보다 낮게 나와요.`,
        detail: `${standard} 다만 명세서에 따로 받은 수당(${formatWon(extras)})이 있어요. 일할 때마다 정해져 나오는 수당이라면 그 금액까지 더해서 봐야 해요. 사장님께 임금이 어떻게 구성되는지 확인해 보세요.`,
      };
    }
    if (contract.probation.exists === true && perHour >= (min * PROBATION_MIN_PERCENT) / 100) {
      return {
        status: "check",
        request: PAYSLIP_ASK.probationCut("일급"),
        summary: `명세서 일급 ${shownDaily}은 시간당 ${shown}으로 ${year}년 최저시급보다 낮아요. 수습 기간이라 줄인 일급인지 확인이 필요해요.`,
        detail: `${standard} 계약서에 수습이 있어서 줄인 일급일 수 있어요. ${PROBATION_LIMIT}`,
      };
    }
    const days = payslip.work_days;
    // 근무일마다 근로시간이 다르면 가장 긴 날을 기준으로 본 것이라, 모든 날에 같은 금액이 모자란 것은 아니다
    const shortfall = days != null && hours.uniform ? Math.ceil((need - daily) * days) : undefined;
    return {
      status: "problem",
      request: PAYSLIP_FIX.belowMinWage("일급", true, shortfall),
      summary: `명세서 일급 ${shownDaily}은 시간당 ${shown}으로, ${year}년 최저시급 ${formatWon(min)}보다 낮아요.`,
      detail: `${standard}${
        days != null && shortfall != null
          ? ` ${formatDays(days)} 기준으로 ${formatWon(shortfall)}을 덜 받았어요.`
          : hours.uniform
            ? ""
            : " 근무일마다 근로시간이 달라서 한 달에 덜 받은 금액은 계산하지 않았어요."
      } ${WAGE_CLAIM_NOTE}`,
      amount:
        shortfall != null
          ? { label: "최저시급 기준 덜 받은 금액", value: shortfall }
          : { label: "하루에 부족한 금액", value: Math.ceil(need - daily) },
      shortfall,
    };
  }

  // 계산으로는 최저시급 이상. 금액에 연장근로수당이 섞여 있을 수 있거나 더 길게 일하는 날이 있을 수 있으면 "문제 없어요"라고 하지 않는다.
  const doubts = [
    contract.wage.overtime_included === true && amountOf(payslip, ["overtime", "night", "holiday"]) === 0
      ? "계약서에 일급에 연장·야간·휴일근로수당이 포함돼 있다고 적혀 있는데, 명세서에는 그 수당이 나뉘어 있지 않아요. 이 수당은 최저임금 계산에 넣지 않아서, 빼고 계산하면 최저시급보다 낮을 수 있어요."
      : hours.overLegal
        ? "하루 8시간을 넘겨 일하는 계약이에요. 넘는 시간의 수당이 일급에 섞여 있다면 그만큼 빼고 계산해야 해요."
        : null,
    hours.unknownDays ? "계약서에 근무 시간을 모르는 날이 있어요. 그날 더 오래 일한다면 시간당 금액이 더 낮아져요." : null,
  ].filter(Boolean);
  if (doubts.length > 0) {
    return {
      status: "check",
      request: PAYSLIP_ASK.wageMakeup("일급"),
      summary: `일급을 시간당으로 계산하면 ${year}년 최저시급 이상인데, 확인이 더 필요해요.`,
      detail: `${how} ${year}년 최저시급 ${formatWon(min)} 이상이에요. 다만 ${doubts.join(" ")}`,
    };
  }
  return {
    status: "ok",
    summary: `명세서 일급 ${shownDaily}은 시간당 ${shown}으로, ${year}년 최저시급 ${formatWon(min)} 이상이에요.`,
    detail: `${how} ${year}년 최저시급 ${formatWon(min)} 이상이에요.`,
  };
}

export function checkDailyPay(input: PayslipCheckInput): PayslipRuleResult {
  const { payslip } = input;
  const year = payslip.work_month.year;
  if (year == null) {
    return {
      ...base,
      status: "check",
      summary: "몇 년에 일한 급여인지 몰라 최저시급과 비교하지 못했어요.",
      detail: "최저시급은 해마다 달라요. 확인 화면에서 일한 연도와 달을 입력하면 다시 확인할 수 있어요.",
    };
  }
  const hours = dailyHoursOf(input.contract);
  const found = dailyWageOf(payslip);
  if (!found) {
    const hourly = wageOf(payslip);
    return hourly ? byHourlyWage(input, year, hours, hourly) : withoutRate(input, year, hours);
  }

  const premise = found.derived ? "명세서에 일급이 적혀 있지 않아 기본급을 근무일수로 나눠 계산했어요." : undefined;
  const parts = [contractPart(input, found.wage), minWagePart(input, found.wage, year, hours)].map((part) => ({ ...part, premise }));
  return mergeParts(base, parts, `명세서 일급 ${formatWon(Math.floor(found.wage))}은 계약서 일급과 ${year}년 최저시급 이상이에요.`);
}
