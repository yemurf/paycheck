import { formatWon } from "../helpers";
import { minWageFor, PROBATION_MIN_PERCENT } from "../standards";
import { formatHours, basePayOf, wageOf } from "./helpers";
import { PAYSLIP_BASIS } from "./standards";
import type { PayslipCheckInput, PayslipRuleResult } from "./types";

const base = { id: "P1", title: "시급", basis: PAYSLIP_BASIS.P1 } as const;

// 명세서의 시급이 (1) 일한 해의 최저시급 (2) 계약서 시급 이상인지 본다.
export function checkPayslipWage({ contract, payslip }: PayslipCheckInput): PayslipRuleResult {
  const found = wageOf(payslip);
  if (!found) {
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
        summary: `명세서 시급 ${shown}이 ${year}년 최저시급 ${formatWon(min)}보다 낮아요. 수습 감액인지 확인이 필요해요.`,
        detail: withPremise(
          `계약서에 수습이 있어서 감액된 시급일 수 있어요. 다만 수습 감액은 1년 이상 계약일 때 처음 3개월 동안만, 최저시급의 ${PROBATION_MIN_PERCENT}%까지 가능해요. 계약서 점검 결과의 수습 항목과 같이 확인해 보세요.`,
        ),
      };
    }
    const shortfall = monthShortfall(min);
    return {
      ...base,
      status: "problem",
      premise,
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
        summary: `명세서 시급 ${shown}이 계약서 시급 ${formatWon(contractWage)}보다 낮아요. 수습 감액인지 확인이 필요해요.`,
        detail: withPremise("계약서에 수습 감액이 적혀 있어서 그 시급이 적용된 것으로 보여요. 수습 기간이 끝났는데도 계속 낮은 시급이라면 사장님께 확인해 보세요."),
      };
    }
    const shortfall = monthShortfall(contractWage);
    return {
      ...base,
      status: "problem",
      premise,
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
