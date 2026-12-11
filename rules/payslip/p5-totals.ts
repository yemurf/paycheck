import { PAYSLIP_ASK } from "./requests";
import { formatWon } from "../helpers";
import { sum } from "./helpers";
import { PAYSLIP_BASIS, WON_TOLERANCE } from "./standards";
import type { PayslipCheckInput, PayslipRuleResult } from "./types";

const base = { id: "P5", title: "합계", basis: PAYSLIP_BASIS.P5 } as const;

const differs = (a: number, b: number) => Math.abs(a - b) > WON_TOLERANCE;

// 항목을 더한 값이 합계와 맞는지, 지급 합계에서 공제를 뺀 값이 실지급액과 맞는지 본다.
// 사용자에게는 쉬운 말로 쓴다: 지급 합계 = 세금 떼기 전 월급, 공제 = 뗀 돈, 실지급액 = 통장에 들어온 돈 (DESIGN.md 6장).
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
      summary: `명세서에서 ${gross == null ? "세금 떼기 전 월급(지급 합계)을" : "통장에 들어온 돈(실지급액)을"} 찾지 못했어요.`,
      detail: "세금 떼기 전 월급과 통장에 들어온 돈이 있어야 계산이 맞는지 볼 수 있어요. 확인 화면에서 입력하면 다시 확인할 수 있어요.",
    };
  }

  const notes: string[] = [];
  if (earned != null && payslip.gross_total != null && differs(earned, payslip.gross_total)) {
    notes.push(`받은 돈을 항목별로 더하면 ${formatWon(earned)}인데 세금 떼기 전 월급(지급 합계)은 ${formatWon(payslip.gross_total)}으로 적혀 있어요.`);
  }
  if (payslip.deduction_total != null && differs(deducted, payslip.deduction_total)) {
    notes.push(`뗀 돈을 항목별로 더하면 ${formatWon(deducted)}인데 뗀 돈 합계(공제 합계)는 ${formatWon(payslip.deduction_total)}으로 적혀 있어요.`);
  }
  const expectedNet = gross - deductionTotal;
  if (differs(expectedNet, net)) {
    notes.push(`세금 떼기 전 월급에서 뗀 돈을 빼면 ${formatWon(expectedNet)}인데 통장에 들어온 돈(실지급액)은 ${formatWon(net)}으로 적혀 있어요.`);
  }

  if (notes.length > 0) {
    return {
      ...base,
      status: "check",
      request: PAYSLIP_ASK.totalsMismatch(),
      summary: "명세서의 합계가 항목을 더한 값과 달라요.",
      detail: `${notes.join(" ")} 사진에서 빠진 항목이 있는지, 명세서 계산이 맞는지 확인해 보세요.`,
      ...(differs(expectedNet, net) && { amount: { label: "통장에 들어온 돈과 계산의 차이", value: Math.abs(expectedNet - net) } }),
    };
  }
  return {
    ...base,
    status: "ok",
    summary: "세금 떼기 전 월급에서 뗀 돈을 뺀 계산이 맞아요.",
    detail: `세금 떼기 전 월급 ${formatWon(gross)}에서 뗀 돈 ${formatWon(deductionTotal)}을 빼면 통장에 들어온 돈 ${formatWon(net)}이에요.`,
  };
}
