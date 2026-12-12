// 로그인한 화면 테스트가 쓰는 고정 데이터: 가짜 사용자, 저장한 계약서 둘, 급여명세서 대조 결과 하나.
// DB의 줄(check_results, payslip_results)과 같은 모양으로 만든다. 가짜 서버(fake-server.ts)가 이 줄을 실제 서버 함수로 응답에 담는다.
// 판정 결과를 손으로 적지 않는다: 실제 규칙 코드(checkContract, checkPayslip)가 만든다. 규칙이 바뀌면 데이터도 따라 바뀐다.
import type { ContractExtraction } from "../lib/contract-schema";
import { MOCK_EXTRACTION } from "../lib/mock-extraction";
import { buildPayslipRow, payMonthOf } from "../lib/payslip-results";
import type { PayslipExtraction } from "../lib/payslip-schema";
import { toSavedContract, type SavedContract } from "../lib/saved-results";
import { checkContract, type CheckResult } from "../rules";
import { checkPayslip } from "../rules/payslip";
import type { PayslipRuleResult } from "../rules/payslip/types";

export type User = { id: string; name: string | null };

// 카카오 회원번호 모양의 가짜 사용자 (lib/session.ts의 loginProvider가 카카오로 본다)
export const USER: User = { id: "kakao:9000000001", name: "김페이" };

// check_results의 한 줄 (lib/saved-results.ts의 Row)
export type ContractRow = {
  id: string;
  user_id: string;
  created_at: string;
  rules_version: string;
  contract: SavedContract;
  weekly_hours: number | null;
  minor: boolean;
  result: CheckResult;
  resolved_rules: string[];
};

// payslip_results의 한 줄 (lib/payslip-results.ts의 Row)
export type PayslipRow = {
  id: string;
  user_id: string;
  contract_id: string;
  created_at: string;
  pay_month: string;
  rules_version: string;
  shortfall: number;
  notice: string | null;
  results: PayslipRuleResult[];
  resolved_rules: string[];
};

// 테스트가 "지금"으로 삼는 때: 2026년 12월 14일 월요일 오전 10시(한국 시간).
// 홈의 "12월 급여명세서 받았나요?"와 1350 상담 시간 안내가 시계를 읽는다. 평일 상담 시간 안이다.
export const NOW = new Date("2026-12-14T10:00:00+09:00");

export const IDS = {
  cafe: "11111111-1111-4111-8111-111111111111",
  store: "22222222-2222-4222-8222-222222222222",
  cafeNovember: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  // 어디에도 없는 id (찾지 못했을 때의 화면)
  missing: "99999999-9999-4999-8999-999999999999",
} as const;

// 저장한 계약서 한 줄. 서버의 buildRow와 같은 일을 하되, 판정 기준일을 저장한 날로 고정한다(오늘 날짜에 따라 결과가 달라지지 않게).
export function contractRow(
  id: string,
  createdAt: string,
  contract: ContractExtraction,
  { weeklyHours = null, minor = false }: { weeklyHours?: number | null; minor?: boolean } = {},
): ContractRow {
  const result = checkContract({ contract, weeklyHours, minor, today: new Date(createdAt) });
  return {
    id,
    user_id: USER.id,
    created_at: createdAt,
    rules_version: result.ruleset.version,
    contract: toSavedContract(contract),
    weekly_hours: weeklyHours,
    minor,
    result,
    resolved_rules: [],
  };
}

// 저장한 급여명세서 대조 결과 한 줄. 서버가 대조한 뒤 저장하는 것과 같은 함수(buildPayslipRow)로 만든다.
export function payslipRow(id: string, createdAt: string, contract: ContractRow, payslip: PayslipExtraction): PayslipRow {
  const result = checkPayslip({ contract: contract.contract, weeklyHours: contract.weekly_hours, payslip });
  const payMonth = payMonthOf(payslip.work_month);
  if (!payMonth) throw new Error("payslipRow: 일한 달이 있어야 저장된다");
  return { id, ...buildPayslipRow(contract.user_id, contract.id, result, payMonth, new Date(createdAt)) };
}

// ① 하루커피 성수점: 모의 AI가 읽어 주는 계약서(lib/mock-extraction.ts)와 같은 내용.
// 시급 10,320원, 월·수·금 10:00–15:00(주 15시간), 2026.11.01–2027.04.30, 수습 3개월 90%. 12월 1일에 저장했다.
export const cafe = () => contractRow(IDS.cafe, "2026-12-01T00:30:00.000Z", MOCK_EXTRACTION);

// ② 별빛편의점 망원점: 시급이 최저임금보다 낮은 계약서. 토·일 13:00–19:00(주 11시간, 휴게 30분). 11월 20일에 저장했다.
const STORE_CONTRACT: ContractExtraction = {
  is_contract: true,
  contract_period: { start: "2026-09-01", end: "2027-02-28", indefinite: false },
  workplace: "별빛편의점 망원점",
  job_description: "계산 및 상품 진열",
  wage: { type: "hourly", amount: 9_500, weekly_holiday_pay: null },
  wage_components: "기본급",
  probation: { exists: false, months: null, wage_rate: null },
  schedule: [
    { day: "토", start: "13:00", end: "19:00", break_minutes: 30 },
    { day: "일", start: "13:00", end: "19:00", break_minutes: 30 },
  ],
  schedule_fixed: true,
  weekly_holiday: { mentioned: false, day: null },
  annual_leave_mentioned: false,
  pay_method: { payday: "매월 5일", method: "계좌이체" },
  deduction_notes: [],
  evidence: [],
  low_confidence_fields: [],
};
export const store = () => contractRow(IDS.store, "2026-11-20T03:00:00.000Z", STORE_CONTRACT);

// 하루커피 11월 급여명세서: 13일 × 5시간 = 65시간을 시급 그대로 받았지만 주휴수당이 없고, 세금을 3.3%로 뗐다.
export const CAFE_NOVEMBER_PAYSLIP: PayslipExtraction = {
  is_payslip: true,
  work_month: { year: 2026, month: 11 },
  pay_date: "2026-12-10",
  hourly_wage: 10_320,
  daily_wage: null,
  work_hours: 65,
  work_days: null,
  earnings: [{ name: "기본급", kind: "base", amount: 670_800, hours: 65 }],
  deductions: [{ name: "소득세", kind: "business_income_tax", amount: 22_130 }],
  gross_total: 670_800,
  deduction_total: 22_130,
  net_pay: 648_670,
  tax_notes: ["3.3%"],
  low_confidence_fields: [],
};
// 12월 11일에 대조해서 저장했다 (계약서보다 나중이라 사장님께 말할 것의 맨 위에 온다)
export const cafeNovember = () => payslipRow(IDS.cafeNovember, "2026-12-11T05:00:00.000Z", cafe(), CAFE_NOVEMBER_PAYSLIP);

// 기본 데이터: 계약서 둘과 대조 결과 하나. 테스트마다 새로 만든다(가짜 서버가 줄을 고치고 지운다).
export const seed = () => ({ contracts: [cafe(), store()], payslips: [cafeNovember()] });
