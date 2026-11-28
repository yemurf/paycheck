import { formatWon } from "../helpers";
import { sum } from "./helpers";
import { PAYSLIP_BASIS, WON_TOLERANCE } from "./standards";
import type { PayslipCheckInput, PayslipRuleResult } from "./types";

const base = { id: "P5", title: "합계", basis: PAYSLIP_BASIS.P5 } as const;

const differs = (a: number, b: number) => Math.abs(a - b) > WON_TOLERANCE;

// 항목을 더한 값이 합계와 맞는지, 지급 합계에서 공제를 뺀 값이 실지급액과 맞는지 본다.
// 사진에서 못 읽은 항목이 있을 수 있어서, 안 맞아도 "확인 필요"까지만 말한다.
export function checkTotals({ payslip }: PayslipCheckInput): PayslipRuleResult {
  const earned = payslip.earnings.length > 0 ? sum(payslip.earnings.map((e) => e.amount)) : null;
  const deducted = sum(payslip.deductions.map((d) => d.amount)); // 공제 항목이 없으면 0
  const gross = payslip.gross_total ?? earned;
  const deductionTotal = payslip.deduction_total ?? deducted;
  const net = payslip.net_pay;

  if (gross == null || net == null) {
    return {
      ...base,
      status: "check",
      summary: `명세서에서 ${gross == null ? "지급 합계" : "실지급액"}를 찾지 못했어요.`,
      detail: "지급 합계와 실지급액이 있어야 계산이 맞는지 볼 수 있어요. 확인 화면에서 입력하면 다시 확인할 수 있어요.",
    };
  }

  const notes: string[] = [];
  if (earned != null && payslip.gross_total != null && differs(earned, payslip.gross_total)) {
    notes.push(`지급 항목을 더하면 ${formatWon(earned)}인데 지급 합계는 ${formatWon(payslip.gross_total)}으로 적혀 있어요.`);
  }
  if (payslip.deduction_total != null && differs(deducted, payslip.deduction_total)) {
    notes.push(`공제 항목을 더하면 ${formatWon(deducted)}인데 공제 합계는 ${formatWon(payslip.deduction_total)}으로 적혀 있어요.`);
  }
  const expectedNet = gross - deductionTotal;
  if (differs(expectedNet, net)) {
    notes.push(`지급 합계에서 공제를 빼면 ${formatWon(expectedNet)}인데 실지급액은 ${formatWon(net)}으로 적혀 있어요.`);
  }

  if (notes.length > 0) {
    return {
      ...base,
      status: "check",
      summary: "명세서의 합계가 항목을 더한 값과 달라요.",
      detail: `${notes.join(" ")} 사진에서 빠진 항목이 있는지, 명세서 계산이 맞는지 확인해 보세요.`,
      ...(differs(expectedNet, net) && { amount: { label: "실지급액과 계산의 차이", value: Math.abs(expectedNet - net) } }),
    };
  }
  return {
    ...base,
    status: "ok",
    summary: "지급 합계, 공제, 실지급액 계산이 맞아요.",
    detail: `지급 합계 ${formatWon(gross)}에서 공제 ${formatWon(deductionTotal)}을 빼면 실지급액 ${formatWon(net)}이에요.`,
  };
}
