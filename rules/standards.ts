// 법 기준값. 법이 바뀌면 이 파일만 고친다 (PRD 8장).

// 고용노동부 고시 연도별 최저시급. 지난 계약서도 점검하니 과거 연도까지 둔다.
export const MIN_WAGE_BY_YEAR: Record<number, number> = {
  2015: 5_580,
  2016: 6_030,
  2017: 6_470,
  2018: 7_530,
  2019: 8_350,
  2020: 8_590,
  2021: 8_720,
  2022: 9_160,
  2023: 9_620,
  2024: 9_860,
  2025: 10_030,
  2026: 10_320,
  2027: 10_700,
};

const KNOWN_YEARS = Object.keys(MIN_WAGE_BY_YEAR).map(Number).sort((a, b) => a - b);
export const LATEST_MIN_WAGE_YEAR = KNOWN_YEARS[KNOWN_YEARS.length - 1];

// 표에 없는 해는 가장 가까운 해의 값을 쓴다.
export function minWageFor(year: number): number {
  if (year <= KNOWN_YEARS[0]) return MIN_WAGE_BY_YEAR[KNOWN_YEARS[0]];
  if (year >= LATEST_MIN_WAGE_YEAR) return MIN_WAGE_BY_YEAR[LATEST_MIN_WAGE_YEAR];
  return MIN_WAGE_BY_YEAR[year];
}

// R2 수습 기간 급여
export const PROBATION_MIN_PERCENT = 90;
export const PROBATION_MAX_MONTHS = 3;

// R3 주휴수당
export const WEEKLY_HOLIDAY_MIN_MINUTES = 15 * 60;
export const WEEKLY_HOLIDAY_MAX_MINUTES = 40 * 60;

// 월급·일급을 시간당 금액으로 바꿀 때 쓰는 값 (최저임금법 시행령 제5조 제1항)
// 소정근로시간은 법정 근로시간(1일 8시간, 1주 40시간) 안에서 정한 시간이다 (근로기준법 제2조 제1항 제8호, 제50조).
export const LEGAL_DAILY_MINUTES = 8 * 60;
export const LEGAL_WEEKLY_MINUTES = 40 * 60;
// 1개월의 최저임금 적용기준 시간 수 = (1주 소정근로시간 + 유급 주휴시간) × 1년 평균 주 수 ÷ 12
export const WEEKS_PER_MONTH = 365 / 7 / 12;
// 주휴시간을 더해 나누는 지금 환산식은 2019. 1. 1.부터다 (대통령령 제29469호). 그 전에 시작한 월급 계약은 환산하지 않는다.
export const MONTHLY_CONVERSION_FROM_YEAR = 2019;

// R4 휴게시간: 근로시간(휴게 제외)이 기준 이상이면 휴게가 이만큼 필요하다. 긴 기준부터.
export const BREAK_RULES = [
  { minWorkMinutes: 8 * 60, breakMinutes: 60 },
  { minWorkMinutes: 4 * 60, breakMinutes: 30 },
];
// 근로시간이 딱 이 시간이면 근로자가 명시적으로 요청할 때 휴게를 주지 않아도 된다.
// 근로기준법 제54조 제1항 단서 (2026. 6. 9. 개정, 2026. 12. 10. 시행). 4시간을 1분이라도 넘으면 적용되지 않는다.
export const BREAK_WAIVABLE_WORK_MINUTES = 4 * 60;

// R7 18세 미만: 1일 7시간, 1주 35시간. 당사자 합의로 1일 1시간, 1주 5시간까지 늘릴 수 있다 (근로기준법 제69조).
export const MINOR_DAILY_MINUTES = 7 * 60;
export const MINOR_WEEKLY_MINUTES = 35 * 60;
export const MINOR_DAILY_EXTENSION_MINUTES = 60;
export const MINOR_WEEKLY_EXTENSION_MINUTES = 5 * 60;
// 야간: 오후 10시부터 오전 6시까지 (근로기준법 제70조 제2항)
export const NIGHT_START_MINUTES = 22 * 60;
export const NIGHT_END_MINUTES = 6 * 60;

// 근거 조문 (요지). 2026-11-03 국가법령정보센터 현행 원문과 대조함:
// 최저임금법(법률 제17326호), 같은 법 시행령(대통령령 제29469호),
// 근로기준법(법률 제21533호, 2026. 10. 8. 시행), 기간제법(법률 제18177호)
// 근로기준법 제54조 제1항 단서는 2026-12-03 고용노동부 설명자료(신·구조문 대비표)와 대조함
// 월급·일급 환산 조문(BASIS_CONVERTED)은 2026-12-07 국가법령정보센터 현행 원문과 대조함:
// 최저임금법 제5조의2·제6조 제4항, 같은 법 시행령 제5조 제1항, 같은 법 시행규칙(고용노동부령 제459호) 제2조 제1항,
// 근로기준법 제2조 제1항 제8호·제50조
export const BASIS = {
  R1: "최저임금법 제6조 제1항: 최저임금액 이상의 임금을 지급해야 해요.",
  R2: "최저임금법 제5조 제2항, 같은 법 시행령 제3조: 1년 이상 계약한 수습 근로자는 수습을 시작한 날부터 3개월 이내에만 최저임금의 90%까지 줄일 수 있고, 고용노동부가 고시한 단순노무 직종은 줄일 수 없어요.",
  R3: "근로기준법 제55조 제1항, 제18조 제3항: 1주에 평균 1회 이상 유급휴일(주휴)을 줘야 해요. 4주 평균 1주 소정근로시간이 15시간 미만이면 적용되지 않아요.",
  R4: "근로기준법 제54조: 근로시간이 4시간이면 30분 이상, 8시간이면 1시간 이상 휴게시간을 근로시간 도중에 줘야 해요. 딱 4시간 일하는 날은 근로자가 쉬지 않겠다고 직접 요청하면 휴게 없이 일할 수 있어요(2026년 12월 10일부터).",
  R5: "근로기준법 제17조, 기간제법 제17조: 임금, 근로시간, 휴일, 휴가 등을 서면으로 명시해 교부해야 해요.",
  R7: "근로기준법 제69조, 제70조 제2항, 제66조: 18세 미만은 하루 7시간, 일주일 35시간까지 일할 수 있고(합의하면 하루 1시간, 일주일 5시간까지 연장), 고용노동부 인가 없이는 오후 10시~오전 6시와 휴일에 일할 수 없어요. 사업장에는 가족관계증명서와 친권자 동의서를 갖춰 둬야 해요.",
} as const;

// 월급·일급 계약의 근거 조문. 시급 계약에는 환산 조문이 필요 없어서 따로 둔다.
// 여기 없는 규칙(R4, R5, R7)은 임금 형태와 상관없이 BASIS를 쓴다.
const CONVERSION =
  "월급이나 일급은 소정근로시간(월급은 유급 주휴시간 포함)으로 나눈 시간당 금액으로 바꿔서 봐요(최저임금법 제5조의2, 같은 법 시행령 제5조 제1항, 근로기준법 제2조 제1항 제8호, 제50조).";
export const BASIS_CONVERTED = {
  R1: `최저임금법 제6조 제1항·제4항, 같은 법 시행규칙 제2조 제1항: 최저임금액 이상의 임금을 지급해야 해요. 매달 주는 임금은 최저임금 계산에 넣지만, 연장·야간·휴일근로수당은 넣지 않아요. ${CONVERSION}`,
  R2: `${BASIS.R2} ${CONVERSION}`,
  R3: `${BASIS.R3} ${CONVERSION}`,
} as const;
