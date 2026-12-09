import { z } from "zod";
import { parseDate } from "../rules/helpers";

// 급여명세서에서 읽는 값. 계약서와 같은 원칙이다:
// AI는 적힌 값을 옮겨 적기만 하고, 더하거나 곱하는 계산과 판정은 규칙 코드(rules/payslip)가 한다.
// 못 읽은 값은 null. 사용자가 확인 화면에서 고친 뒤에 대조한다.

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

export const PayslipExtractionSchema = z.object({
  is_payslip: z.boolean().describe("사진이 급여명세서(임금명세서)이면 true, 아니면 false"),
  work_month: z.object({
    year: z.number().int().nullable().describe("일한 달의 연도. 지급한 달이 아니라 근무한 달"),
    month: z.number().int().nullable().describe("일한 달 (1~12)"),
  }),
  pay_date: z.string().nullable().describe("임금 지급일. YYYY-MM-DD. 날짜가 다 적혀 있지 않으면 null"),
  hourly_wage: z.number().int().nullable().describe("명세서에 적힌 시급. 원 단위 정수"),
  daily_wage: z
    .number()
    .int()
    .nullable()
    .describe("명세서에 적힌 일급(일당, 하루치 금액). 원 단위 정수. 일급으로 계산한 명세서가 아니거나 적혀 있지 않으면 null"),
  work_hours: z.number().nullable().describe("이 달 총 근무시간(시간 단위). 76hr이면 76"),
  work_days: z.number().int().nullable().describe("이 달 근무일수(근로일수, 출근일수)"),
  earnings: z
    .array(
      z.object({
        name: z.string().describe("명세서에 적힌 항목 이름 그대로"),
        kind: z
          .enum(EARNING_KINDS)
          .describe(
            "base: 기본급(시급×시간, 일급×일수, 월급의 기본급. '정상근로', '급여'로 적힌 것도 포함), weekly_holiday: 주휴수당, overtime: 연장, night: 야간, holiday: 휴일, bonus: 상여, allowance: 교통비·식대 등 수당, other: 그 밖",
          ),
        amount: z.number().int().describe("원 단위 정수. 0원으로 적힌 항목도 옮긴다"),
        hours: z.number().nullable().describe("이 항목 옆에 적힌 시간 수. 주차별 주휴수당이면 그 주에 일한 시간. 없으면 null"),
      }),
    )
    .describe("지급 항목. 합계 줄은 넣지 않는다"),
  deductions: z
    .array(
      z.object({
        name: z.string().describe("명세서에 적힌 항목 이름 그대로"),
        kind: z
          .enum(DEDUCTION_KINDS)
          .describe(
            "business_income_tax: 3.3%나 사업소득으로 적힌 세금, income_tax: 그 밖의 소득세, local_income_tax: 지방소득세, national_pension: 국민연금, health_insurance: 건강보험, long_term_care: 장기요양보험, employment_insurance: 고용보험, other: 그 밖(유니폼비, 식비 등)",
          ),
        amount: z.number().int().describe("원 단위 정수"),
      }),
    )
    .describe("공제 항목. 금액이 비어 있거나 '-'인 항목은 넣지 않는다. 합계 줄은 넣지 않는다"),
  gross_total: z.number().int().nullable().describe("지급 합계(급여계, 지급총액)"),
  deduction_total: z.number().int().nullable().describe("공제 합계(공제계)"),
  net_pay: z.number().int().nullable().describe("실지급액(차인지급액)"),
  tax_notes: z.array(z.string()).describe("'3.3%', '사업소득', '프리랜서' 등 세금 처리 방식을 알 수 있는 문구 원문"),
  low_confidence_fields: z.array(z.string()).describe("흐리거나 손글씨라 확실하지 않은 필드 경로"),
});

export type PayslipExtraction = z.infer<typeof PayslipExtractionSchema>;

// 대조 API가 받는 명세서 내용. 모양은 위와 같고, 있을 수 없는 값을 걸러낸다 (CheckableContractSchema와 같은 이유).
const MAX_AMOUNT = 1_000_000_000;
const MAX_MONTH_HOURS = 31 * 24;

// 일급(daily_wage)은 2026-12-09에 더한 값이다. 그 전에 열어 둔 화면이 보낸 요청이나 탭에 맡겨 둔 값에는 없어서, 없으면 null로 채워서 읽는다.
export function withPayslipDefaults(value: unknown): unknown {
  if (value == null || typeof value !== "object" || Array.isArray(value) || "daily_wage" in value) return value;
  return { ...value, daily_wage: null };
}

const CheckedPayslipSchema = PayslipExtractionSchema.superRefine((p, ctx) => {
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  const badAmount = (v: number | null) => v != null && (v < 0 || v > MAX_AMOUNT);
  const badHours = (v: number | null) => v != null && (v < 0 || v > MAX_MONTH_HOURS);

  const { year, month } = p.work_month;
  if (year != null && (year < 2000 || year > 2100)) issue(["work_month", "year"], "일한 연도를 다시 확인해 주세요.");
  if (month != null && (month < 1 || month > 12)) issue(["work_month", "month"], "일한 달은 1~12월로 입력해 주세요.");
  if (p.pay_date != null && !parseDate(p.pay_date)) issue(["pay_date"], "지급일이 달력에 없는 날짜예요. 다시 확인해 주세요.");

  if (badAmount(p.hourly_wage)) issue(["hourly_wage"], "시급을 다시 확인해 주세요.");
  if (badAmount(p.daily_wage)) issue(["daily_wage"], "일급을 다시 확인해 주세요.");
  if (badHours(p.work_hours)) issue(["work_hours"], "근무시간을 다시 확인해 주세요.");
  if (p.work_days != null && (p.work_days < 0 || p.work_days > 31)) issue(["work_days"], "근무일수를 다시 확인해 주세요.");

  p.earnings.forEach((e, i) => {
    if (badAmount(e.amount)) issue(["earnings", i, "amount"], `${e.name || "지급 항목"} 금액을 다시 확인해 주세요.`);
    if (badHours(e.hours)) issue(["earnings", i, "hours"], `${e.name || "지급 항목"} 시간을 다시 확인해 주세요.`);
  });
  p.deductions.forEach((d, i) => {
    if (badAmount(d.amount)) issue(["deductions", i, "amount"], `${d.name || "공제 항목"} 금액을 다시 확인해 주세요.`);
  });
  if (badAmount(p.gross_total)) issue(["gross_total"], "지급 합계를 다시 확인해 주세요.");
  if (badAmount(p.deduction_total)) issue(["deduction_total"], "공제 합계를 다시 확인해 주세요.");
  if (badAmount(p.net_pay)) issue(["net_pay"], "실지급액을 다시 확인해 주세요.");
});

export const CheckablePayslipSchema = z.preprocess(withPayslipDefaults, CheckedPayslipSchema);
