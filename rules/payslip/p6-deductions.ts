import { PAYSLIP_ASK } from "./requests";
import { formatWon } from "../helpers";
import type { DeductionKind } from "../../lib/payslip-schema";
import { sum } from "./helpers";
import { BUSINESS_INCOME_TAX_RATE, INSURANCE_MIN_MONTH_HOURS, PAYSLIP_BASIS, WON_TOLERANCE } from "./standards";
import type { PayslipCheckInput, PayslipRuleResult } from "./types";

// 사용자에게는 "공제" 대신 "뗀 돈"이라고 쓴다 (DESIGN.md 6장)
const base = { id: "P6", title: "뗀 돈 (세금·보험료)", basis: PAYSLIP_BASIS.P6 } as const;

const INSURANCE: DeductionKind[] = ["national_pension", "health_insurance", "long_term_care", "employment_insurance"];
const FREELANCE_WORDS = ["3.3", "사업소득", "프리랜서"];

// 세금을 3.3%(프리랜서 방식)로 떼는지, 4대보험을 떼는지, 법에 없는 공제가 있는지 본다.
// 3.3%가 위법인지는 일하는 방식과 근무시간에 따라 달라 명세서만으로 단정할 수 없다. 그래서 "확인 필요"로만 알린다.
export function checkDeductions({ payslip }: PayslipCheckInput): PayslipRuleResult {
  const { deductions } = payslip;
  const total = payslip.deduction_total ?? sum(deductions.map((d) => d.amount));
  const gross = payslip.gross_total ?? (payslip.earnings.length > 0 ? sum(payslip.earnings.map((e) => e.amount)) : null);

  const insured = deductions.some((d) => INSURANCE.includes(d.kind));
  const others = deductions.filter((d) => d.kind === "other" && d.amount > 0);
  // 3.3%: 항목이나 문구에 적혀 있거나, 보험 없이 공제 합계가 지급 합계의 3.3%와 같을 때
  const taxLike = sum(deductions.filter((d) => d.kind !== "other").map((d) => d.amount));
  const freelance =
    deductions.some((d) => d.kind === "business_income_tax") ||
    [...payslip.tax_notes, ...deductions.map((d) => d.name)].some((t) => FREELANCE_WORDS.some((w) => t.includes(w))) ||
    (!insured && gross != null && taxLike > 0 && Math.abs(taxLike - gross * BUSINESS_INCOME_TAX_RATE) <= WON_TOLERANCE);

  const otherNote =
    others.length > 0
      ? ` 세금·보험료가 아닌데 뗀 돈(${others.map((d) => `${d.name || "기타"} ${formatWon(d.amount)}`).join(", ")})도 있어요. 월급에서는 법이나 단체협약으로 정한 것만 뗄 수 있으니, 무엇을 왜 뗐는지 확인해 보세요.`
      : "";

  if (freelance) {
    const monthHours = payslip.work_hours;
    const hoursNote =
      monthHours == null
        ? ""
        : monthHours >= INSURANCE_MIN_MONTH_HOURS
          ? ` 이 달은 ${monthHours}시간 일해서 월 ${INSURANCE_MIN_MONTH_HOURS}시간 이상이에요.`
          : ` 이 달은 ${monthHours}시간이라 월 ${INSURANCE_MIN_MONTH_HOURS}시간 미만이에요. 이 경우 고용보험·국민연금·건강보험 대상에서 빠질 수 있어요.`;
    return {
      ...base,
      status: "check",
      request: PAYSLIP_ASK.taxMethod(),
      summary: "세금을 3.3%로 떼고 있어요. 프리랜서에게 쓰는 방식이에요.",
      detail: `3.3%는 프리랜서(사업소득)에게 떼는 세금이에요. 근로계약서를 쓰고 정해진 시간에 일한다면 근로자라서, 근무시간에 따라 4대보험 가입 대상일 수 있어요.${hoursNote} 고용보험에 들어 있지 않으면 그만둘 때 실업급여를 받기 어려워요. 3.3%로 뗀 세금은 다음 해 5월 종합소득세 신고로 돌려받을 수 있어요.${otherNote}`,
      amount: { label: "이 달에 뗀 세금", value: taxLike > 0 ? taxLike : total },
    };
  }
  if (others.length > 0) {
    return {
      ...base,
      status: "check",
      request: PAYSLIP_ASK.otherDeduction(),
      summary: "세금·보험료가 아닌데 뗀 돈이 있어요.",
      detail: otherNote.trim(),
      amount: { label: "세금·보험료가 아닌데 뗀 돈", value: sum(others.map((d) => d.amount)) },
    };
  }
  if (insured) {
    return {
      ...base,
      status: "ok",
      summary: "4대보험료와 세금을 떼고 있어요.",
      detail: `뗀 돈은 모두 ${formatWon(total)}이에요. 보험료와 세금을 정확한 비율로 뗐는지까지는 확인하지 않았어요.`,
    };
  }
  if (total === 0 && deductions.length === 0) {
    return {
      ...base,
      status: "check",
      request: PAYSLIP_ASK.taxMethod(),
      summary: "세금이나 보험료로 뗀 돈이 없어요.",
      detail: "세금이나 4대보험료를 떼지 않고 줬어요. 근무시간이 짧으면 보험 대상이 아닐 수 있지만, 소득 신고가 어떻게 됐는지는 사장님께 확인해 두는 것이 좋아요.",
    };
  }
  return {
    ...base,
    status: "check",
    request: PAYSLIP_ASK.taxMethod(),
    summary: "세금만 떼고 4대보험은 보이지 않아요.",
    detail: `뗀 돈은 모두 ${formatWon(total)}이에요. 근무시간이 월 ${INSURANCE_MIN_MONTH_HOURS}시간 이상이면 4대보험 가입 대상일 수 있으니 확인해 보세요.`,
  };
}
