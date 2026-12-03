import type { PayslipExtraction } from "../../lib/payslip-schema";
import { basePayOf, sum } from "./helpers";
import { PAYSLIP_BASIS } from "./standards";
import type { PayslipCheckInput, PayslipRuleResult } from "./types";

const base = { id: "P7", title: "명세서 필수 기재사항", basis: PAYSLIP_BASIS.P7 } as const;

// 임금명세서에 적어야 하는 항목 (근로기준법 시행령 제27조의2).
// 근로자를 알아볼 수 있는 정보(성명, 생년월일 등)도 필수이지만, 사용자가 개인정보를 가리고 올리므로 점검하지 않는다.
const REQUIRED_ITEMS: { name: string; present: (p: PayslipExtraction) => boolean }[] = [
  { name: "임금 지급일", present: (p) => p.pay_date != null },
  { name: "임금 총액", present: (p) => p.gross_total != null || p.net_pay != null },
  { name: "항목별 금액(기본급, 수당 등)", present: (p) => p.earnings.length > 0 },
  {
    name: "계산방법(시급과 근무시간)",
    present: (p) => p.hourly_wage != null && basePayOf(p).hours != null,
  },
  {
    name: "공제 내역(무엇을 얼마나 뗐는지)",
    // 공제한 금액이 있을 때만 항목별 내역이 필요하다
    present: (p) => {
      const deducted = p.deduction_total ?? (p.gross_total != null && p.net_pay != null ? p.gross_total - p.net_pay : 0);
      return deducted <= 0 || sum(p.deductions.map((d) => d.amount)) > 0;
    },
  },
];

export function checkPayslipItems({ payslip }: PayslipCheckInput): PayslipRuleResult {
  const missing = REQUIRED_ITEMS.filter((item) => !item.present(payslip)).map((item) => item.name);
  if (missing.length === 0) {
    return {
      ...base,
      status: "ok",
      summary: "명세서에 꼭 들어가야 하는 항목이 모두 있어요.",
      detail: "지급일, 임금 총액, 항목별 금액, 계산방법, 공제 내역(뗀 돈)이 모두 보여요.",
      missing,
    };
  }
  return {
    ...base,
    status: "check",
    summary: `명세서에 ${missing.join(", ")} 항목이 안 보여요.`,
    detail: "임금명세서에는 이 항목들을 적어서 줘야 해요. 사진에서 잘린 부분에 있는지 확인하고, 없다면 사장님께 적어 달라고 요청할 수 있어요.",
    missing,
  };
}
