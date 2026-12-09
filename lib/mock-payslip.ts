import type { PayslipExtraction } from "./payslip-schema";

// MOCK_AI=1일 때 /api/payslip/extract가 돌려주는 가짜 명세서.
// 실제 명세서 한 장의 숫자를 옮긴 것: 시급 9,620원 × 76시간, 주차별 주휴수당, 3.3% 공제, 지급일 없음.
// 결과 화면에 '확인 필요'(달이 바뀌는 주의 주휴수당, 3.3%, 지급일)와 '문제 없음'이 같이 나온다.
const week = (n: number, amount: number, hours: number) => ({ name: `${n}주차 주휴수당`, kind: "weekly_holiday" as const, amount, hours });

export const MOCK_PAYSLIP: PayslipExtraction = {
  is_payslip: true,
  work_month: { year: 2023, month: 8 },
  pay_date: null,
  hourly_wage: 9620,
  daily_wage: null,
  work_hours: 76,
  work_days: null,
  earnings: [
    { name: "급여", kind: "base", amount: 731_120, hours: null },
    week(1, 0, 12),
    week(2, 30_784, 16),
    week(3, 30_784, 16),
    week(4, 30_784, 16),
    week(5, 30_784, 16),
  ],
  deductions: [{ name: "소득세", kind: "business_income_tax", amount: 28_190 }],
  gross_total: 854_256,
  deduction_total: 28_190,
  net_pay: 826_066,
  tax_notes: ["3.3%"],
  low_confidence_fields: [],
};
