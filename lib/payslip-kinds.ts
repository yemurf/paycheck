// 급여명세서 지급·공제 항목의 종류.
// 스키마(lib/payslip-schema.ts)와 따로 둔다: 화면은 이 목록만 필요한데, 스키마 파일에서 가져오면 zod(gzip 32KB)까지 브라우저로 간다.
// 그래서 이 파일은 zod나 스키마 파일을 가져오지 않는다.

// 지급 항목 종류. 이름은 명세서마다 달라서(급여, 기본급, 시급분 등) 종류로 묶어 받는다.
export const EARNING_KINDS = ["base", "weekly_holiday", "overtime", "night", "holiday", "bonus", "allowance", "other"] as const;
// 공제 항목 종류. business_income_tax는 3.3%(사업소득세 3% + 지방소득세 0.3%)로 떼는 세금이다.
export const DEDUCTION_KINDS = [
  "business_income_tax",
  "income_tax",
  "local_income_tax",
  "national_pension",
  "health_insurance",
  "long_term_care",
  "employment_insurance",
  "other",
] as const;

export type EarningKind = (typeof EARNING_KINDS)[number];
export type DeductionKind = (typeof DEDUCTION_KINDS)[number];
