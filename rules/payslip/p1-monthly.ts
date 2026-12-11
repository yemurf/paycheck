// 월급 계약의 P1: 받은 월급이 (1) 계약서 월급 이상인지 (2) 일한 해의 최저임금 기준 이상인지 본다.
// 월급은 시급처럼 단가를 견줄 수 없어서, 명세서의 지급 항목을 더한 금액으로 본다.
// 어느 항목까지 더해야 하는지는 계약에 따라 달라서, 확실한 쪽으로만 "문제 없어요"나 "기준과 달라요"를 말한다:
//   계약서 월급과 견줄 때: 기본급(+주휴수당)에, 계약서가 수당을 따로 준다고 하지 않았으면 수당·상여까지 더한다.
//   최저임금과 견줄 때: 기본급과 주휴수당은 늘 넣고, 연장·야간·휴일수당은 늘 뺀다. 수당·상여는 매달 주는 것만 들어가서 따로 따진다.
// 한 달을 다 채우지 않은 달(첫 달, 마지막 달)과 결근한 달은 월급이 줄 수 있다. 그래서 온전한 달에만, 결근이 없었다는 전제를 밝히고 문제로 본다.
import { PAYSLIP_FIX, PAYSLIP_ASK } from "./requests";
import { formatWon } from "../helpers";
import { MONTHLY_CONVERSION_FROM_YEAR, minWageFor, PROBATION_MIN_PERCENT } from "../standards";
import { amountOf, earningsOf, mergeParts, monthInContract, type Part } from "./helpers";
import { ALLOWANCE_FULLY_COUNTED_FROM_YEAR, PAYSLIP_BASIS_CONVERTED, WON_TOLERANCE } from "./standards";
import type { PayslipCheckInput, PayslipRuleResult } from "./types";
import { monthlyHoursOf, monthlyNeed } from "./wage-basis";

const base = { id: "P1", title: "월급", basis: PAYSLIP_BASIS_CONVERTED.P1 } as const;

const ATTENDANCE_PREMISE = "결근이나 지각 없이 한 달을 다 일했다고 보고 계산했어요.";
const WAGE_CLAIM_NOTE = "최저임금보다 적게 받았다면 임금체불로 고용노동부에 신고할 수 있어요.";
const EDIT_CONTRACT = "내 계약서에서 계약 내용을 고치면 다시 확인할 수 있어요.";

type Pay = {
  base: number; // 기본급
  holiday: number; // 주휴수당
  allowance: number; // 식대·교통비 같은 수당
  extra: number; // 상여, 그 밖의 지급
  premium: number; // 연장·야간·휴일수당
};

// 더한 항목과 금액을 한 덩어리 말로: "기본급 2,000,000원", "기본급·수당 합계 2,200,000원". 금액이 0인 항목은 이름에서 뺀다.
function total(items: [name: string, amount: number][]): { value: number; text: string } {
  const used = items.filter(([, amount]) => amount > 0);
  const value = used.reduce((a, [, amount]) => a + amount, 0);
  const names = used.map(([name]) => name);
  return { value, text: names.length > 1 ? `${names.join("·")} 합계 ${formatWon(value)}` : `${names[0] ?? "기본급"} ${formatWon(value)}` };
}

type Span = ReturnType<typeof monthInContract>;

// (1) 계약서 월급만큼 받았는지
function contractPart({ contract }: PayslipCheckInput, pay: Pay, span: Span): Part {
  const agreed = contract.wage.amount;
  if (agreed == null || agreed <= 0) {
    return {
      status: "check",
      summary: "계약서의 월급을 몰라 계약한 금액대로 받았는지 확인하지 못했어요.",
      detail: `계약서에서 월급을 찾지 못해 계약서 금액과는 비교하지 못했어요. ${EDIT_CONTRACT}`,
    };
  }

  // 계약서 월급에 무엇이 들어 있는지에 맞춰 더한다
  const holidaySeparate = contract.wage.weekly_holiday_pay === "separate";
  const extrasSeparate = contract.wage.other_pay === true;
  const premiumIncluded = contract.wage.overtime_included === true;
  const received = total([
    ["기본급", pay.base],
    ...(holidaySeparate ? [] : ([["주휴수당", pay.holiday]] as [string, number][])),
    ...(extrasSeparate ? [] : ([["수당", pay.allowance], ["상여·기타", pay.extra]] as [string, number][])),
    ...(premiumIncluded ? ([["연장·야간·휴일수당", pay.premium]] as [string, number][]) : []),
  ]);

  if (received.value >= agreed - WON_TOLERANCE) {
    return {
      status: "ok",
      summary: `받은 ${received.text}은 계약서 월급 ${formatWon(agreed)} 이상이에요.`,
      detail: `계약서 월급은 ${formatWon(agreed)}이고, 명세서의 ${received.text}은 그 이상이에요.${
        pay.base < agreed - WON_TOLERANCE ? " 기본급만으로는 계약서 월급보다 적어서, 같이 받은 항목까지 더한 금액으로 봤어요." : ""
      }`,
    };
  }

  const short = agreed - received.value;
  const gap = { label: "계약서 월급과의 차이", value: short };
  const facts = `계약서 월급은 ${formatWon(agreed)}인데, 명세서의 ${received.text}은 그보다 ${formatWon(short)} 적어요.`;

  const rate = contract.probation.wage_rate;
  if (contract.probation.exists === true && rate != null && rate < 1 && received.value >= agreed * rate - WON_TOLERANCE) {
    return {
      status: "check",
      request: PAYSLIP_ASK.probationCut("월급"),
      summary: `받은 월급이 계약서 월급보다 ${formatWon(short)} 적어요. 수습 기간이라 줄인 월급인지 확인이 필요해요.`,
      detail: `${facts} 계약서에 수습 기간에 급여를 줄인다고 적혀 있어서 그 금액이 적용된 것으로 보여요. 수습 기간이 끝났는데도 계속 낮은 월급이라면 사장님께 확인해 보세요.`,
      amount: gap,
    };
  }
  if (!span.full) {
    return {
      status: "check",
      request: PAYSLIP_ASK.fullMonth(),
      summary: `받은 월급이 계약서 월급보다 ${formatWon(short)} 적어요. 한 달을 다 채운 달인지 확인이 필요해요.`,
      detail: `${facts} ${span.why}`,
      amount: gap,
    };
  }
  // 연장수당이 월급에 포함된 계약인지 모를 때: 포함된 계약이면 다 받은 것이고, 아니면 기본급을 덜 받은 것이다
  if (contract.wage.overtime_included == null && pay.premium > 0 && received.value + pay.premium >= agreed - WON_TOLERANCE) {
    return {
      status: "check",
      request: PAYSLIP_ASK.wageMakeup("월급"),
      summary: "연장·야간·휴일수당까지 더해야 계약서 월급이 돼요.",
      detail: `${facts} 연장·야간·휴일수당 ${formatWon(pay.premium)}을 더하면 계약서 월급 이상이에요. 이 수당이 월급에 포함된 계약인지 확인해 보세요. 포함된 계약이 아니라면 이 수당은 월급과 따로 받아야 해요.`,
      amount: gap,
    };
  }
  // 계약서에는 수당을 따로 준다고 적혀 있는데, 수당까지 더해야 계약서 월급이 될 때
  if (extrasSeparate && received.value + pay.allowance + pay.extra >= agreed - WON_TOLERANCE) {
    return {
      status: "check",
      request: PAYSLIP_ASK.wageMakeup("월급"),
      summary: "수당까지 더해야 계약서 월급이 돼요.",
      detail: `${facts} 수당·상여 ${formatWon(pay.allowance + pay.extra)}을 더하면 계약서 월급 이상이에요. 계약서에는 수당을 월급과 따로 준다고 적혀 있으니, 수당이 월급에 들어 있는 것이 맞는지 사장님께 확인해 보세요.`,
      amount: gap,
    };
  }
  return {
    status: "problem",
    premise: ATTENDANCE_PREMISE,
    request: PAYSLIP_FIX.belowContract("월급", short),
    summary: `받은 월급이 계약서 월급보다 ${formatWon(short)} 적어요.`,
    detail: `${facts} 계약한 월급은 전액 받아야 해요. 결근한 날이 있었는지, 계약 뒤에 월급을 바꾸기로 따로 정한 적이 있는지도 확인해 보세요.`,
    amount: { label: "계약서 월급 기준 덜 받은 금액", value: short },
    shortfall: short,
  };
}

// (2) 일한 해의 최저임금 기준 이상인지. tellWhy: 한 달을 다 채우지 않은 이유를 여기서 설명할지 (계약서 금액 쪽에서 이미 했으면 false)
function minWagePart({ contract, weeklyHours }: PayslipCheckInput, pay: Pay, span: Span, year: number, tellWhy: boolean): Part {
  if (year < MONTHLY_CONVERSION_FROM_YEAR) {
    return {
      status: "check",
      summary: `${MONTHLY_CONVERSION_FROM_YEAR - 1}년 이전에 일한 급여라 최저임금은 확인하지 못했어요.`,
      detail: `월급을 시간당 금액으로 바꾸는 기준이 ${MONTHLY_CONVERSION_FROM_YEAR}년 1월 1일에 바뀌었어요. 그 전에 일한 급여는 지금 기준으로 계산하면 맞지 않을 수 있어서 최저임금과는 비교하지 않았어요.`,
    };
  }
  const hours = monthlyHoursOf(contract, weeklyHours);
  if (!hours) {
    return {
      status: "check",
      summary: "주 근무시간을 몰라 최저임금 이상인지 확인하지 못했어요.",
      detail: `월급은 일주일 근무 시간으로 한 달 기준 시간을 구해서 최저시급과 비교해요. 내 계약서에서 계약 내용을 고쳐 근무 요일과 시간을 넣으면 다시 확인할 수 있어요.`,
    };
  }

  const min = minWageFor(year);
  const need = monthlyNeed(hours, min);
  const core = total([["기본급", pay.base], ["주휴수당", pay.holiday]]);
  const withAllowance = core.value + pay.allowance;
  const all = total([["기본급", pay.base], ["주휴수당", pay.holiday], ["수당", pay.allowance], ["상여·기타", pay.extra]]);
  const standard = `${hours.text} ${year}년 최저시급 ${formatWon(min)}으로 계산하면 한 달에 ${formatWon(need.shown)} 이상이어야 해요.`;
  // 올린 시간(209시간)으로 계산한 금액에는 못 미치지만 법의 계산식 그대로는 넘는 월급
  const exactNote = (value: number) =>
    value < need.shown
      ? ` 한 달 기준 시간의 소수점을 올리지 않고(약 ${hours.exact.toFixed(2)}시간) 계산하면 ${formatWon(need.exact)}이고, 소수점까지 계산해도 되는 것이라서 그 이상이면 기준에 맞는 것으로 봤어요.`
      : "";
  // 연장근로수당이 기본급에 섞여 있을 수 있는 계약인데 명세서에 나뉘어 있지 않으면, 계산이 넘어도 "문제 없어요"라고 하지 않는다.
  // 계약서에서 포함 여부를 모르는 경우(null)는 명세서에 항목이 따로 없으면 섞여 있지 않다고 본다.
  const mixed =
    pay.premium > 0
      ? ""
      : contract.wage.overtime_included === true
        ? "계약서에 월급에 연장·야간·휴일근로수당이 포함돼 있다고 적혀 있는데, 명세서에는 그 수당이 나뉘어 있지 않아요. 이 수당은 최저임금 계산에 넣지 않아서, 빼고 계산하면 기준보다 낮을 수 있어요."
        : hours.overLegal
          ? "하루 8시간이나 일주일 40시간을 넘겨 일하는 계약인데, 명세서에 연장근로수당이 나뉘어 있지 않아요. 넘는 시간의 수당이 기본급에 섞여 있다면 그만큼 빼고 계산해야 해요."
          : "";

  // 기본급과 주휴수당만으로 기준 이상
  if (core.value >= need.exact) {
    const detail = `${standard} 명세서의 ${core.text}은 그 이상이에요.${exactNote(core.value)}`;
    if (mixed) {
      return {
        status: "check",
        request: PAYSLIP_ASK.wageMakeup("월급"),
        summary: `받은 월급은 계산으로는 ${year}년 최저임금 기준 이상인데, 확인이 더 필요해요.`,
        detail: `${detail} 다만 ${mixed}`,
      };
    }
    return { status: "ok", summary: `받은 ${core.text}은 ${year}년 최저임금 기준 이상이에요.`, detail };
  }

  // 수당·상여까지 더해야 기준 이상
  if (all.value >= need.exact) {
    const facts = `${standard} 명세서의 ${core.text}은 이보다 적어요.`;
    // 식대·교통비 같은 수당은 2024년부터 전액을 최저임금 계산에 넣는다. 상여·기타는 매달 주는 돈인지 명세서 한 장으로는 알 수 없다.
    if (year >= ALLOWANCE_FULLY_COUNTED_FROM_YEAR && withAllowance >= need.exact && !mixed) {
      return {
        status: "ok",
        summary: `기본급에 수당을 더하면 ${year}년 최저임금 기준 이상이에요.`,
        detail: `${facts} 다만 식대나 교통비처럼 매달 받는 수당은 최저임금 계산에 넣어요. 수당 ${formatWon(pay.allowance)}을 더한 ${formatWon(withAllowance)}은 기준 이상이에요.${exactNote(withAllowance)} 이 수당이 매달 받는 돈이 아니라면 다시 확인해 보세요.`,
      };
    }
    const counting =
      year < ALLOWANCE_FULLY_COUNTED_FROM_YEAR
        ? `${year}년에는 식대 같은 수당과 상여금의 일부만 최저임금 계산에 넣었어요.`
        : "매달 정해져 나오는 수당과 상여금만 최저임금 계산에 넣어요. 명절 상여처럼 가끔 나오는 돈은 넣지 않아요.";
    return {
      status: "check",
      request: PAYSLIP_ASK.wageMakeup("월급"),
      summary: `기본급만으로는 ${year}년 최저임금 기준보다 낮아요. 수당까지 더해서 봐야 해요.`,
      detail: `${facts} 수당·상여까지 모두 더한 ${formatWon(all.value)}은 기준 이상이에요. ${counting} 사장님께 임금이 어떻게 구성되는지 확인해 보세요.${mixed ? ` ${mixed}` : ""}`,
    };
  }

  // 수당·상여를 모두 더해도 기준보다 적다
  const short = need.exact - all.value;
  const facts = `${standard} 한 달 기준 시간의 소수점을 올리지 않고 가장 적게 잡아도 ${formatWon(need.exact)} 이상이어야 하는데, 명세서의 ${all.text}은 이보다 ${formatWon(short)} 적어요.`;
  if (contract.probation.exists === true && all.value >= (need.exact * PROBATION_MIN_PERCENT) / 100) {
    return {
      status: "check",
      request: PAYSLIP_ASK.probationCut("월급"),
      summary: `받은 월급이 ${year}년 최저임금 기준보다 낮아요. 수습 기간이라 줄인 월급인지 확인이 필요해요.`,
      detail: `${facts} 계약서에 수습이 있어서 줄인 월급일 수 있어요. 다만 수습 기간에 급여를 줄이는 건 1년 이상 계약일 때 처음 3개월 동안만, 최저임금의 ${PROBATION_MIN_PERCENT}%까지 가능해요. 계약서 점검 결과의 수습 항목과 같이 확인해 보세요.`,
    };
  }
  if (!span.full) {
    return {
      status: "check",
      request: PAYSLIP_ASK.fullMonth(),
      summary: `받은 월급이 ${year}년 최저임금 기준보다 낮게 나와요. 한 달을 다 채운 달인지 확인이 필요해요.`,
      detail: `${facts} ${tellWhy ? `${span.why} ` : ""}한 달을 다 채우지 않았다면 일한 날만큼만 받아서 낮게 나올 수 있어요.`,
    };
  }
  return {
    status: "problem",
    premise: ATTENDANCE_PREMISE,
    request: PAYSLIP_FIX.belowMinWage("월급", true, short),
    summary: `받은 월급이 ${year}년 최저임금 기준보다 ${formatWon(short)} 적어요.`,
    detail: `${facts} ${WAGE_CLAIM_NOTE}`,
    amount: { label: "최저임금 기준 덜 받은 금액", value: short },
    shortfall: short,
  };
}

export function checkMonthlyPay(input: PayslipCheckInput): PayslipRuleResult {
  const { contract, payslip } = input;
  const { year, month } = payslip.work_month;
  if (year == null) {
    return {
      ...base,
      status: "check",
      summary: "몇 년에 일한 급여인지 몰라 최저임금과 비교하지 못했어요.",
      detail: "최저시급은 해마다 달라요. 확인 화면에서 일한 연도와 달을 입력하면 다시 확인할 수 있어요.",
    };
  }
  if (earningsOf(payslip, "base").length === 0) {
    const agreed = contract.wage.amount;
    return {
      ...base,
      status: "check",
      summary: `명세서에서 기본급을 찾지 못했어요.${agreed != null && agreed > 0 ? ` 계약서 월급은 ${formatWon(agreed)}이에요.` : ""}`,
      detail:
        "월급 계약은 명세서의 기본급을 계약서 월급과 비교해요. 확인 화면의 ‘받은 돈’에서 월급에 해당하는 항목의 종류를 ‘기본급’으로 고르면 다시 확인할 수 있어요.",
    };
  }

  const pay: Pay = {
    base: amountOf(payslip, ["base"]),
    holiday: amountOf(payslip, ["weekly_holiday"]),
    allowance: amountOf(payslip, ["allowance"]),
    extra: amountOf(payslip, ["bonus", "other"]),
    premium: amountOf(payslip, ["overtime", "night", "holiday"]),
  };
  const span = monthInContract(contract, year, month);
  const agreed = contractPart(input, pay, span);
  // 계약서 금액 쪽에서 "한 달을 다 채운 달인지"를 이미 설명했으면 최저임금 쪽에서는 되풀이하지 않는다
  const toldWhy = !span.full && agreed.status === "check" && agreed.detail.includes(span.why);
  const minWage = minWagePart(input, pay, span, year, !toldWhy);
  return mergeParts(base, [agreed, minWage], `받은 월급은 계약서 월급과 ${year}년 최저임금 기준 이상이에요.`);
}
