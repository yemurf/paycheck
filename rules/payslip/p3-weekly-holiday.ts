import { formatDuration, formatWon } from "../helpers";
import { weeklyHolidayPay } from "../r3-weekly-holiday";
import { WEEKLY_HOLIDAY_MIN_MINUTES } from "../standards";
import { basePayOf, contractWageOf, contractWeeklyMinutes, earningsOf, formatHours, sum, wageOf } from "./helpers";
import { PAYSLIP_BASIS, WON_TOLERANCE } from "./standards";
import type { PayslipCheckInput, PayslipRuleResult } from "./types";

const base = { id: "P3", title: "주휴수당", basis: PAYSLIP_BASIS.P3 } as const;

// 한 달에는 온전한 주가 적어도 4번 들어 있다. 주차를 모를 때는 4주치를 기준으로 본다.
const FULL_WEEKS_IN_MONTH = 4;
const ATTENDANCE_PREMISE = "정해진 근무일에 빠지지 않고 일했다고 보고 계산했어요.";

// 달의 첫 주·마지막 주가 다른 달과 걸쳐 있는지 (월요일~일요일을 한 주로 본다). 일한 달을 모르면 걸친 것으로 본다.
function monthEdges(year: number | null, month: number | null) {
  if (year == null || month == null) return { startsMidWeek: true, endsMidWeek: true };
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const last = new Date(Date.UTC(year, month, 0)).getUTCDay();
  return { startsMidWeek: first !== 1, endsMidWeek: last !== 0 };
}

// 명세서에 시급이 없을 때. 계약서 시급과 주 근무시간으로 1주 주휴수당이 얼마쯤인지 알려 준다.
// 실제 시급도, 몇 주를 일했는지도 모르니 덜 받았다고 단정하지 않고 "확인 필요"까지만 말한다.
function withoutPayslipWage({ contract, weeklyHours, payslip }: PayslipCheckInput, contractWage: number): PayslipRuleResult {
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

  const premise = "명세서에 시급이 없어 계약서 시급으로 계산했어요.";
  const perWeek = weeklyHolidayPay(weeklyMinutes, contractWage);
  const paid = sum(earningsOf(payslip, "weekly_holiday").map((e) => e.amount));
  const formula = `${premise} 계약서 기준 주 ${hoursText}, 시급 ${formatWon(contractWage)}이면 1주 주휴수당은 ${formatWon(perWeek)}이에요.`;
  if (paid > 0) {
    return {
      ...base,
      status: "check",
      premise,
      summary: "명세서에 시급이 없어 주휴수당이 맞는지 확인이 필요해요.",
      detail: `${formula} 명세서에는 주휴수당이 ${formatWon(paid)} 들어 있어요. 15시간 이상 일한 주의 수만큼 들어 있는지 확인해 보세요.`,
      amount: { label: "1주 주휴수당 (계약서 시급 기준)", value: perWeek },
    };
  }
  if (contract.wage.weekly_holiday_pay === "included") {
    return {
      ...base,
      status: "check",
      premise,
      summary: "주휴수당 항목이 없어요. 계약서에는 시급에 포함돼 있다고 적혀 있어요.",
      detail: `${formula} 시급에 주휴수당을 포함하는 계약이라 따로 적지 않았을 수 있어요. 포함한 시급이 충분한지는 계약서 점검 결과의 주휴수당 항목에서 확인해 보세요.`,
    };
  }
  return {
    ...base,
    status: "check",
    premise,
    summary: "명세서에 주휴수당 항목이 없어요. 15시간 이상 일한 주가 있었는지 확인이 필요해요.",
    detail: `${formula} 15시간 이상 일한 주가 있었다면 그 주는 주휴수당을 받아야 해요. 기본급에 같이 들어 있는지도 확인해 보세요.`,
    amount: { label: "1주 주휴수당 (계약서 시급 기준)", value: perWeek },
  };
}

export function checkPayslipHolidayPay({ contract, weeklyHours, payslip }: PayslipCheckInput): PayslipRuleResult {
  const found = wageOf(payslip);
  if (!found) {
    const fromContract = contractWageOf(contract);
    if (fromContract != null) return withoutPayslipWage({ contract, weeklyHours, payslip }, fromContract);
    return {
      ...base,
      status: "check",
      summary: "시급을 몰라 주휴수당을 계산하지 못했어요.",
      detail: "주휴수당은 시급과 주 근무시간으로 계산해요. 확인 화면에서 시급을 입력하면 다시 확인할 수 있어요.",
    };
  }
  const wage = found.wage;
  // 시간도 금액도 없는 줄은 양식의 빈칸이라 뺀다 (예: 4주만 일한 달의 "5주차 주휴수당 0")
  const items = earningsOf(payslip, "weekly_holiday").filter((e) => e.hours != null || e.amount > 0);
  const weeklyMinutes = contractWeeklyMinutes(contract, weeklyHours);
  const weekly = items.filter((e) => e.hours != null);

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
        summary: `주휴수당이 계산보다 ${formatWon(underpaid)} 적어요.`,
        detail: `1주 주휴수당은 (그 주 근무시간 ÷ 40) × 8 × 시급으로 계산해요. 명세서에 적힌 주별 근무시간으로 계산한 금액보다 적게 들어 있어요.${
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
        summary: "15시간 이상 일한 주인데 주휴수당이 0원인 주가 있어요.",
        detail: `그 주에 정해진 근무일을 빠지지 않았다면 주휴수당을 받아야 해요. 결근한 날이 있었는지 확인해 보세요.${boundaryNote}`,
        amount: { label: "받을 수도 있는 주휴수당", value: unpaid },
      };
    }
    if (boundary.length > 0) {
      return {
        ...base,
        status: "check",
        summary: "주휴수당이 0원인 주가 있어요. 달이 바뀌는 주인지 확인이 필요해요.",
        detail: `15시간 이상 일한 주는 주휴수당이 계산대로 들어 있어요.${boundaryNote}`,
        amount: { label: "받을 수도 있는 주휴수당", value: weeklyHolidayPay(weeklyMinutes as number, wage) * boundary.length },
      };
    }
    return {
      ...base,
      status: "ok",
      summary: "주별 주휴수당이 계산과 맞아요.",
      detail: "1주 주휴수당은 (그 주 근무시간 ÷ 40) × 8 × 시급으로 계산해요. 명세서에 적힌 주별 근무시간으로 계산한 금액 이상이 들어 있어요.",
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
  const formula = `계약서 기준 주 ${hoursText}이면 1주 주휴수당은 ${formatWon(perWeek)}, 4주면 ${formatWon(expected)}이에요.`;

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
      summary: "주휴수당 항목이 없어요. 계약서에는 시급에 포함돼 있다고 적혀 있어요.",
      detail: `${formula} 시급에 주휴수당을 포함하는 계약이라 따로 적지 않았을 수 있어요. 포함한 시급이 충분한지는 계약서 점검 결과의 주휴수당 항목에서 확인해 보세요.`,
    };
  }
  const basePay = basePayOf(payslip);
  const plain = basePay.amount != null && basePay.hours != null ? Math.round(wage * basePay.hours) : null;
  if (plain != null && (basePay.amount as number) >= plain + expected - WON_TOLERANCE) {
    return {
      ...base,
      status: "check",
      summary: "주휴수당 항목이 따로 없어요. 기본급에 같이 들어 있는지 확인이 필요해요.",
      detail: `${formula} 기본급이 시급 × 근무시간보다 그만큼 이상 많아서 주휴수당이 같이 들어 있을 수 있어요. 명세서에 항목을 나눠 적어 달라고 요청할 수 있어요.`,
    };
  }
  if (!workedFullMonth) {
    return {
      ...base,
      status: "check",
      summary: "명세서에 주휴수당이 없어요. 15시간 이상 일한 주가 있었는지 확인이 필요해요.",
      detail: `${formula} 이 달은 ${formatHours(payslip.work_hours as number)}만 일해서 4주를 다 채우지 않았어요. 15시간 이상 일한 주가 있었다면 그 주는 주휴수당을 받아야 해요.`,
      amount: { label: "1주 주휴수당", value: perWeek },
    };
  }
  return {
    ...base,
    status: "problem",
    premise: ATTENDANCE_PREMISE,
    summary: `주 ${hoursText} 일하는데 명세서에 주휴수당이 없어요.`,
    detail: `${ATTENDANCE_PREMISE} ${formula} 일주일에 15시간 이상 일하면 주휴수당을 받아야 해요.`,
    amount: { label: "4주 기준 못 받은 주휴수당", value: expected },
    shortfall: expected,
  };
}
