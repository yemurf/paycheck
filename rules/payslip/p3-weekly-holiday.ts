import { PAYSLIP_FIX, PAYSLIP_ASK } from "./requests";
import { ASK } from "../correction-requests";
import { formatDuration, formatWon, parseDate } from "../helpers";
import { weeklyHolidayPay } from "../r3-weekly-holiday";
import { WEEKLY_HOLIDAY_MIN_MINUTES } from "../standards";
import {
  basePayOf,
  contractWageOf,
  contractWeeklyMinutes,
  dailyWageOf,
  earningsOf,
  formatHours,
  payKindOf,
  sum,
  wageOf,
} from "./helpers";
import { PAYSLIP_BASIS, PAYSLIP_BASIS_CONVERTED, WON_TOLERANCE } from "./standards";
import type { ContractForPayslip, PayslipCheckInput, PayslipRuleResult } from "./types";
import { dailyHoursOf } from "./wage-basis";

const rule = { id: "P3", title: "주휴수당" } as const;

// 한 달에는 온전한 주가 적어도 4번 들어 있다. 주차를 모를 때는 4주치를 기준으로 본다.
const FULL_WEEKS_IN_MONTH = 4;
const ATTENDANCE_PREMISE = "정해진 근무일에 빠지지 않고 일했다고 보고 계산했어요.";

// 주휴수당을 계산할 시간당 금액. 시급 계약은 시급 그대로, 일급 계약은 일급을 하루 근로시간으로 나눈 금액이다.
type Rates = {
  payslip: number | null; // 명세서 기준 시간당 금액
  contract: number | null; // 계약서 기준 시간당 금액. 명세서에서 구하지 못했을 때 쓴다
  unit: string; // 계약서와 명세서에 적히는 금액의 이름: 시급, 일급
  name: string; // 계산식에서 부르는 이름: 시급, 시간당 금액
  how: string; // 명세서 기준 시간당 금액을 어떻게 구했는지. 시급 계약은 빈 문자열. 있으면 문장 끝에 빈칸을 둔다
  contractHow: string; // 계약서 기준 시간당 금액을 어떻게 구했는지
  basis: string;
};

// 달의 첫 주·마지막 주가 다른 달과 걸쳐 있는지 (월요일~일요일을 한 주로 본다). 일한 달을 모르면 걸친 것으로 본다.
function monthEdges(year: number | null, month: number | null) {
  if (year == null || month == null) return { startsMidWeek: true, endsMidWeek: true };
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const last = new Date(Date.UTC(year, month, 0)).getUTCDay();
  return { startsMidWeek: first !== 1, endsMidWeek: last !== 0 };
}

// 명세서에서 시간당 금액을 구하지 못했을 때. 계약서 금액과 주 근무시간으로 1주 주휴수당이 얼마쯤인지 알려 준다.
// 실제 금액도, 몇 주를 일했는지도 모르니 덜 받았다고 단정하지 않고 "확인 필요"까지만 말한다.
function withoutPayslipWage(
  { contract, weeklyHours, payslip }: PayslipCheckInput,
  contractWage: number,
  rates: Rates,
): PayslipRuleResult {
  const base = { ...rule, basis: rates.basis };
  const { unit, name } = rates;
  const weeklyMinutes = contractWeeklyMinutes(contract, weeklyHours);
  if (weeklyMinutes == null) {
    return {
      ...base,
      status: "check",
      summary: "주 근무시간을 몰라 주휴수당 대상인지 판단하기 어려워요.",
      detail: "4주 동안 평균해서 일주일에 15시간 이상 일하면 주휴수당을 받아요. 계약서에 근무 시간이 정해져 있지 않아 명세서만으로는 확인하지 못했어요.",
    };
  }
  const hoursText = formatDuration(weeklyMinutes);
  if (weeklyMinutes < WEEKLY_HOLIDAY_MIN_MINUTES) {
    return {
      ...base,
      status: "ok",
      summary: `계약서 기준 주 ${hoursText}이라 주휴수당 대상이 아니에요.`,
      detail: "주휴수당은 일주일에 15시간 이상 일할 때 받아요. 실제로 15시간 이상 일한 주가 있었다면 그 주는 대상이 될 수 있어요.",
    };
  }

  const premise = `명세서에 ${unit}이 없어 계약서 ${unit}으로 계산했어요.`;
  const perWeek = weeklyHolidayPay(weeklyMinutes, contractWage);
  const paid = sum(earningsOf(payslip, "weekly_holiday").map((e) => e.amount));
  const formula = `${premise} ${rates.contractHow}계약서 기준 주 ${hoursText}, ${name} ${formatWon(Math.floor(contractWage))}이면 1주 주휴수당은 ${formatWon(perWeek)}이에요.`;
  if (paid > 0) {
    return {
      ...base,
      status: "check",
      premise,
      summary: `명세서에 ${unit}이 없어 주휴수당이 맞는지 확인이 필요해요.`,
      detail: `${formula} 명세서에는 주휴수당이 ${formatWon(paid)} 들어 있어요. 15시간 이상 일한 주의 수만큼 들어 있는지 확인해 보세요.`,
      amount: { label: `1주 주휴수당 (계약서 ${unit} 기준)`, value: perWeek },
    };
  }
  if (contract.wage.weekly_holiday_pay === "included") {
    return {
      ...base,
      status: "check",
      premise,
      request: PAYSLIP_ASK.holidayPayNotListed(),
      summary: `주휴수당 항목이 없어요. 계약서에는 ${unit}에 포함돼 있다고 적혀 있어요.`,
      detail: `${formula} ${unit}에 주휴수당을 포함하는 계약이라 따로 적지 않았을 수 있어요. 포함한 ${unit}이 충분한지는 계약서 점검 결과의 주휴수당 항목에서 확인해 보세요.`,
    };
  }
  return {
    ...base,
    status: "check",
    premise,
    request: PAYSLIP_ASK.holidayPayWeeks(),
    summary: "명세서에 주휴수당 항목이 없어요. 15시간 이상 일한 주가 있었는지 확인이 필요해요.",
    detail: `${formula} 15시간 이상 일한 주가 있었다면 그 주는 주휴수당을 받아야 해요. 기본급에 같이 들어 있는지도 확인해 보세요.`,
    amount: { label: `1주 주휴수당 (계약서 ${unit} 기준)`, value: perWeek },
  };
}

// 시간당 금액으로 주휴수당을 계산해 명세서와 견준다. 시급 계약과, 근무일마다 근로시간이 같은 일급 계약이 쓴다.
function byHourlyRate(input: PayslipCheckInput, rates: Rates): PayslipRuleResult {
  const { contract, weeklyHours, payslip } = input;
  const base = { ...rule, basis: rates.basis };
  const { unit, name, how } = rates;
  if (rates.payslip == null) {
    if (rates.contract != null) return withoutPayslipWage(input, rates.contract, rates);
    return {
      ...base,
      status: "check",
      summary: `${unit}을 몰라 주휴수당을 계산하지 못했어요.`,
      detail: `주휴수당은 ${name}과 주 근무시간으로 계산해요. 확인 화면에서 ${unit}을 입력하면 다시 확인할 수 있어요.`,
    };
  }
  const wage = rates.payslip;
  // 시간도 금액도 없는 줄은 양식의 빈칸이라 뺀다 (예: 4주만 일한 달의 "5주차 주휴수당 0")
  const items = earningsOf(payslip, "weekly_holiday").filter((e) => e.hours != null || e.amount > 0);
  const weeklyMinutes = contractWeeklyMinutes(contract, weeklyHours);
  const weekly = items.filter((e) => e.hours != null);
  const perWeekFormula = `${how}1주 주휴수당은 (그 주 근무시간 ÷ 40) × 8 × ${name}으로 계산해요.`;

  // (가) 명세서에 주마다 일한 시간과 주휴수당이 적혀 있으면 주별로 본다.
  if (weekly.length > 0 && weekly.length === items.length) {
    let underpaid = 0; // 주휴수당을 줬는데 계산보다 적은 금액
    let unpaid = 0; // 15시간 이상 일한 주인데 0원인 금액 (결근이 있었는지 몰라 확인 필요)
    const boundary: string[] = []; // 달의 첫 주·마지막 주인데 15시간 미만으로 적힌 주. 달이 바뀌는 주일 수 있다
    const edges = monthEdges(payslip.work_month.year, payslip.work_month.month);
    weekly.forEach((item, i) => {
      const minutes = Math.round((item.hours as number) * 60);
      if (minutes >= WEEKLY_HOLIDAY_MIN_MINUTES) {
        const expected = weeklyHolidayPay(minutes, wage);
        if (item.amount === 0) unpaid += expected;
        else if (item.amount < expected - WON_TOLERANCE) underpaid += expected - item.amount;
        return;
      }
      const atEdge = (i === 0 && edges.startsMidWeek) || (i === weekly.length - 1 && edges.endsMidWeek);
      const shorterThanContract = weeklyMinutes != null && weeklyMinutes >= WEEKLY_HOLIDAY_MIN_MINUTES && minutes < weeklyMinutes;
      if (item.amount === 0 && atEdge && shorterThanContract) boundary.push(`${item.name}(${formatHours(item.hours as number)})`);
    });
    const boundaryNote =
      boundary.length > 0
        ? ` ${boundary.join(", ")}은 15시간 미만으로 적혀 있어요. 달이 바뀌는 주라면 앞뒤 달에 일한 시간까지 합쳐서 15시간 이상인지 봐야 하니, 그 주의 주휴수당이 다른 달 명세서에 들어 있는지 확인해 보세요.`
        : "";
    if (underpaid > 0) {
      return {
        ...base,
        status: "problem",
        request: PAYSLIP_FIX.holidayPayShort(underpaid),
        summary: `주휴수당이 계산보다 ${formatWon(underpaid)} 적어요.`,
        detail: `${perWeekFormula} 명세서에 적힌 주별 근무시간으로 계산한 금액보다 적게 들어 있어요.${
          unpaid > 0 ? ` 15시간 이상 일했는데 주휴수당이 0원인 주도 있어요(${formatWon(unpaid)}).` : ""
        }${boundaryNote}`,
        amount: { label: "주휴수당에서 덜 받은 금액", value: underpaid },
        shortfall: underpaid,
      };
    }
    if (unpaid > 0) {
      return {
        ...base,
        status: "check",
        request: PAYSLIP_ASK.holidayPayZeroWeek(),
        summary: "15시간 이상 일한 주인데 주휴수당이 0원인 주가 있어요.",
        detail: `그 주에 정해진 근무일을 빠지지 않았다면 주휴수당을 받아야 해요. 결근한 날이 있었는지 확인해 보세요.${boundaryNote}`,
        amount: { label: "받을 수도 있는 주휴수당", value: unpaid },
      };
    }
    if (boundary.length > 0) {
      return {
        ...base,
        status: "check",
        request: PAYSLIP_ASK.holidayPayZeroWeek(),
        summary: "주휴수당이 0원인 주가 있어요. 달이 바뀌는 주인지 확인이 필요해요.",
        detail: `15시간 이상 일한 주는 주휴수당이 계산대로 들어 있어요.${boundaryNote}`,
        amount: { label: "받을 수도 있는 주휴수당", value: weeklyHolidayPay(weeklyMinutes as number, wage) * boundary.length },
      };
    }
    return {
      ...base,
      status: "ok",
      summary: "주별 주휴수당이 계산과 맞아요.",
      detail: `${perWeekFormula} 명세서에 적힌 주별 근무시간으로 계산한 금액 이상이 들어 있어요.`,
    };
  }

  // (나) 주별 시간이 없으면 계약서의 주 근무시간으로 4주치를 어림한다.
  if (weeklyMinutes == null) {
    return {
      ...base,
      status: "check",
      summary: "주 근무시간을 몰라 주휴수당 대상인지 판단하기 어려워요.",
      detail: "4주 동안 평균해서 일주일에 15시간 이상 일하면 주휴수당을 받아요. 계약서에 근무 시간이 정해져 있지 않아 명세서만으로는 확인하지 못했어요.",
    };
  }
  const hoursText = formatDuration(weeklyMinutes);
  if (weeklyMinutes < WEEKLY_HOLIDAY_MIN_MINUTES) {
    return {
      ...base,
      status: "ok",
      summary: `계약서 기준 주 ${hoursText}이라 주휴수당 대상이 아니에요.`,
      detail: "주휴수당은 일주일에 15시간 이상 일할 때 받아요. 실제로 15시간 이상 일한 주가 있었다면 그 주는 대상이 될 수 있어요.",
    };
  }

  const perWeek = weeklyHolidayPay(weeklyMinutes, wage);
  const expected = perWeek * FULL_WEEKS_IN_MONTH;
  // 이 달에 계약서 일정으로 4주를 다 채워 일했는지. 근무시간을 모르면 채운 것으로 본다.
  const workedFullMonth = payslip.work_hours == null || payslip.work_hours * 60 >= weeklyMinutes * FULL_WEEKS_IN_MONTH;
  const paid = sum(items.map((e) => e.amount));
  const formula = `${how}계약서 기준 주 ${hoursText}이면 1주 주휴수당은 ${formatWon(perWeek)}, 4주면 ${formatWon(expected)}이에요.`;

  if (paid >= expected - WON_TOLERANCE) {
    return {
      ...base,
      status: "ok",
      summary: "주휴수당이 4주 기준 이상으로 들어 있어요.",
      detail: `${formula} 명세서에는 ${formatWon(paid)}이 들어 있어요.`,
    };
  }
  if (paid > 0) {
    return {
      ...base,
      status: "check",
      request: PAYSLIP_ASK.holidayPayLess(),
      summary: `주휴수당이 4주 기준보다 ${formatWon(expected - paid)} 적어요.`,
      detail: `${formula} 명세서에는 ${formatWon(paid)}이 들어 있어요. 결근한 주가 있었거나 일한 시간이 적은 주가 있었는지 확인해 보세요.`,
      amount: { label: "4주 기준과의 차이", value: expected - paid },
    };
  }

  // 주휴수당 항목이 아예 없다
  if (contract.wage.weekly_holiday_pay === "included") {
    return {
      ...base,
      status: "check",
      request: PAYSLIP_ASK.holidayPayNotListed(),
      summary: `주휴수당 항목이 없어요. 계약서에는 ${unit}에 포함돼 있다고 적혀 있어요.`,
      detail: `${formula} ${unit}에 주휴수당을 포함하는 계약이라 따로 적지 않았을 수 있어요. 포함한 ${unit}이 충분한지는 계약서 점검 결과의 주휴수당 항목에서 확인해 보세요.`,
    };
  }
  const basePay = basePayOf(payslip);
  const plain = basePay.amount != null && basePay.hours != null ? Math.round(wage * basePay.hours) : null;
  if (plain != null && (basePay.amount as number) >= plain + expected - WON_TOLERANCE) {
    return {
      ...base,
      status: "check",
      request: PAYSLIP_ASK.holidayPayNotListed(),
      summary: "주휴수당 항목이 따로 없어요. 기본급에 같이 들어 있는지 확인이 필요해요.",
      detail: `${formula} 기본급이 ${name} × 근무시간보다 그만큼 이상 많아서 주휴수당이 같이 들어 있을 수 있어요. 명세서에 항목을 나눠 적어 달라고 요청할 수 있어요.`,
    };
  }
  if (!workedFullMonth) {
    return {
      ...base,
      status: "check",
      request: PAYSLIP_ASK.holidayPayWeeks(),
      summary: "명세서에 주휴수당이 없어요. 15시간 이상 일한 주가 있었는지 확인이 필요해요.",
      detail: `${formula} 이 달은 ${formatHours(payslip.work_hours as number)}만 일해서 4주를 다 채우지 않았어요. 15시간 이상 일한 주가 있었다면 그 주는 주휴수당을 받아야 해요.`,
      amount: { label: "1주 주휴수당", value: perWeek },
    };
  }
  return {
    ...base,
    status: "problem",
    premise: ATTENDANCE_PREMISE,
    request: PAYSLIP_FIX.holidayPayMissing(expected),
    summary: `주 ${hoursText} 일하는데 명세서에 주휴수당이 없어요.`,
    detail: `${ATTENDANCE_PREMISE} ${formula} 일주일에 15시간 이상 일하면 주휴수당을 받아야 해요.`,
    amount: { label: "4주 기준 못 받은 주휴수당", value: expected },
    shortfall: expected,
  };
}

// 월급 계약. 월급에는 주휴수당이 들어 있다: 주 40시간의 209시간, 주 20시간의 약 104시간이 주휴시간까지 포함한 시간이다 (1350 상담, 2026-12-08).
// 그래서 명세서에 주휴수당 항목이 없어도 문제로 보지 않고, 주휴시간까지 넣어 최저임금 이상인지는 월급 항목(P1)이 본다.
// 계약서가 주휴수당을 따로 준다거나 없다고 적었을 때만 확인을 권한다 (계약서 점검의 주휴수당 항목과 같다).
function monthlyHolidayPay({ contract, weeklyHours, payslip }: PayslipCheckInput): PayslipRuleResult {
  const base = { ...rule, basis: PAYSLIP_BASIS_CONVERTED.P3 };
  const weeklyMinutes = contractWeeklyMinutes(contract, weeklyHours);
  if (weeklyMinutes == null) {
    return {
      ...base,
      status: "check",
      summary: "주 근무시간을 몰라 주휴수당 대상인지 판단하기 어려워요.",
      detail: "4주 동안 평균해서 일주일에 15시간 이상 일하면 주휴수당을 받아요. 계약서에 근무 시간이 정해져 있지 않아 명세서만으로는 확인하지 못했어요.",
    };
  }
  const hoursText = formatDuration(weeklyMinutes);
  if (weeklyMinutes < WEEKLY_HOLIDAY_MIN_MINUTES) {
    return {
      ...base,
      status: "ok",
      summary: `계약서 기준 주 ${hoursText}이라 주휴수당 대상이 아니에요.`,
      detail: "주휴수당은 일주일에 15시간 이상 일할 때 받아요. 실제로 15시간 이상 일한 주가 있었다면 그 주는 대상이 될 수 있어요.",
    };
  }

  const paid = sum(earningsOf(payslip, "weekly_holiday").map((e) => e.amount));
  const included = "월급은 주휴수당까지 들어 있는 금액이라서(주 40시간이면 한 달 209시간에 주휴시간이 들어 있어요), 월급 항목에서 주휴시간까지 넣어 최저임금 이상인지 계산했어요.";
  const pay = contract.wage.weekly_holiday_pay;
  if (pay === "separate") {
    if (paid > 0) {
      return {
        ...base,
        status: "ok",
        summary: "주휴수당이 월급과 따로 들어 있어요.",
        detail: `계약서에 주휴수당을 월급과 따로 준다고 적혀 있고, 명세서에 주휴수당이 ${formatWon(paid)} 들어 있어요. 금액이 정확한지까지는 계산하지 않았어요.`,
      };
    }
    return {
      ...base,
      status: "check",
      request: PAYSLIP_ASK.holidayPaySeparate(),
      summary: "계약서에는 주휴수당을 따로 준다고 적혀 있는데, 명세서에 항목이 없어요.",
      detail: `주 ${hoursText} 일해서 주휴수당 대상이에요. 계약서에는 월급과 따로 준다고 적혀 있으니, 기본급에 같이 들어 있는지 사장님께 확인해 보세요.`,
    };
  }
  if (pay === "none") {
    return {
      ...base,
      status: "check",
      request: ASK.holidayPay(),
      summary: `주 ${hoursText} 일하는 월급 계약인데 계약서에 주휴수당이 없다고 적혀 있어요.`,
      detail: `일주일에 15시간 이상 일하면 주휴수당을 받아야 해요. ${included} 다만 이 계약서에는 주휴수당이 없다고 적혀 있으니, 월급에 주휴수당이 들어 있는 것이 맞는지 사장님께 확인해 보세요.`,
    };
  }
  return {
    ...base,
    status: "ok",
    summary: `주 ${hoursText} 일해서 주휴수당 대상이고, 월급에 들어 있다고 보고 계산했어요.`,
    detail: `일주일에 15시간 이상 일하면 주휴수당을 받아요. ${included}${
      paid > 0 ? ` 명세서에는 주휴수당이 ${formatWon(paid)} 따로 적혀 있어요.` : " 그래서 명세서에 주휴수당 항목이 따로 없어도 괜찮아요."
    } 월급 항목의 결과를 함께 봐 주세요.`,
  };
}

// 주휴수당은 근로관계가 일주일(7일) 이상 이어질 때 생긴다 (1350 상담, 2026-12-08). 계약서 점검(rules/r3-weekly-holiday.ts)과 같은 기준이다.
const WEEKLY_HOLIDAY_MIN_CONTRACT_DAYS = 7;

// 계약기간이 며칠인지 (시작일과 종료일 포함). 기간을 정하지 않았거나 날짜를 모르면 null.
function contractDays(period: ContractForPayslip["contract_period"]): number | null {
  if (period.indefinite) return null;
  const start = parseDate(period.start);
  const end = parseDate(period.end);
  if (!start || !end || end < start) return null;
  return Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

// 일급 계약. 일급을 하루 근로시간으로 나눈 시간당 금액으로 시급 계약처럼 계산한다.
// 금액을 계산하지 못하는 경우는 먼저 걸러 낸다: 일주일이 안 되는 계약, 일하는 날을 그때그때 정하는 계약, 근무일마다 근로시간이 다른 계약.
function dailyHolidayPay(input: PayslipCheckInput): PayslipRuleResult {
  const { contract, weeklyHours, payslip } = input;
  const base = { ...rule, basis: PAYSLIP_BASIS_CONVERTED.P3 };
  const weeklyMinutes = contractWeeklyMinutes(contract, weeklyHours);
  const paid = sum(earningsOf(payslip, "weekly_holiday").map((e) => e.amount));
  const paidNote = paid > 0 ? `명세서에는 주휴수당이 ${formatWon(paid)} 들어 있어요.` : "명세서에는 주휴수당 항목이 없어요.";

  if (weeklyMinutes != null && weeklyMinutes < WEEKLY_HOLIDAY_MIN_MINUTES) {
    return {
      ...base,
      status: "ok",
      summary: `계약서 기준 주 ${formatDuration(weeklyMinutes)}이라 주휴수당 대상이 아니에요.`,
      detail: "주휴수당은 일주일에 15시간 이상 일할 때 받아요. 실제로 15시간 이상 일한 주가 있었다면 그 주는 대상이 될 수 있어요.",
    };
  }

  const continued =
    "하루 단위로 계약하더라도 계약을 이어 가며 일주일 이상 계속 일하고, 일주일에 15시간 이상, 정한 날에 빠지지 않고 일했다면 주휴수당을 받아야 해요.";
  const periodDays = contractDays(contract.contract_period);
  const pay = contract.wage.weekly_holiday_pay;
  if (periodDays != null && periodDays < WEEKLY_HOLIDAY_MIN_CONTRACT_DAYS && (pay === "none" || pay == null)) {
    return {
      ...base,
      status: "check",
      summary: `계약기간이 ${periodDays}일이라, 일주일 이상 계속 일했을 때만 주휴수당이 생겨요.`,
      detail: `주휴수당은 근로관계가 일주일(7일) 이상 이어질 때 생겨요. 이 계약은 기간이 ${periodDays}일이라 이 계약만으로는 주휴수당 대상이 아니에요. 다만 ${continued} ${paidNote}`,
    };
  }
  if (weeklyMinutes == null) {
    return {
      ...base,
      status: "check",
      summary: "주 근무시간을 몰라 주휴수당 대상인지 판단하기 어려워요.",
      detail: `4주 동안 평균해서 일주일에 15시간 이상 일하면 주휴수당을 받아요. 계약서에 근무 요일과 시간이 정해져 있지 않아 명세서만으로는 확인하지 못했어요. ${continued} ${paidNote}`,
    };
  }

  const hours = dailyHoursOf(contract);
  if (hours && !hours.uniform) {
    return {
      ...base,
      status: "check",
      ...(paid > 0 ? {} : { request: PAYSLIP_ASK.holidayPayNotListed() }),
      summary:
        paid > 0
          ? "근무일마다 근로시간이 달라 주휴수당 금액이 맞는지는 계산하지 못했어요."
          : "명세서에 주휴수당 항목이 없어요. 주휴수당을 받았는지 확인이 필요해요.",
      detail: `계약서 기준 주 ${formatDuration(weeklyMinutes)} 일해서 주휴수당 대상이에요. 일급은 같은데 근무일마다 근로시간이 달라서 시간당 금액이 날마다 달라요. 그래서 주휴수당 금액은 계산하지 않았어요. ${paidNote}${
        paid > 0 ? "" : " 일주일에 15시간 이상, 정한 날에 빠지지 않고 일했다면 주휴수당을 받아야 해요."
      }`,
    };
  }

  // 명세서가 시급으로 계산돼 있으면 그 시급을, 아니면 명세서 일급을 하루 근로시간으로 나눈 금액을 쓴다
  const hourly = wageOf(payslip);
  const daily = dailyWageOf(payslip);
  const fromDaily = !hourly && daily && hours ? daily.wage / hours.hours : null;
  const agreed = contract.wage.amount != null && contract.wage.amount > 0 ? contract.wage.amount : null;
  const fromContract = agreed != null && hours ? agreed / hours.hours : null;
  const converted = (label: string, amount: number, perHour: number) =>
    `${label} ${formatWon(Math.floor(amount))}을 계약서의 ${(hours as NonNullable<typeof hours>).which}으로 나눈 시간당 ${formatWon(Math.floor(perHour))}으로 계산했어요. `;
  return byHourlyRate(input, {
    payslip: hourly?.wage ?? fromDaily,
    contract: fromContract,
    unit: "일급",
    name: "시간당 금액",
    how: fromDaily != null && daily ? converted("일급", daily.wage, fromDaily) : "",
    contractHow: fromContract != null && agreed != null ? converted("계약서 일급", agreed, fromContract) : "",
    basis: PAYSLIP_BASIS_CONVERTED.P3,
  });
}

export function checkPayslipHolidayPay(input: PayslipCheckInput): PayslipRuleResult {
  const kind = payKindOf(input.contract);
  if (kind === "monthly") return monthlyHolidayPay(input);
  if (kind === "daily") return dailyHolidayPay(input);
  return byHourlyRate(input, {
    payslip: wageOf(input.payslip)?.wage ?? null,
    contract: contractWageOf(input.contract),
    unit: "시급",
    name: "시급",
    how: "",
    contractHow: "",
    basis: PAYSLIP_BASIS.P3,
  });
}
