import { PAYSLIP_FIX, PAYSLIP_ASK } from "./requests";
import { formatWon } from "../helpers";
import { minWageFor, PROBATION_MIN_PERCENT } from "../standards";
import { formatHours, basePayOf, contractWageOf, estimatedHoursOf, wageOf } from "./helpers";
import { PAYSLIP_BASIS } from "./standards";
import type { PayslipCheckInput, PayslipRuleResult } from "./types";

const base = { id: "P1", title: "시급", basis: PAYSLIP_BASIS.P1 } as const;

// 명세서에 시급이 없고 기본급 ÷ 시간으로도 구할 수 없을 때. 금액만 적어 주는 명세서가 흔하다.
// 계약서 시급을 알려 주고, 기본급이 있으면 그 시급으로 몇 시간치인지 어림해 준다. 실제 시급은 모르니 "확인 필요"다.
function withoutPayslipWage({ contract, payslip }: PayslipCheckInput, contractWage: number): PayslipRuleResult {
  const estimate = estimatedHoursOf(payslip, contract);
  const year = payslip.work_month.year;
  const min = year != null ? minWageFor(year) : null;
  const parts = [
    estimate
      ? `기본급 ${formatWon(estimate.basePay)}을 계약서 시급으로 나누면 약 ${formatHours(estimate.hours)} 치예요. 실제로 일한 시간이 이보다 많다면 덜 받았을 수 있어요.`
      : "명세서에 기본급과 근무시간이 같이 적혀 있지 않아, 실제로 시급을 얼마로 계산했는지는 확인하지 못했어요.",
    min != null && contractWage < min
      ? `계약서 시급이 ${year}년 최저시급 ${formatWon(min)}보다 낮아요. ${year}년에 일한 시간은 최저시급 이상으로 받아야 하니 같이 확인해 보세요.`
      : null,
    "확인 화면에서 시급이나 근무시간을 직접 입력하면 다시 확인할 수 있어요.",
  ];
  return {
    ...base,
    status: "check",
    summary: `명세서에 시급이 적혀 있지 않아요. 계약서 시급은 ${formatWon(contractWage)}이에요.`,
    detail: parts.filter(Boolean).join(" "),
  };
}

// 명세서의 시급이 (1) 일한 해의 최저시급 (2) 계약서 시급 이상인지 본다.
export function checkPayslipWage({ contract, payslip }: PayslipCheckInput): PayslipRuleResult {
  const found = wageOf(payslip);
  if (!found) {
    const fromContract = contractWageOf(contract);
    if (fromContract != null) return withoutPayslipWage({ contract, payslip }, fromContract);
    return {
      ...base,
      status: "check",
      summary: "명세서에서 시급을 찾지 못했어요.",
      detail: "시급이나 기본급·근무시간이 적혀 있지 않아 시급을 확인하지 못했어요. 확인 화면에서 시급을 직접 입력하면 다시 확인할 수 있어요.",
    };
  }
  const { wage, derived } = found;
  const year = payslip.work_month.year;
  if (year == null) {
    return {
      ...base,
      status: "check",
      summary: "몇 년에 일한 급여인지 몰라 최저시급과 비교하지 못했어요.",
      detail: "최저시급은 해마다 달라요. 확인 화면에서 일한 연도와 달을 입력하면 다시 확인할 수 있어요.",
    };
  }

  const min = minWageFor(year);
  const contractWage = contract.wage.type === "hourly" ? contract.wage.amount : null;
  const premise = derived ? "명세서에 시급이 적혀 있지 않아 기본급을 근무시간으로 나눠 계산했어요." : undefined;
  const shown = formatWon(Math.floor(wage));
  const hours = basePayOf(payslip).hours;
  // 기준 시급보다 낮을 때 이 달에 덜 받은 금액. 시간을 모르면 계산하지 않는다.
  const monthShortfall = (reference: number) => (hours == null ? undefined : Math.ceil((reference - wage) * hours));
  const withPremise = (detail: string) => (premise ? `${premise} ${detail}` : detail);

  if (wage < min) {
    const probationFloor = (min * PROBATION_MIN_PERCENT) / 100;
    if (contract.probation.exists === true && wage >= probationFloor) {
      return {
        ...base,
        status: "check",
        premise,
        request: PAYSLIP_ASK.probationCut("시급"),
        summary: `명세서 시급 ${shown}이 ${year}년 최저시급 ${formatWon(min)}보다 낮아요. 수습 기간이라 줄인 시급인지 확인이 필요해요.`,
        detail: withPremise(
          `계약서에 수습이 있어서 줄인 시급일 수 있어요. 다만 수습 기간에 급여를 줄이는 건 1년 이상 계약일 때 처음 3개월 동안만, 최저시급의 ${PROBATION_MIN_PERCENT}%까지 가능해요. 계약서 점검 결과의 수습 항목과 같이 확인해 보세요.`,
        ),
      };
    }
    const shortfall = monthShortfall(min);
    return {
      ...base,
      status: "problem",
      premise,
      request: PAYSLIP_FIX.belowMinWage("시급", false, shortfall),
      summary: `명세서 시급 ${shown}이 ${year}년 최저시급 ${formatWon(min)}보다 낮아요.`,
      detail: withPremise(
        `${year}년에 일한 시간은 시간당 ${formatWon(min)} 이상으로 받아야 해요.${
          hours != null && shortfall != null ? ` ${formatHours(hours)} 기준으로 ${formatWon(shortfall)}을 덜 받았어요.` : ""
        }`,
      ),
      amount:
        shortfall != null
          ? { label: "최저시급 기준 덜 받은 금액", value: shortfall }
          : { label: "시간당 덜 받은 금액", value: Math.ceil(min - wage) },
      shortfall,
    };
  }

  if (contractWage != null && wage < contractWage) {
    const rate = contract.probation.wage_rate;
    if (contract.probation.exists === true && rate != null && wage >= contractWage * rate) {
      return {
        ...base,
        status: "check",
        premise,
        request: PAYSLIP_ASK.probationCut("시급"),
        summary: `명세서 시급 ${shown}이 계약서 시급 ${formatWon(contractWage)}보다 낮아요. 수습 기간이라 줄인 시급인지 확인이 필요해요.`,
        detail: withPremise("계약서에 수습 기간에 급여를 줄인다고 적혀 있어서 그 시급이 적용된 것으로 보여요. 수습 기간이 끝났는데도 계속 낮은 시급이라면 사장님께 확인해 보세요."),
      };
    }
    const shortfall = monthShortfall(contractWage);
    return {
      ...base,
      status: "problem",
      premise,
      request: PAYSLIP_FIX.belowContract("시급", shortfall),
      summary: `명세서 시급 ${shown}이 계약서 시급 ${formatWon(contractWage)}보다 낮아요.`,
      detail: withPremise(
        `계약서에 적은 시급대로 받아야 해요.${
          hours != null && shortfall != null ? ` ${formatHours(hours)} 기준으로 ${formatWon(shortfall)}을 덜 받았어요.` : ""
        } 계약 뒤에 시급을 바꾸기로 따로 정한 적이 있는지도 확인해 보세요.`,
      ),
      amount:
        shortfall != null
          ? { label: "계약서 시급 기준 덜 받은 금액", value: shortfall }
          : { label: "시간당 덜 받은 금액", value: Math.ceil(contractWage - wage) },
      shortfall,
    };
  }

  return {
    ...base,
    status: "ok",
    premise,
    summary:
      contractWage != null
        ? `명세서 시급 ${shown}은 계약서 시급과 ${year}년 최저시급 이상이에요.`
        : `명세서 시급 ${shown}은 ${year}년 최저시급 이상이에요.`,
    detail: withPremise(
      contractWage != null
        ? `계약서 시급은 ${formatWon(contractWage)}, ${year}년 최저시급은 ${formatWon(min)}이에요.`
        : `${year}년 최저시급은 ${formatWon(min)}이에요. 계약서가 시급 계약이 아니라 계약서 금액과는 비교하지 않았어요.`,
    ),
  };
}
