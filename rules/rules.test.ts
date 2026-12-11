import { describe, expect, it } from "vitest";
import type { ContractExtraction } from "../lib/contract-schema";
import {
  dailyWorkOf,
  formatDuration,
  formatPercent,
  isAtLeastOneYear,
  netWorkMinutes,
  parseDate,
  parseTime,
  spanMinutes,
  weeklyWorkMinutes,
} from "./helpers";
import { ASK } from "./correction-requests";
import { checkContract, refreshRequests } from "./index";
import { checkMinWage } from "./r1-min-wage";
import { checkProbation } from "./r2-probation";
import { checkWeeklyHoliday, minWageWithHolidayPay } from "./r3-weekly-holiday";
import { checkBreak } from "./r4-break";
import { checkRequiredItems } from "./r5-required-items";
import { checkMinor, worksAtNight } from "./r7-minor";
import { monthlyBaseHours, wageBasisOf } from "./wage-basis";

type Schedule = ContractExtraction["schedule"];
type Day = Schedule[number]["day"];

const TODAY = new Date(Date.UTC(2026, 9, 30));

// 카페, 월·수·금 10:00–15:30 (휴게 30분) = 주 15시간, 모든 항목이 문제 없는 계약
function contract(overrides: Partial<ContractExtraction> = {}): ContractExtraction {
  return {
    is_contract: true,
    contract_period: { start: "2026-03-01", end: "2026-12-31", indefinite: false },
    workplace: "○○카페 △△점",
    job_description: "음료 제조 및 매장 관리",
    wage: { type: "hourly", amount: 10_320, weekly_holiday_pay: "separate" },
    wage_components: "기본급, 주휴수당",
    probation: { exists: false, months: null, wage_rate: null },
    schedule: days(["월", "수", "금"], "10:00", "15:30", 30),
    schedule_fixed: true,
    weekly_holiday: { mentioned: true, day: "일" },
    annual_leave_mentioned: true,
    pay_method: { payday: "매월 10일", method: "계좌이체" },
    deduction_notes: [],
    evidence: [],
    low_confidence_fields: [],
    ...overrides,
  };
}

function days(list: Day[], start: string, end: string, breakMinutes: number | null): Schedule {
  return list.map((day) => ({ day, start, end, break_minutes: breakMinutes }));
}

function period(start: string | null, end: string | null, indefinite = false) {
  return { contract_period: { start, end, indefinite } };
}

function wage(amount: number | null, weekly_holiday_pay: ContractExtraction["wage"]["weekly_holiday_pay"] = "separate") {
  return { wage: { type: "hourly" as const, amount, weekly_holiday_pay } };
}

function probation(months: number | null, wage_rate: number | null) {
  return { probation: { exists: true, months, wage_rate } };
}

describe("helpers", () => {
  it("시각을 분으로 바꾼다", () => {
    expect(parseTime("10:00")).toBe(600);
    expect(parseTime("9:30")).toBe(570);
    expect(parseTime("25:00")).toBeNull();
    expect(parseTime(null)).toBeNull();
  });

  it("자정을 넘기는 근무를 계산한다", () => {
    expect(spanMinutes({ day: "토", start: "22:00", end: "02:00", break_minutes: null })).toBe(240);
  });

  it("없는 날짜는 null", () => {
    expect(parseDate("2026-02-30")).toBeNull();
    expect(parseDate("2026-02-28")).not.toBeNull();
  });

  it("없는 달과 없는 시각은 null", () => {
    expect(parseDate("2026-13-01")).toBeNull();
    expect(parseDate("2026-00-10")).toBeNull();
    expect(parseTime("09:75")).toBeNull();
    expect(parseTime("24:30")).toBeNull();
    expect(parseTime("24:00")).toBe(1440); // 자정에 끝나는 근무
  });

  it("휴게가 머무는 시간 이상이면 근로시간을 계산하지 않는다 (0분으로 보지 않는다)", () => {
    expect(netWorkMinutes({ day: "월", start: "09:00", end: "18:00", break_minutes: 1000 })).toBeNull();
    expect(netWorkMinutes({ day: "월", start: "09:00", end: "18:00", break_minutes: 540 })).toBeNull();
    expect(netWorkMinutes({ day: "월", start: "09:00", end: "18:00", break_minutes: -30 })).toBeNull();
    expect(netWorkMinutes({ day: "월", start: "09:00", end: "18:00", break_minutes: 60 })).toBe(480);
    expect(weeklyWorkMinutes(days(["월", "화"], "09:00", "18:00", 1000))).toBeNull();
  });

  it("비율 표기는 소수 둘째 자리까지만 남긴다", () => {
    expect(formatPercent(0.9)).toBe("90%");
    expect(formatPercent(0.895)).toBe("89.5%");
    expect(formatPercent(1)).toBe("100%");
  });

  it("계약기간 1년 경계", () => {
    expect(isAtLeastOneYear({ start: "2026-11-01", end: "2027-10-31", indefinite: false })).toBe(true);
    expect(isAtLeastOneYear({ start: "2026-11-01", end: "2027-10-30", indefinite: false })).toBe(false);
    expect(isAtLeastOneYear({ start: null, end: null, indefinite: true })).toBe(true);
    expect(isAtLeastOneYear({ start: "2026-11-01", end: null, indefinite: false })).toBeNull();
  });

  it("시간 표기", () => {
    expect(formatDuration(900)).toBe("15시간");
    expect(formatDuration(870)).toBe("14시간 30분");
    expect(formatDuration(45)).toBe("45분");
  });
});

describe("R1 최저임금", () => {
  it("최저시급 이상이면 문제 없음", () => {
    expect(checkMinWage(contract(), TODAY).status).toBe("ok");
  });

  it("1원이라도 낮으면 문제 있음", () => {
    const r = checkMinWage(contract(wage(10_319)), TODAY);
    expect(r.status).toBe("problem");
    expect(r.amount?.value).toBe(1);
  });

  it("시급 10,320원, 2026-12-31 종료 → 문제 없음", () => {
    const r = checkMinWage(contract(period("2026-11-01", "2026-12-31")), TODAY);
    expect(r.status).toBe("ok");
  });

  it("시급 10,320원, 2027-01-01 이후까지 → 확인 필요", () => {
    const r = checkMinWage(contract(period("2026-11-01", "2027-01-01")), TODAY);
    expect(r.status).toBe("check");
    expect(r.amount?.value).toBe(380);
  });

  it("2027년 최저시급 이상이면 2027년에 걸쳐도 문제 없음", () => {
    const r = checkMinWage(contract({ ...period("2026-11-01", "2027-04-30"), ...wage(10_700) }), TODAY);
    expect(r.status).toBe("ok");
  });

  it("기간의 정함이 없으면 다음 해까지 이어진다고 본다", () => {
    expect(checkMinWage(contract(period("2026-11-01", null, true)), TODAY).status).toBe("check");
  });

  it("종료일을 모르면 다음 해까지 이어진다고 본다", () => {
    expect(checkMinWage(contract(period("2026-11-01", null)), TODAY).status).toBe("check");
  });

  it("끝나는 날이 없는 2023년 계약은 지금(2026년) 최저시급 기준으로 부족분을 알려준다", () => {
    const r = checkMinWage(contract({ ...period("2023-11-25", null), ...wage(10_000) }), TODAY);
    expect(r.status).toBe("check");
    expect(r.summary).toBe("지금도 일하고 있다면 시급이 10,320원 이상이어야 해요.");
    expect(r.detail).toContain("계약서에 끝나는 날이 없어서");
    expect(r.detail).toContain("2026년 최저시급은 10,320원이라 시급이 시간당 320원 올라야 해요");
    expect(r.detail).not.toContain("2025년");
    expect(r.detail).not.toContain("까지 이어져요");
    expect(r.amount).toEqual({ label: "2026년 기준 시간당 올라야 할 금액", value: 320 });
  });

  it("기간을 정하지 않은 계약은 그렇다고 말한다", () => {
    const r = checkMinWage(contract({ ...period("2023-11-25", null, true), ...wage(10_000) }), TODAY);
    expect(r.detail).toContain("기간을 정하지 않은 계약이라");
  });

  it("끝나는 날이 없어도 아직 오르기 전이면 오르는 해를 알려준다", () => {
    const r = checkMinWage(contract(period("2026-11-01", null)), TODAY);
    expect(r.summary).toBe("2027년 1월 1일부터는 시급이 10,700원 이상이어야 해요.");
    expect(r.amount?.value).toBe(380);
  });

  it("종료일이 있으면 그 날짜를 말한다", () => {
    const r = checkMinWage(contract({ ...period("2022-07-01", "2023-06-30"), ...wage(9_160) }), TODAY);
    expect(r.detail).toContain("계약이 2023년 6월 30일까지라 2023년 최저시급도 적용돼요");
  });

  it("시급이 없으면 확인 필요", () => {
    expect(checkMinWage(contract(wage(null)), TODAY).status).toBe("check");
  });

  it("시작일을 모르면 오늘 연도를 기준으로 한다", () => {
    const r = checkMinWage(contract({ ...period(null, null), ...wage(10_500) }), new Date(Date.UTC(2027, 1, 1)));
    expect(r.status).toBe("problem");
    expect(r.amount?.value).toBe(200);
  });

  it("시작일을 모르면 올해 기준으로 봤다고 결과마다 밝힌다", () => {
    const note = "계약 시작일을 몰라서 올해(2026년) 기준으로 확인했어요. 시작일을 넣으면 그해 기준으로 다시 볼 수 있어요.";
    const low = checkMinWage(contract({ ...period(null, null), ...wage(10_000) }), TODAY); // 약국 2번 사진
    expect(low.status).toBe("problem");
    expect(low.detail.startsWith(note)).toBe(true);
    expect(checkMinWage(contract({ ...period(null, "2026-12-31"), ...wage(10_320) }), TODAY).detail.startsWith(note)).toBe(true); // 문제 없음
    expect(checkMinWage(contract({ ...period(null, null), ...wage(10_320) }), TODAY).detail.startsWith(note)).toBe(true); // 2027년 인상 확인
    expect(checkMinWage(contract(period("2026-11-01", null)), TODAY).detail).not.toContain("시작일을 몰라서");
  });

  it("2025년 계약은 2025년 최저시급과 비교한다", () => {
    const r = checkMinWage(contract({ ...period("2025-03-01", "2025-12-31"), ...wage(10_030) }), TODAY);
    expect(r.status).toBe("ok");
  });

  it("2022년 계약은 2022년 최저시급 9,160원과 비교한다", () => {
    const r = checkMinWage(contract({ ...period("2022-03-01", "2022-12-31"), ...wage(9_160) }), TODAY);
    expect(r.status).toBe("ok");
    expect(r.summary).toContain("2022년 최저시급 9,160원");
  });

  it("2023년 계약은 2023년 최저시급 9,620원과 비교한다", () => {
    const r = checkMinWage(contract({ ...period("2023-03-01", "2023-12-31"), ...wage(9_600) }), TODAY);
    expect(r.status).toBe("problem");
    expect(r.amount?.value).toBe(20);
  });

  it("2022년에 시작해 2023년까지 이어지면 2023년 인상분을 확인한다", () => {
    const r = checkMinWage(contract({ ...period("2022-07-01", "2023-06-30"), ...wage(9_160) }), TODAY);
    expect(r.status).toBe("check");
    expect(r.amount?.value).toBe(460);
  });
});

describe("R2 수습 기간 급여", () => {
  const oneYear = period("2026-11-01", "2027-10-31");

  it("수습 없음 → 문제 없음", () => {
    expect(checkProbation(contract(), TODAY).status).toBe("ok");
  });

  it("계약기간 정확히 1년, 수습 3개월 90% → 확인 필요 (단순노무 안내)", () => {
    const r = checkProbation(contract({ ...oneYear, ...probation(3, 0.9) }), TODAY);
    expect(r.status).toBe("check");
    expect(r.detail).toContain("단순노무");
  });

  it("계약기간 364일, 수습 90% → 문제 있음", () => {
    const r = checkProbation(contract({ ...period("2026-11-01", "2027-10-30"), ...probation(3, 0.9) }), TODAY);
    expect(r.status).toBe("problem");
    expect(r.amount?.value).toBe(1_032);
  });

  it("감액 기간 4개월 → 문제 있음", () => {
    const r = checkProbation(contract({ ...oneYear, ...probation(4, 0.9) }), TODAY);
    expect(r.status).toBe("problem");
    expect(r.summary).toContain("3개월");
  });

  it("최저시급 90% 미만으로 감액 → 문제 있음", () => {
    const r = checkProbation(contract({ ...oneYear, ...probation(3, 0.8) }), TODAY);
    expect(r.status).toBe("problem");
    expect(r.amount?.value).toBe(1_032); // 9,288 − 8,256
  });

  it("수습이 있어도 100%면 문제 없음", () => {
    expect(checkProbation(contract({ ...oneYear, ...probation(3, 1) }), TODAY).status).toBe("ok");
  });

  it("수습 중 급여가 안 적혀 있으면 확인 필요", () => {
    expect(checkProbation(contract({ ...oneYear, ...probation(3, null) }), TODAY).status).toBe("check");
  });

  it("감액해도 최저시급 이상이면 문제 없음", () => {
    const r = checkProbation(contract({ ...period("2026-11-01", "2027-02-28"), ...wage(12_000), ...probation(3, 0.9) }), TODAY);
    expect(r.status).toBe("ok");
  });

  it("기간의 정함이 없는 계약도 3개월 90% 감액 가능 (1350) → 단순노무 안내만 남아 확인 필요", () => {
    const r = checkProbation(contract({ ...period("2026-11-01", null, true), ...probation(3, 0.9) }), TODAY);
    expect(r.status).toBe("check");
    expect(r.detail).not.toContain("확인 중");
    expect(r.detail).toContain("한국표준직업분류");
  });

  it("감액이 기준을 넘으면 임금체불 신고를 안내한다", () => {
    const r = checkProbation(contract({ ...period("2026-11-01", "2027-04-30"), ...probation(3, 0.9) }), TODAY);
    expect(r.status).toBe("problem");
    expect(r.detail).toContain("임금체불");
  });

  it("감액 비율을 반올림하지 않는다: 89.5%는 90% 경계 아래라 문제 있음", () => {
    const r = checkProbation(contract({ ...oneYear, ...probation(3, 0.895) }), TODAY);
    expect(r.status).toBe("problem");
    expect(r.detail).toContain("89.5%");
    expect(r.detail).toContain("9,236원"); // 10,320 × 89.5% = 9,236.4
    expect(r.amount?.value).toBe(52); // 9,288 − 9,236 (원 미만은 버리고 보여준다)
  });

  it("정확히 90%는 소수 계산 오차 없이 경계 위로 본다", () => {
    for (const amount of [10_320, 10_321, 10_333, 10_700]) {
      const r = checkProbation(contract({ ...oneYear, ...wage(amount), ...probation(3, 0.9) }), TODAY);
      expect(r.status, `시급 ${amount}`).toBe("check");
    }
  });
});

describe("R3 주휴수당", () => {
  it("주 15시간 정확히 → 주휴 대상, 1주 30,960원", () => {
    const r = checkWeeklyHoliday(contract(wage(10_320, null)), 900);
    expect(r.status).toBe("check");
    expect(r.amount?.value).toBe(30_960);
  });

  it("주 14.5시간 → 주휴 비대상 (문제 없음)", () => {
    expect(checkWeeklyHoliday(contract(wage(10_320, null)), 870).status).toBe("ok");
  });

  it("15시간 이상인데 '없음' 명시 → 문제 있음", () => {
    expect(checkWeeklyHoliday(contract(wage(10_320, "none")), 900).status).toBe("problem");
  });

  it("'시급에 포함', 시급이 최저시급 × 1.2보다 낮음 → 확인 필요", () => {
    const r = checkWeeklyHoliday(contract(wage(10_320, "included")), 900, TODAY);
    expect(r.status).toBe("check");
    expect(r.amount?.value).toBe(12_384 - 10_320);
  });

  it("'시급에 포함', 시급이 최저시급 × 1.2 이상 → 문제 없음 (1350: 포함 자체는 법적 문제 없음)", () => {
    expect(checkWeeklyHoliday(contract(wage(12_384, "included")), 900, TODAY).status).toBe("ok");
    expect(checkWeeklyHoliday(contract(wage(12_383, "included")), 900, TODAY).status).toBe("check");
  });

  it("주 40시간 넘게 일하면 주휴는 8시간까지라 기준 시급이 1.2배보다 낮다", () => {
    expect(minWageWithHolidayPay(40 * 60, 10_320)).toBe(12_384);
    expect(minWageWithHolidayPay(48 * 60, 10_320)).toBe(12_040);
  });

  it("따로 준다고 적힘 → 문제 없음", () => {
    expect(checkWeeklyHoliday(contract(), 900).status).toBe("ok");
  });

  it("주 40시간을 넘으면 40시간으로 계산한다", () => {
    expect(checkWeeklyHoliday(contract(), 45 * 60).amount?.value).toBe(82_560);
  });

  it("근무 시간을 모르면 확인 필요", () => {
    expect(checkWeeklyHoliday(contract(), null).status).toBe("check");
  });
});

describe("R4 휴게시간", () => {
  // 근로기준법 제54조 제1항 단서 (2026. 12. 10. 시행): 딱 4시간이면 본인이 요청할 때 휴게를 주지 않아도 된다.
  // 본인이 요청했는지는 계약서로 알 수 없어서 "문제 있음"이 아니라 "확인 필요"로 알린다.
  it("하루 4시간 정확히, 휴게 0분 → 확인 필요 (본인이 요청했다면 괜찮다)", () => {
    const r = checkBreak(contract({ schedule: days(["월"], "10:00", "14:00", 0) }));
    expect(r.status).toBe("check");
    expect(r.premise).toContain("2026년 12월 10일부터");
    expect(r.premise).toContain("직접 요청한 경우에만");
    expect(r.detail.startsWith(r.premise!)).toBe(true); // 전제는 설명 맨 앞에 (lib/explain.ts가 떼어 낸다)
    expect(r.detail).toContain("월요일은 4시간 일하는데 휴게가 0분이에요.");
    expect(r.request).toContain("쉬지 않겠다고 따로 요청한 건 아니라서");
  });

  it("딱 4시간인 날이 여러 개면 요일을 한 문장으로 묶는다", () => {
    const r = checkBreak(
      contract({ schedule: [...days(["월", "화", "수"], "10:00", "14:00", 0), ...days(["토"], "10:00", "14:15", 15)] }),
    );
    expect(r.status).toBe("check");
    expect(r.detail).toContain("월·화·수요일은 4시간 일하는데 휴게가 0분이에요. 토요일은 4시간 일하는데 휴게가 15분이에요.");
  });

  it("하루 4시간 정확히, 휴게 15분 → 확인 필요", () => {
    // 10:00–14:15에서 휴게 15분을 빼면 근로시간이 딱 4시간
    const r = checkBreak(contract({ schedule: days(["월"], "10:00", "14:15", 15) }));
    expect(r.status).toBe("check");
    expect(r.detail).toContain("휴게가 15분이에요.");
  });

  it("하루 4시간 1분, 휴게 0분 → 문제 있음 (4시간을 넘으면 요청해도 줄일 수 없다)", () => {
    const r = checkBreak(contract({ schedule: days(["월"], "10:00", "14:01", 0) }));
    expect(r.status).toBe("problem");
    expect(r.detail).toContain("30분 필요");
    expect(r.premise).toBeUndefined();
    expect(r.request).toBeUndefined(); // 문제 있음의 정정 요청 문장은 checkContract가 붙인다
  });

  it("하루 4시간 정확히, 휴게 30분 → 문제 없음", () => {
    const r = checkBreak(contract({ schedule: days(["월"], "10:00", "14:30", 30) }));
    expect(r.status).toBe("ok");
    expect(r.request).toBeUndefined();
  });

  it("딱 4시간인 날과 휴게가 부족한 날이 섞이면 문제 있음, 4시간인 날은 따로 안내한다", () => {
    const r = checkBreak(
      contract({ schedule: [...days(["월"], "10:00", "14:00", 0), ...days(["화"], "10:00", "15:00", 0)] }),
    );
    expect(r.status).toBe("problem");
    expect(r.detail).toContain("화요일은 5시간 일하는데 휴게가 0분이에요(30분 필요).");
    expect(r.detail).not.toContain("월요일은 4시간 일하는데");
    expect(r.detail).toContain("월요일처럼 딱 4시간 일하는 날은 2026년 12월 10일부터");
    expect(r.premise).toBeUndefined();
  });

  it("하루 8시간 정확히, 휴게 0분 → 문제 있음 (8시간에는 예외가 없다)", () => {
    const r = checkBreak(contract({ schedule: days(["월"], "09:00", "17:00", 0) }));
    expect(r.status).toBe("problem");
    expect(r.detail).toContain("60분 필요");
  });

  it("딱 4시간인데 휴게 기재 없음 → 확인 필요, 요청하면 쉬지 않아도 된다는 안내를 덧붙인다", () => {
    const r = checkBreak(contract({ schedule: days(["월"], "10:00", "14:00", null) }));
    expect(r.status).toBe("check");
    expect(r.summary).toBe("휴게시간이 적혀 있지 않아요.");
    expect(r.detail).toContain("직접 요청한 경우에만 휴게 없이 일할 수 있어요");
    expect(r.request).toContain("몇 시부터 몇 시까지"); // 휴게 미기재 문장 (딱 4시간 전용 문장이 아니다)
    // 4시간을 넘는 날에는 이 안내를 붙이지 않는다
    expect(checkBreak(contract({ schedule: days(["월"], "10:00", "15:00", null) })).detail).not.toContain("직접 요청한");
  });

  it("딱 4시간인 날 휴게 0분 + 다른 날 휴게 기재 없음 → 확인 필요, 둘 다 알린다", () => {
    const r = checkBreak(
      contract({ schedule: [...days(["월"], "10:00", "14:00", 0), ...days(["화"], "10:00", "16:00", null)] }),
    );
    expect(r.status).toBe("check");
    expect(r.detail).toContain("월요일은 4시간 일하는데 휴게가 0분이에요.");
    expect(r.detail).toContain("화요일은 4시간 이상 일하는데 휴게시간이 적혀 있지 않아요.");
  });

  it("하루 3시간 59분, 휴게 0분 → 문제 없음", () => {
    expect(checkBreak(contract({ schedule: days(["월"], "10:00", "13:59", 0) })).status).toBe("ok");
  });

  it("하루 8시간 정확히, 휴게 30분 → 문제 있음 (1시간 필요)", () => {
    const r = checkBreak(contract({ schedule: days(["월"], "09:00", "17:30", 30) }));
    expect(r.status).toBe("problem");
    expect(r.detail).toContain("60분 필요");
  });

  it("하루 8시간, 휴게 1시간 → 문제 없음", () => {
    expect(checkBreak(contract({ schedule: days(["월"], "09:00", "18:00", 60) })).status).toBe("ok");
  });

  it("4시간 이상인데 휴게 기재 없음 → 확인 필요, 쉬는 시간을 정해 적어 달라는 문장을 붙인다", () => {
    const r = checkBreak(contract({ schedule: days(["월"], "10:00", "15:00", null) }));
    expect(r.status).toBe("check");
    expect(r.request).toContain("몇 시부터 몇 시까지 쉬는지");
  });

  it("4시간 미만이면 휴게 기재가 없어도 문제 없음", () => {
    expect(checkBreak(contract({ schedule: days(["월"], "10:00", "13:00", null) })).status).toBe("ok");
  });

  it("근무 시간이 없으면 확인 필요", () => {
    expect(checkBreak(contract({ schedule: [] })).status).toBe("check");
  });

  it("시간을 못 읽은 근무일이 있으면 기준에 맞다고 하지 않는다", () => {
    const r = checkBreak(
      contract({
        schedule: [...days(["월"], "09:00", "18:00", 60), { day: "화", start: null, end: null, break_minutes: null }],
      }),
    );
    expect(r.status).toBe("check");
    expect(r.summary).toContain("화요일");
    expect(r.summary).not.toContain("기준에 맞아요");
    expect(r.detail).toContain("월요일은 기준에 맞아요");
  });

  it("못 읽은 날이 있어도 읽은 날의 휴게 부족은 그대로 알린다", () => {
    const r = checkBreak(
      contract({
        schedule: [...days(["월"], "09:00", "17:30", 30), { day: "화", start: "09:00", end: null, break_minutes: null }],
      }),
    );
    expect(r.status).toBe("problem");
    expect(r.detail).toContain("60분 필요");
    expect(r.detail).toContain("화요일은 근무 시간을 몰라");
  });

  it("휴게가 근무시간보다 길게 적힌 날은 문제 없음으로 넘기지 않는다", () => {
    const r = checkBreak(contract({ schedule: days(["월"], "09:00", "18:00", 1000) }));
    expect(r.status).toBe("check");
    expect(r.summary).not.toContain("기준에 맞아요");
    expect(r.detail).toContain("월요일");
  });
});

describe("R5 필수 기재사항", () => {
  it("모두 있으면 문제 없음", () => {
    expect(checkRequiredItems(contract()).status).toBe("ok");
  });

  it("빠진 항목을 나열하고 확인 필요", () => {
    const r = checkRequiredItems(
      contract({ annual_leave_mentioned: false, weekly_holiday: { mentioned: false, day: null } }),
    );
    expect(r.status).toBe("check");
    expect(r.missing).toEqual(["휴일(주휴일)"]);
  });

  it("연차만 없으면 빠진 항목이 아니라 5인 기준 안내만 (1350: 5인 미만은 안 적어도 됨)", () => {
    const r = checkRequiredItems(contract({ annual_leave_mentioned: false }));
    expect(r.status).toBe("ok");
    expect(r.missing).toEqual([]);
    expect(r.detail).toContain("5명");
  });

  it("지급일과 지급방법을 따로 본다", () => {
    const noMethod = checkRequiredItems(contract({ pay_method: { payday: "매월 10일", method: null } }));
    expect(noMethod.status).toBe("check");
    expect(noMethod.missing).toEqual(["임금 지급방법"]);

    const noPayday = checkRequiredItems(contract({ pay_method: { payday: null, method: "계좌이체" } }));
    expect(noPayday.missing).toEqual(["임금 지급일"]);

    const neither = checkRequiredItems(contract({ pay_method: { payday: null, method: null } }));
    expect(neither.missing).toEqual(["임금 지급일", "임금 지급방법"]);
  });
});

describe("checkContract", () => {
  it("휴게 기재 없음: 휴게시간 카드와 필수 기재사항 카드에 각각 사장님께 보낼 문장이 붙는다 (내용이 겹쳐도 둘 다 둔다)", () => {
    const { results } = checkContract({
      contract: contract({ schedule: days(["월", "수", "금"], "10:00", "15:00", null) }),
      today: TODAY,
    });
    const byId = Object.fromEntries(results.map((r) => [r.id, r]));
    expect(byId.R4.request).toContain("쉬는 시간이 안 적혀 있어서요");
    expect(byId.R5.missing).toEqual(["휴게시간"]);
    expect(byId.R5.request).toContain("휴게시간 항목이 빠져 있는 것 같아서요");
  });

  it("딱 4시간 일하는 날 휴게 0분: 확인 필요여도 사장님께 보낼 문장이 붙고, AI 설명은 전제 문구의 숫자를 쓸 수 있다", async () => {
    const { results } = checkContract({
      contract: contract({ schedule: days(["월", "화", "수", "목"], "10:00", "14:00", 0) }),
      today: TODAY,
    });
    const r4 = results.find((r) => r.id === "R4")!;
    expect(r4.status).toBe("check");
    expect(r4.request).toContain("30분 쉬는 시간");
    const { attachExplanation } = await import("../lib/explain");
    const explained = attachExplanation(r4, "4시간 일하는 날에는 원래 30분을 쉬어야 해요. 본인이 원한 게 아니라면 사장님께 말해 보세요.");
    expect(explained.explanation!.startsWith(r4.premise!)).toBe(true);
  });

  it("PRD 검증 예시: 주 3일 × 5시간, 수습 90%, 계약 6개월, 휴게 기재 없음", () => {
    const { results } = checkContract({
      contract: contract({
        ...period("2026-11-01", "2027-04-30"),
        ...wage(10_320, null),
        ...probation(3, 0.9),
        schedule: days(["월", "수", "금"], "10:00", "15:00", null),
      }),
      today: TODAY,
    });
    const byId = Object.fromEntries(results.map((r) => [r.id, r]));
    expect(byId.R2.status).toBe("problem");
    expect(byId.R3.status).toBe("check");
    expect(byId.R3.amount?.value).toBe(30_960);
    expect(byId.R4.status).toBe("check");
    expect(results[0].status).toBe("problem");
  });

  it("문제 있음 → 확인 필요 → 문제 없음 순으로 정렬한다", () => {
    const { results } = checkContract({
      contract: contract({ ...wage(10_000), annual_leave_mentioned: false }),
      today: TODAY,
    });
    const order = results.map((r) => r.status);
    expect(order).toEqual([...order].sort((a, b) => ["problem", "check", "ok"].indexOf(a) - ["problem", "check", "ok"].indexOf(b)));
    expect(results[0].id).toBe("R1");
  });

  it("스케줄 근무면 사용자가 입력한 주 근로시간을 쓴다", () => {
    const { results } = checkContract({
      contract: contract({ schedule_fixed: false, schedule: [] }),
      weeklyHours: 20,
      today: TODAY,
    });
    expect(results.find((r) => r.id === "R3")?.status).toBe("ok");
    expect(results.find((r) => r.id === "R3")?.amount?.value).toBe(41_280);
  });

  it("주급·건당 같은 그 밖의 계약은 R4, R5만 판정한다", () => {
    const { results, notice } = checkContract({
      contract: contract({ wage: { type: "other", amount: 500_000, weekly_holiday_pay: null } }),
      today: TODAY,
    });
    expect(results.map((r) => r.id).sort()).toEqual(["R4", "R5"]);
    expect(notice).toContain("시급·월급·일급 계약서만");
  });

  it("급여 형태를 모르면 시급으로 보지 않고 금액 판정을 보류한다", () => {
    const { results, notice, ruleset } = checkContract({
      contract: contract({ wage: { type: null, amount: 2_000_000, weekly_holiday_pay: null } }),
      today: TODAY,
    });
    expect(results.map((r) => r.id).sort()).toEqual(["R1", "R4", "R5"]);
    const r1 = results.find((r) => r.id === "R1")!;
    expect(r1.status).toBe("check");
    expect(r1.summary).toContain("급여 형태");
    expect(JSON.stringify(results)).not.toContain("최저시급 이상");
    expect(notice).toContain("급여 형태");
    expect(ruleset.applied).toEqual(["R1", "R4", "R5"]);
  });

  it("휴게 1,000분 같은 값이 주휴 비대상·휴게 문제 없음으로 이어지지 않는다", () => {
    const { results } = checkContract({
      contract: contract({ schedule: days(["월", "화", "수", "목", "금"], "09:00", "18:00", 1000) }),
      today: TODAY,
    });
    const byId = Object.fromEntries(results.map((r) => [r.id, r]));
    expect(byId.R3.status).toBe("check");
    expect(byId.R3.summary).not.toContain("대상이 아니에요");
    expect(byId.R4.status).toBe("check");
  });
});

describe("F8 정정 요청 문장", () => {
  it("문제 있는 항목에만 문장을 붙인다", () => {
    const { results } = checkContract({
      contract: contract({ wage: { type: "hourly", amount: 9_000, weekly_holiday_pay: "separate" } }),
      today: TODAY,
    });
    const r1 = results.find((r) => r.id === "R1")!;
    expect(r1.status).toBe("problem");
    expect(r1.request).toContain("최저시급");
    expect(results.filter((r) => r.status === "ok").every((r) => r.request === undefined)).toBe(true);
  });

  it("R5는 빠진 항목 이름을 넣어 요청한다", () => {
    const { results } = checkContract({
      contract: contract({ weekly_holiday: { mentioned: false, day: null } }),
      today: TODAY,
    });
    const r5 = results.find((r) => r.id === "R5")!;
    expect(r5.request).toBeDefined();
    for (const item of r5.missing!) expect(r5.request).toContain(item);
  });
});

describe("R7 18세 미만 근로", () => {
  const minor = (overrides: Partial<ContractExtraction> = {}, weeklyHours?: number) =>
    checkContract({ contract: contract(overrides), weeklyHours, minor: true, today: TODAY }).results.find(
      (r) => r.id === "R7",
    )!;

  it("18세 미만이라고 답했을 때만 점검한다", () => {
    expect(checkContract({ contract: contract(), today: TODAY }).results.some((r) => r.id === "R7")).toBe(false);
    expect(checkContract({ contract: contract(), minor: false, today: TODAY }).results.some((r) => r.id === "R7")).toBe(false);
    expect(minor()).toBeDefined();
  });

  it("근무시간이 기준 안이어도 서류 때문에 항상 확인 필요로 안내한다", () => {
    const r = minor(); // 월·수·금 5시간 = 주 15시간
    expect(r.status).toBe("check");
    expect(r.summary).toContain("기준에 맞아요");
    expect(r.detail).toContain("가족관계증명서");
    expect(r.detail).toContain("1388");
    expect(r.request).toBeUndefined();
  });

  it("하루 7시간은 괜찮고, 7시간 초과~8시간은 합의 확인, 8시간 초과는 기준과 달라요", () => {
    expect(minor({ schedule: days(["토"], "09:00", "16:30", 30) }).summary).toContain("기준에 맞아요"); // 7시간
    expect(minor({ schedule: days(["토"], "09:00", "17:00", 30) }).status).toBe("check"); // 7시간 30분
    expect(minor({ schedule: days(["토"], "09:00", "17:30", 30) }).status).toBe("check"); // 8시간
    const over = minor({ schedule: days(["토"], "09:00", "18:00", 30) }); // 8시간 30분
    expect(over.status).toBe("problem");
    expect(over.detail).toContain("토요일은 8시간 30분");
    expect(over.request).toContain("18세 미만");
  });

  it("주 35시간 초과~40시간은 합의 확인, 40시간 초과는 기준과 달라요", () => {
    const six = (end: string) => days(["월", "화", "수", "목", "금", "토"], "10:00", end, 0);
    expect(minor({ schedule: six("15:50") }).summary).toContain("기준에 맞아요"); // 주 35시간
    expect(minor({ schedule: six("16:30") }).status).toBe("check"); // 주 39시간
    expect(minor({ schedule: six("17:00") }).status).toBe("problem"); // 주 42시간 (하루 7시간)
  });

  it("스케줄 근무면 입력한 주 근로시간으로 본다", () => {
    const flexible = { schedule_fixed: false, schedule: [] };
    expect(minor(flexible, 35).summary).toContain("기준에 맞아요");
    expect(minor(flexible, 38).status).toBe("check");
    expect(minor(flexible, 41).status).toBe("problem");
  });

  it("근무 시간을 모르면 모른다고 말한다", () => {
    const r = minor({ schedule: [] });
    expect(r.status).toBe("check");
    expect(r.summary).toContain("확인하지 못했어요");
  });

  it("오후 10시~오전 6시에 걸친 근무는 인가 확인이 필요해요", () => {
    const r = minor({ schedule: days(["금"], "18:00", "22:30", 30) });
    expect(r.status).toBe("check");
    expect(r.summary).toContain("밤 10시");
    expect(r.detail).toContain("금요일 18:00~22:30");
  });

  it("금액을 점검하지 않는 계약이어도 18세 미만 기준은 본다", () => {
    const { results } = checkContract({
      contract: contract({ wage: { type: "other", amount: 500_000, weekly_holiday_pay: null } }),
      minor: true,
      today: TODAY,
    });
    expect(results.map((r) => r.id).sort()).toEqual(["R4", "R5", "R7"]);
  });

  it("야간 시간과 겹치는지 경계값까지 계산한다", () => {
    const at = (start: string, end: string) => worksAtNight({ day: "월", start, end, break_minutes: 0 });
    expect(at("14:00", "22:00")).toBe(false); // 10시 정각에 끝남
    expect(at("06:00", "12:00")).toBe(false); // 6시 정각에 시작
    expect(at("14:00", "22:01")).toBe(true);
    expect(at("05:30", "09:00")).toBe(true); // 새벽
    expect(at("23:00", "02:00")).toBe(true); // 자정을 넘김
    expect(at("20:00", "07:00")).toBe(true);
    expect(at(null as unknown as string, "07:00")).toBe(false);
  });

  it("checkMinor는 주 근로시간을 따로 받는다", () => {
    expect(checkMinor(contract({ schedule: [] }), 36 * 60).status).toBe("check");
  });

  it("시간을 못 읽은 근무일이 있으면 기준에 맞다고만 하지 않는다", () => {
    const r = minor({
      schedule: [...days(["월"], "10:00", "15:30", 30), { day: "화", start: null, end: null, break_minutes: null }],
    });
    expect(r.status).toBe("check");
    expect(r.summary).toContain("확인하지 못한");
    expect(r.detail).toContain("화요일은 근무 시간을 몰라");
    expect(r.detail).toContain("월요일은 하루 7시간 안");
    expect(r.detail).not.toContain("하루 7시간, 일주일 35시간 안에서 일하고");
  });

  it("주 근로시간만 알면 하루 시간과 밤 근무는 확인하지 못했다고 말한다", () => {
    const r = minor({ schedule_fixed: false, schedule: [] }, 20);
    expect(r.summary).toContain("확인하지 못한");
    expect(r.detail).toContain("일주일 35시간 안");
    expect(r.detail).toContain("밤 10시~오전 6시에 일하는지는 확인하지 못했어요");
    expect(r.detail).not.toContain("근무도 없어요");
  });

  it("못 읽은 날이 있어도 읽은 날의 초과는 그대로 알린다", () => {
    const r = minor({
      schedule: [...days(["토"], "09:00", "18:00", 30), { day: "일", start: null, end: null, break_minutes: null }],
    });
    expect(r.status).toBe("problem");
    expect(r.detail).toContain("토요일은 8시간 30분");
    expect(r.detail).toContain("일요일은 근무 시간을 몰라");
  });
});

describe("판정 기준 버전 (ruleset)", () => {
  it("결과마다 기준 버전과 이번에 쓴 규칙을 함께 돌려준다", async () => {
    const { RULES_VERSION } = await import("./version");
    const { ruleset, results } = checkContract({ contract: contract(), minor: true, today: TODAY });
    expect(ruleset.version).toBe(RULES_VERSION);
    expect(ruleset.applied).toEqual(["R1", "R2", "R3", "R4", "R5", "R7"]);
    expect(ruleset.applied).toEqual(results.map((r) => r.id).sort());
    expect(ruleset.minWageYears).toEqual({ from: 2015, to: 2027 });
    expect(ruleset.lawsCheckedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(ruleset.consultedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("금액을 점검하지 않는 계약은 판정한 규칙만 담는다", () => {
    const { ruleset } = checkContract({
      contract: contract({ wage: { type: "other", amount: 500_000, weekly_holiday_pay: null } }),
      today: TODAY,
    });
    expect(ruleset.applied).toEqual(["R4", "R5"]);
  });

  // 규칙 파일을 고치고 버전 올리는 걸 잊으면 여기서 실패한다.
  // 실패하면: rules/version.ts의 RULES_VERSION을 올리고, RULES_FINGERPRINT를 아래 메시지의 값으로 바꾼다.
  it("규칙 파일이 바뀌면 RULES_VERSION도 올린다", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const { createHash } = await import("node:crypto");
    const { dirname } = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const { RULES_FINGERPRINT, RULES_VERSION } = await import("./version");
    const dir = dirname(fileURLToPath(import.meta.url));
    const hash = createHash("sha256");
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".ts") && !n.endsWith(".test.ts") && n !== "version.ts").sort()) {
      hash.update(name).update(readFileSync(`${dir}/${name}`, "utf8").replace(/\r\n/g, "\n"));
    }
    const fingerprint = `${RULES_VERSION}:${hash.digest("hex").slice(0, 16)}`;
    expect(RULES_FINGERPRINT, `규칙 파일이 바뀌었어요. RULES_VERSION을 올린 뒤 RULES_FINGERPRINT를 "${fingerprint}"로 바꿔 주세요.`).toBe(fingerprint);
  });
});

describe("법적 근거 페이지와 결과 카드의 조문이 같다", () => {
  it("판정에 쓰는 조문은 모두 결과 카드 근거(BASIS, 월급·일급은 BASIS_CONVERTED)에 나온다", async () => {
    const { LEGAL_SOURCES } = await import("./legal-sources");
    const { BASIS, BASIS_CONVERTED } = await import("./standards");
    const converted: Partial<Record<string, string>> = BASIS_CONVERTED;
    for (const source of LEGAL_SOURCES) {
      for (const a of source.articles.filter((x) => !x.reference)) {
        for (const r of a.rules) expect(`${BASIS[r]} ${converted[r] ?? ""}`, `${r}에 ${source.name} ${a.jo}`).toContain(a.jo);
      }
    }
  });

  it("모든 점검에 근거 조문이 하나 이상 있다", async () => {
    const { LEGAL_SOURCES } = await import("./legal-sources");
    const used = new Set(LEGAL_SOURCES.flatMap((s) => s.articles.filter((a) => !a.reference).flatMap((a) => a.rules)));
    expect([...used].sort()).toEqual(["R1", "R2", "R3", "R4", "R5", "R7"]);
  });
});

// 월급·일급 계약. 시간당 금액으로 바꿔서 시급과 같은 기준으로 본다 (rules/wage-basis.ts).
// 수당이 따로 없고(other_pay: false) 연장근로수당도 포함돼 있지 않다고(overtime_included: false) 확인된 계약을 기본으로 둔다.
const FULL_TIME = days(["월", "화", "수", "목", "금"], "09:00", "18:00", 60); // 하루 8시간, 주 40시간
const YEAR_2026 = period("2026-01-01", "2026-12-31");

function monthly(amount: number | null, extra: Partial<ContractExtraction["wage"]> = {}) {
  return {
    wage: { type: "monthly" as const, amount, weekly_holiday_pay: null, other_pay: false, overtime_included: false, ...extra },
  };
}

function daily(amount: number | null, extra: Partial<ContractExtraction["wage"]> = {}) {
  return {
    wage: {
      type: "daily" as const,
      amount,
      weekly_holiday_pay: "separate" as const,
      other_pay: false,
      overtime_included: false,
      ...extra,
    },
  };
}

describe("한 달 기준 시간 (최저임금법 시행령 제5조 제1항 제3호)", () => {
  it("주 40시간이면 주휴 8시간을 더해 208.57…시간, 올리면 209시간", () => {
    const h = monthlyBaseHours(40 * 60);
    expect(h.exact).toBeCloseTo(208.571, 3);
    expect(h.rounded).toBe(209);
    expect(h.holidayMinutes).toBe(8 * 60);
  });

  it("주 20시간이면 주휴 4시간을 더해 105시간", () => {
    const h = monthlyBaseHours(20 * 60);
    expect(h.exact).toBeCloseTo(104.286, 3);
    expect(h.rounded).toBe(105);
  });

  it("주 15시간 미만이면 주휴시간을 더하지 않는다", () => {
    expect(monthlyBaseHours(14 * 60).holidayMinutes).toBe(0);
    expect(monthlyBaseHours(14 * 60).rounded).toBe(61);
    expect(monthlyBaseHours(15 * 60).holidayMinutes).toBe(3 * 60);
  });

  it("주 40시간을 넘는 시간은 세지 않는다 (넘는 시간은 연장근로다)", () => {
    expect(monthlyBaseHours(45 * 60).rounded).toBe(209);
  });
});

describe("R1 최저임금: 월급", () => {
  const r1 = (overrides: Partial<ContractExtraction>, weeklyMinutes: number | null = 40 * 60) =>
    checkMinWage(contract({ ...YEAR_2026, schedule: FULL_TIME, ...overrides }), TODAY, weeklyMinutes);

  it("주 40시간, 2,156,880원(10,320원 × 209시간) → 문제 없음", () => {
    const r = r1(monthly(2_156_880));
    expect(r.status).toBe("ok");
    expect(r.summary).toContain("시간당 10,320원");
    expect(r.detail).toContain("209시간");
    expect(r.basis).toContain("시행령 제5조");
  });

  it("주 40시간, 2,000,000원 → 문제 있음, 한 달 부족액 156,880원", () => {
    const r = r1(monthly(2_000_000));
    expect(r.status).toBe("problem");
    expect(r.summary).toContain("9,569원");
    expect(r.detail).toContain("2,156,880원 이상");
    expect(r.amount).toEqual({ label: "한 달에 부족한 금액", value: 156_880 });
  });

  // 법의 계산은 소수점까지 하는 것이고 올려서 계산해도 된다 (1350 상담, 2026-12-08)
  it("209시간으로는 모자라도 소수점까지(208.57시간) 계산해 최저시급 이상이면 문제 없음", () => {
    expect(r1(monthly(2_156_879)).status).toBe("ok");
    const r = r1(monthly(2_153_000));
    expect(r.status).toBe("ok");
    expect(r.summary).toContain("시간당 10,322원"); // 2,153,000 ÷ 208.57…
    expect(r.detail).toContain("209시간으로 나누면 시간당 10,301원");
    expect(r.detail).toContain("약 208.57시간으로 나누면 시간당 10,322원");
    expect(r1(monthly(2_152_458)).status).toBe("ok"); // 10,320원 × 208.57…시간 = 2,152,457.1원
  });

  it("소수점까지 계산해도 최저시급보다 낮으면 문제 있음, 금액은 209시간 기준으로 보여 준다", () => {
    expect(r1(monthly(2_152_457)).status).toBe("problem");
    const r = r1(monthly(2_152_000));
    expect(r.status).toBe("problem");
    expect(r.detail).toContain("2,156,880원 이상");
    expect(r.detail).not.toContain("208.57");
  });

  it("단시간 근로자도 소수점까지 계산한다 (주 20시간: 105시간이 아니라 104.29시간)", () => {
    const r = r1(monthly(1_080_000), 20 * 60); // 105시간이면 10,285원, 104.29시간이면 10,356원
    expect(r.status).toBe("ok");
    expect(r.detail).toContain("약 104.29시간");
    expect(r1(monthly(1_076_000), 20 * 60).status).toBe("problem"); // 104.29시간으로 나눠도 10,317원
  });

  it("다음 해 최저시급도 소수점까지 계산한 값으로 본다", () => {
    const until2027 = period("2026-01-01", "2027-12-31");
    // 2027년 최저시급 10,700원: 209시간이면 10,684원, 208.57시간이면 10,706원
    expect(r1({ ...monthly(2_233_000), ...until2027 }).status).toBe("ok");
    const short = r1({ ...monthly(2_230_000), ...until2027 }); // 208.57시간으로 나눠도 10,691원
    expect(short.status).toBe("check");
    expect(short.summary).toContain("2027년 1월 1일부터는");
  });

  it("수당이 따로 적혀 있으면 낮게 나와도 문제 있음이라고 하지 않는다", () => {
    const r = r1(monthly(2_000_000, { other_pay: true }));
    expect(r.status).toBe("check");
    expect(r.detail).toContain("수당까지 더하면");
    expect(r.amount).toBeUndefined();
  });

  it("수당이 따로 있는지 모르면(예전에 저장한 계약 포함) 낮게 나와도 확인 필요", () => {
    expect(r1(monthly(2_000_000, { other_pay: null })).status).toBe("check");
    const saved = r1({ wage: { type: "monthly", amount: 2_000_000, weekly_holiday_pay: null } });
    expect(saved.status).toBe("check");
    expect(saved.detail).toContain("확인되지 않았어요");
  });

  it("주휴수당을 월급과 따로 준다고 적혀 있으면 낮게 나와도 확인 필요", () => {
    expect(r1(monthly(2_000_000, { weekly_holiday_pay: "separate" })).status).toBe("check");
  });

  it("연장근로수당이 포함된 금액이면 넘어도 문제 없음이라고 하지 않는다", () => {
    const r = r1(monthly(2_500_000, { overtime_included: true }));
    expect(r.status).toBe("check");
    expect(r.detail).toContain("연장·야간·휴일근로수당");
  });

  it("연장근로수당이 포함됐는데도 낮으면 문제 있음 (빼면 더 낮아진다)", () => {
    const r = r1(monthly(2_000_000, { overtime_included: true }));
    expect(r.status).toBe("problem");
    expect(r.detail).toContain("연장·야간·휴일근로수당");
  });

  it("주 40시간을 넘기는 일정이면 넘어도 확인 필요", () => {
    const long = days(["월", "화", "수", "목", "금"], "09:00", "19:00", 60); // 하루 9시간, 주 45시간
    const r = r1({ ...monthly(2_300_000), schedule: long }, 45 * 60);
    expect(r.status).toBe("check");
    expect(r.detail).toContain("40시간까지만 세고");
    expect(r1({ ...monthly(2_000_000), schedule: long }, 45 * 60).status).toBe("problem");
  });

  it("주 20시간이면 105시간으로 나눈다", () => {
    const part = days(["월", "화", "수", "목", "금"], "10:00", "14:30", 30);
    expect(r1({ ...monthly(1_083_600), schedule: part }, 20 * 60).status).toBe("ok"); // 10,320 × 105
    const low = r1({ ...monthly(1_000_000), schedule: part }, 20 * 60);
    expect(low.status).toBe("problem");
    expect(low.detail).toContain("주휴시간 4시간");
    expect(low.amount?.value).toBe(83_600);
  });

  it("주 15시간 미만이면 주휴시간 없이 나눈다", () => {
    const short = days(["월", "수"], "10:00", "17:30", 30); // 주 14시간
    const r = r1({ ...monthly(629_520), schedule: short }, 14 * 60); // 10,320 × 61
    expect(r.status).toBe("ok");
    expect(r.detail).toContain("주휴시간은 더하지 않아요");
  });

  it("근무 시간을 모르면 확인 필요", () => {
    const r = r1({ ...monthly(2_000_000), schedule: [] }, null);
    expect(r.status).toBe("check");
    expect(r.summary).toContain("근무 시간을 몰라");
  });

  it("월급을 못 읽었으면 확인 필요", () => {
    expect(r1(monthly(null)).summary).toBe("월급을 확인할 수 없어요.");
  });

  it("2018년 이전에 시작한 계약은 환산 기준이 달라서 점검하지 않는다", () => {
    const r = r1({ ...monthly(1_500_000), ...period("2018-03-01", null, true) });
    expect(r.status).toBe("check");
    expect(r.summary).toContain("2018년 이전");
  });

  it("계약이 다음 해까지 이어지면 다음 해 최저시급으로 필요한 월급을 알려준다", () => {
    const r = r1({ ...monthly(2_156_880), ...period("2026-07-01", "2027-06-30") });
    expect(r.status).toBe("check");
    expect(r.summary).toContain("2027년 1월 1일부터는 월급이 2,236,300원 이상"); // 10,700 × 209
    expect(r.amount).toEqual({ label: "2027년부터 한 달에 올라야 할 금액", value: 79_420 });
  });

  it("시작일을 모르면 올해 기준으로 봤다고 밝힌다", () => {
    const r = r1({ ...monthly(2_156_880), ...period(null, "2026-12-31") });
    expect(r.premise).toContain("올해(2026년)");
    expect(r.detail.startsWith(r.premise!)).toBe(true);
  });
});

describe("R1 최저임금: 일급", () => {
  const r1 = (overrides: Partial<ContractExtraction>) =>
    checkMinWage(contract({ ...YEAR_2026, schedule: FULL_TIME, ...overrides }), TODAY, null);

  it("하루 8시간, 82,560원(10,320원 × 8시간) → 문제 없음", () => {
    const r = r1(daily(82_560));
    expect(r.status).toBe("ok");
    expect(r.summary).toContain("시간당 10,320원");
  });

  it("하루 8시간, 80,000원 → 문제 있음, 하루 부족액 2,560원", () => {
    const r = r1(daily(80_000));
    expect(r.status).toBe("problem");
    expect(r.summary).toContain("10,000원");
    expect(r.amount).toEqual({ label: "하루에 부족한 금액", value: 2_560 });
  });

  it("근무일마다 시간이 다르면 가장 긴 날을 기준으로 본다", () => {
    const mixed = [...days(["월"], "09:00", "18:00", 60), ...days(["토"], "10:00", "16:30", 30)]; // 8시간, 6시간
    const r = r1({ ...daily(70_000), schedule: mixed });
    expect(r.status).toBe("problem");
    expect(r.detail).toContain("근무 시간이 가장 긴 월요일의 8시간");
  });

  it("하루 8시간을 넘겨 일하면 8시간으로 나누고, 넘어도 확인 필요", () => {
    const long = days(["토", "일"], "09:00", "20:00", 60); // 하루 10시간
    const over = r1({ ...daily(100_000), schedule: long }); // ÷ 8 = 12,500원
    expect(over.status).toBe("check");
    expect(over.detail).toContain("10시간 가운데 8시간");
    expect(r1({ ...daily(80_000), schedule: long }).status).toBe("problem"); // ÷ 8 = 10,000원
  });

  it("요일 없이 하루 근로시간만 적힌 계약은 그 시간으로 나눈다", () => {
    const r = r1({ ...daily(80_000), schedule: [], daily_work_hours: 8 });
    expect(r.status).toBe("problem");
    expect(r1({ ...daily(80_000), schedule: [], daily_work_hours: 7.5 }).status).toBe("ok"); // 10,666원
  });

  it("하루 근로시간을 모르면 확인 필요", () => {
    const r = r1({ ...daily(80_000), schedule: [] });
    expect(r.status).toBe("check");
    expect(r.summary).toContain("하루 근무 시간을 몰라");
  });

  it("시간을 못 읽은 근무일이 있으면 넘어도 문제 없음이라고 하지 않는다", () => {
    const partial = [
      ...days(["월"], "09:00", "18:00", 60),
      { day: "화" as const, start: null, end: null, break_minutes: null },
    ];
    expect(r1({ ...daily(90_000), schedule: partial }).status).toBe("check");
    expect(r1({ ...daily(80_000), schedule: partial }).status).toBe("problem");
  });
});

describe("R2 수습 기간 급여: 월급·일급", () => {
  const r2 = (overrides: Partial<ContractExtraction>) =>
    checkProbation(contract({ ...YEAR_2026, schedule: FULL_TIME, ...probation(3, 0.9), ...overrides }), TODAY, 40 * 60);

  it("줄여도 시간당 금액이 최저시급 이상이면 문제 없음", () => {
    const r = r2(monthly(2_400_000)); // 11,483원 × 90% = 10,334원
    expect(r.status).toBe("ok");
    expect(r.summary).toContain("시간당 금액 10,334원");
  });

  it("90% 안에서 줄이면 단순노무 안내만 남아 확인 필요", () => {
    const r = r2(monthly(2_200_000)); // 10,526원 × 90% = 9,473원 (90% 기준 9,288원 이상)
    expect(r.status).toBe("check");
    expect(r.summary).toContain("월급을 90%로 줄여요");
    expect(r.detail).toContain("9,473원");
  });

  it("90%보다 더 줄이면 문제 있음", () => {
    const r = r2({ ...monthly(2_156_880), ...probation(3, 0.8) }); // 10,320원 × 80% = 8,256원
    expect(r.status).toBe("problem");
    expect(r.summary).toContain("시간당 금액 8,256원");
  });

  it("계약기간이 1년 미만이면 문제 있음", () => {
    const r = r2({ ...monthly(2_200_000), ...period("2026-01-01", "2026-06-30") });
    expect(r.status).toBe("problem");
    expect(r.summary).toContain("1년 미만");
  });

  it("수당이 따로 있으면 낮게 나와도 확인 필요", () => {
    const r = r2({ ...monthly(2_156_880, { other_pay: true }), ...probation(3, 0.8) });
    expect(r.status).toBe("check");
    expect(r.amount).toBeUndefined();
  });

  it("연장근로수당이 포함된 금액이면 넘어도 확인 필요", () => {
    expect(r2(monthly(2_400_000, { overtime_included: true })).status).toBe("check");
  });

  it("일급도 시간당 금액으로 본다", () => {
    const r = r2({ ...daily(82_560), ...probation(3, 0.8) }); // 10,320원 × 80%
    expect(r.status).toBe("problem");
    expect(r.detail).toContain("일급을 80%로 줄이는 계약");
  });

  it("근무 시간을 몰라 계산하지 못하면 확인 필요", () => {
    const r = checkProbation(
      contract({ ...YEAR_2026, ...monthly(2_200_000), ...probation(3, 0.9), schedule: [] }),
      TODAY,
      null,
    );
    expect(r.status).toBe("check");
    expect(r.summary).toContain("계산하지 못했어요");
  });
});

describe("R2 수습 기간 급여: 월급의 한 달 기준 시간 소수점", () => {
  const r2 = (amount: number) =>
    checkProbation(contract({ ...YEAR_2026, schedule: FULL_TIME, ...probation(3, 0.9), ...monthly(amount) }), TODAY, 40 * 60);

  it("줄인 금액이 209시간으로는 최저시급에 모자라도 소수점까지 계산해 넘으면 문제 없음", () => {
    const r = r2(2_393_000); // 90%는 2,153,700원: 209시간이면 10,304원, 208.57시간이면 10,325원
    expect(r.status).toBe("ok");
    expect(r.summary).toContain("시간당 금액 10,325원");
    expect(r.detail).toContain("약 208.57시간");
  });

  it("줄인 금액이 소수점까지 계산해 최저시급의 90% 이상이면 90% 미만이라고 하지 않는다", () => {
    const r = r2(2_153_000); // 90%는 1,937,700원: 209시간이면 9,271원, 208.57시간이면 9,290원 (90% 기준 9,288원)
    expect(r.status).toBe("check");
    expect(r.summary).toContain("월급을 90%로 줄여요");
    expect(r.detail).toContain("9,290원");
  });

  it("소수점까지 계산해도 90%보다 낮으면 문제 있음", () => {
    expect(r2(2_150_000).status).toBe("problem"); // 1,935,000원 ÷ 208.57시간 = 9,277원
  });
});

// 주휴수당은 근로관계가 일주일(7일) 이상 이어질 때 생긴다 (1350 상담, 2026-12-08)
describe("R3 주휴수당: 계약기간이 일주일이 안 되는 계약", () => {
  const ONE_DAY = period("2026-12-10", "2026-12-10");
  const r3 = (overrides: Partial<ContractExtraction>, weeklyMinutes: number | null = 40 * 60) =>
    checkWeeklyHoliday(contract({ schedule: FULL_TIME, ...overrides }), weeklyMinutes, TODAY);

  it("하루 계약에 주휴수당이 없다고 적혀 있어도 문제 있음이라고 하지 않는다", () => {
    const r = r3({ ...ONE_DAY, ...wage(10_320, "none") });
    expect(r.status).toBe("check");
    expect(r.summary).toContain("계약기간이 1일");
    expect(r.detail).toContain("일주일 이상 계속 일하고");
    expect(r.amount).toBeUndefined();
  });

  it("6일 계약은 확인 필요, 7일 계약은 보통 계약처럼 본다", () => {
    expect(r3({ ...period("2026-12-07", "2026-12-12"), ...wage(10_320, "none") }).status).toBe("check");
    const week = r3({ ...period("2026-12-07", "2026-12-13"), ...wage(10_320, "none") });
    expect(week.status).toBe("problem");
    expect(week.summary).toContain("주휴수당이 없다고 적혀 있어요");
  });

  it("주휴수당 언급이 없는 하루 계약도 계속 일할 때만 생긴다고 알린다", () => {
    const r = r3({ ...ONE_DAY, ...wage(10_320, null) });
    expect(r.status).toBe("check");
    expect(r.summary).toContain("계속 일할 때만");
  });

  it("근무 시간을 몰라도 계약기간이 짧으면 그 이유를 먼저 알린다", () => {
    const r = r3({ ...ONE_DAY, ...wage(10_320, "none"), schedule: [] }, null);
    expect(r.status).toBe("check");
    expect(r.summary).toContain("계약기간이 1일");
  });

  it("따로 준다고 적혀 있거나 주 15시간 미만이면 그대로 문제 없음", () => {
    expect(r3({ ...ONE_DAY, ...wage(10_320, "separate") }).status).toBe("ok");
    const few = r3({ ...ONE_DAY, ...wage(10_320, "none") }, 8 * 60);
    expect(few.status).toBe("ok");
    expect(few.summary).toContain("대상이 아니에요");
  });

  it("일용직 일급 계약도 같다", () => {
    const r = r3({ ...ONE_DAY, ...daily(100_000, { weekly_holiday_pay: "none" }), schedule: [], daily_work_hours: 8 }, 24 * 60);
    expect(r.status).toBe("check");
    expect(r.summary).toContain("계약기간이 1일");
  });

  it("기간을 정하지 않았거나 끝나는 날을 모르면 계속 일하는 계약으로 본다", () => {
    expect(r3({ ...period("2026-12-10", null), ...wage(10_320, "none") }).status).toBe("problem");
    expect(r3({ ...period("2026-12-10", null, true), ...wage(10_320, "none") }).status).toBe("problem");
  });
});

describe("1350 상담 기록", () => {
  it("판정 기준 정보에는 가장 최근 상담일이 들어간다", async () => {
    const { CONSULTATIONS, CONSULTATION_DATES } = await import("./legal-sources");
    const { ruleset } = checkContract({ contract: contract(), today: TODAY });
    expect(ruleset.consultedOn).toBe("2026-12-08");
    expect(CONSULTATION_DATES).toEqual(["2026년 11월 3일", "2026년 12월 8일"]);
    for (const c of CONSULTATIONS) expect(c.on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("R3 주휴수당: 월급·일급", () => {
  const r3 = (overrides: Partial<ContractExtraction>, weeklyMinutes: number | null = 40 * 60) =>
    checkWeeklyHoliday(contract({ ...YEAR_2026, schedule: FULL_TIME, ...overrides }), weeklyMinutes, TODAY);

  it("월급은 주휴수당이 들어 있다고 보고 계산했다고 알린다", () => {
    const r = r3(monthly(2_156_880));
    expect(r.status).toBe("ok");
    expect(r.summary).toContain("월급에 들어 있다고 보고");
    expect(r.amount).toBeUndefined();
  });

  it("월급인데 주휴수당이 없다고 적혀 있으면 확인 필요", () => {
    expect(r3(monthly(2_156_880, { weekly_holiday_pay: "none" })).status).toBe("check");
  });

  it("월급도 주 15시간 미만이면 대상이 아니다", () => {
    expect(r3(monthly(600_000), 14 * 60).summary).toContain("대상이 아니에요");
  });

  it("일급은 시간당 금액으로 1주 주휴수당을 계산한다", () => {
    const r = r3(daily(90_000)); // 11,250원 × 8시간
    expect(r.status).toBe("ok");
    expect(r.amount?.value).toBe(90_000);
  });

  it("일급인데 주휴수당이 없다고 적혀 있으면 문제 있음", () => {
    expect(r3(daily(90_000, { weekly_holiday_pay: "none" })).status).toBe("problem");
  });

  it("'일급에 포함'은 시간당 금액이 최저시급 × 1.2 이상이어야 한다", () => {
    expect(r3(daily(100_000, { weekly_holiday_pay: "included" })).status).toBe("ok"); // 12,500원 ≥ 12,384원
    const low = r3(daily(90_000, { weekly_holiday_pay: "included" })); // 11,250원
    expect(low.status).toBe("check");
    expect(low.summary).toContain("일급에 포함");
    expect(low.amount?.value).toBe(1_134);
  });

  it("근무일마다 시간이 다른 일급은 주휴수당 금액을 계산하지 않는다", () => {
    const mixed = [...days(["월", "화"], "09:00", "18:00", 60), ...days(["토"], "10:00", "16:30", 30)]; // 주 22시간
    const r = r3({ ...daily(90_000), schedule: mixed }, 22 * 60);
    expect(r.status).toBe("ok");
    expect(r.amount).toBeUndefined();
  });
});

describe("checkContract: 월급·일급", () => {
  it("월급 계약도 R1~R5를 모두 판정하고 안내문은 없다", () => {
    const { results, notice, ruleset } = checkContract({
      contract: contract({ ...YEAR_2026, ...monthly(2_156_880), schedule: FULL_TIME }),
      today: TODAY,
    });
    expect(ruleset.applied).toEqual(["R1", "R2", "R3", "R4", "R5"]);
    expect(notice).toBeUndefined();
    expect(results.every((r) => r.status === "ok")).toBe(true);
  });

  it("예전에 저장한 월급 계약(새 값이 없음)은 넘어도 낮아도 단정하지 않는다", () => {
    const saved = (amount: number) =>
      checkContract({
        contract: contract({
          ...YEAR_2026,
          wage: { type: "monthly", amount, weekly_holiday_pay: null },
          schedule: FULL_TIME,
        }),
        today: TODAY,
      }).results.find((r) => r.id === "R1")!;
    expect(saved(2_000_000).status).toBe("check");
    expect(saved(2_500_000).status).toBe("check");
  });

  it("스케줄 근무인 월급 계약은 입력한 주 근로시간으로 계산한다", () => {
    const { results } = checkContract({
      contract: contract({ ...YEAR_2026, ...monthly(1_000_000), schedule_fixed: false, schedule: [] }),
      weeklyHours: 20,
      today: TODAY,
    });
    const r1 = results.find((r) => r.id === "R1")!;
    expect(r1.status).toBe("problem");
    expect(r1.detail).toContain("105시간");
  });

  it("문제 있는 월급·일급 계약에는 형태에 맞는 요청 문장을 붙인다", () => {
    const request = (wage: Partial<ContractExtraction>) =>
      checkContract({ contract: contract({ ...YEAR_2026, schedule: FULL_TIME, ...wage }), today: TODAY }).results.find(
        (r) => r.id === "R1",
      )!.request;
    expect(request(monthly(2_000_000))).toContain("월급을 시간당으로");
    expect(request(daily(80_000))).toContain("일급을 시간당으로");
  });

  it("AI 설명은 계산 과정에 나온 숫자(209시간, 시간당 금액)를 쓸 수 있다", async () => {
    const { usesOnlyKnownNumbers } = await import("../lib/explain");
    const r1 = checkMinWage(contract({ ...YEAR_2026, ...monthly(2_000_000), schedule: FULL_TIME }), TODAY, 40 * 60);
    expect(usesOnlyKnownNumbers("월급을 209시간으로 나누면 시간당 9,569원이라 최저시급 10,320원보다 낮아요.", r1)).toBe(true);
    expect(usesOnlyKnownNumbers("월급을 174시간으로 나누면 돼요.", r1)).toBe(false);
  });

  it("금액을 점검하지 않는 형태(기타, 모름)는 시간당 금액을 구하지 않는다", () => {
    const other = contract({ wage: { type: "other", amount: 500_000, weekly_holiday_pay: null } });
    const unknown = contract({ wage: { type: null, amount: 500_000, weekly_holiday_pay: null } });
    expect(wageBasisOf(other, 40 * 60, TODAY)).toBeNull();
    expect(wageBasisOf(unknown, 40 * 60, TODAY)).toBeNull();
  });
});

// 일용직처럼 근무 요일 없이 "09:00~18:00, 휴게 12:00~13:00"만 적힌 계약
describe("요일 없이 적힌 하루 근무 (일용직 등)", () => {
  const dayLabor = (times: Partial<NonNullable<ContractExtraction["daily_schedule"]>> | null, extra: Partial<ContractExtraction> = {}) =>
    contract({
      schedule: [],
      schedule_fixed: false,
      daily_schedule: times && { start: "09:00", end: "18:00", break_minutes: 60, ...times },
      ...extra,
    });

  it("시각이 있으면 시각으로 하루 근로시간을 계산하고, 없으면 적힌 하루 근로시간을 쓴다", () => {
    expect(dailyWorkOf(dayLabor({}))?.workMinutes).toBe(8 * 60);
    expect(dailyWorkOf(dayLabor({}, { daily_work_hours: 7 }))?.workMinutes).toBe(8 * 60);
    const hoursOnly = dailyWorkOf(dayLabor({ start: null, end: null }, { daily_work_hours: 8 }));
    expect(hoursOnly).toEqual({ times: null, workMinutes: 8 * 60, breakMinutes: 60, impossible: false });
    expect(dailyWorkOf(dayLabor(null))).toBeNull();
    expect(dailyWorkOf(dayLabor(null, { daily_work_hours: 8 }))?.workMinutes).toBe(8 * 60);
  });

  it("요일별 일정이 있으면 하루 근무 시각은 보지 않는다", () => {
    expect(dailyWorkOf(dayLabor({}, { schedule: days(["월"], "09:00", "13:00", 0) }))).toBeNull();
  });

  describe("휴게시간", () => {
    it("8시간에 휴게 60분 → 문제 없음", () => {
      const r = checkBreak(dayLabor({}));
      expect(r.status).toBe("ok");
      expect(r.detail).toContain("하루 8시간 일하는데 휴게 60분");
    });

    it("휴게가 적혀 있지 않으면 확인 필요, 사장님께 보낼 문장도 준다", () => {
      const r = checkBreak(dayLabor({ break_minutes: null }));
      expect(r.status).toBe("check");
      expect(r.summary).toBe("휴게시간이 적혀 있지 않아요.");
      expect(r.detail).toContain("하루 9시간 일하는데");
      expect(r.request).toBeDefined();
    });

    it("휴게가 짧으면 문제 있음", () => {
      const r = checkBreak(dayLabor({ break_minutes: 30 }));
      expect(r.status).toBe("problem");
      expect(r.detail).toContain("휴게가 30분이에요(60분 필요)");
    });

    it("딱 4시간에 휴게가 짧으면 본인 요청 여부를 확인", () => {
      const r = checkBreak(dayLabor({ start: "09:00", end: "13:00", break_minutes: 0 }));
      expect(r.status).toBe("check");
      expect(r.premise).toContain("2026년 12월 10일");
    });

    it("4시간 미만이면 휴게가 없어도 문제 없음", () => {
      expect(checkBreak(dayLabor({ start: "09:00", end: "12:00", break_minutes: null })).status).toBe("ok");
    });

    it("시각 없이 하루 근로시간과 휴게만 적혀 있어도 판정한다", () => {
      const r = checkBreak(dayLabor({ start: null, end: null, break_minutes: 60 }, { daily_work_hours: 8 }));
      expect(r.status).toBe("ok");
    });

    it("휴게만 적혀 있고 근무 시간을 모르면 확인 필요", () => {
      const r = checkBreak(dayLabor({ start: null, end: null, break_minutes: 60 }));
      expect(r.status).toBe("check");
      expect(r.summary).toContain("근무 시간이 적혀 있지 않아");
    });
  });

  describe("필수 기재사항", () => {
    it("근무 시각과 휴게가 적혀 있으면 빠진 항목이 아니고, 요일이 없다는 안내만 붙인다", () => {
      const r = checkRequiredItems(dayLabor({}));
      expect(r.status).toBe("ok");
      expect(r.missing).toEqual([]);
      expect(r.detail).toContain("일하는 요일은 정해져 있지 않아요");
    });

    it("하루 근로시간만 적혀 있으면 휴게시간만 빠진 항목", () => {
      const r = checkRequiredItems(dayLabor(null, { daily_work_hours: 8 }));
      expect(r.missing).toEqual(["휴게시간"]);
    });

    it("근무 시간이 하나도 없으면 예전처럼 둘 다 빠진 항목", () => {
      expect(checkRequiredItems(dayLabor(null)).missing).toEqual(["근로일과 근로시간", "휴게시간"]);
    });

    it("요일별 일정이 있는 계약에는 요일 안내를 붙이지 않는다", () => {
      expect(checkRequiredItems(contract()).detail).not.toContain("일하는 요일은");
    });
  });

  describe("18세 미만", () => {
    it("하루 8시간이면 합의가 필요하다고 알리고, 시각이 있으니 밤 근무도 확인한다", () => {
      const r = checkMinor(dayLabor({}), null);
      expect(r.status).toBe("check");
      expect(r.detail).toContain("하루 8시간 일해요");
      expect(r.detail).not.toContain("요일별 근무 시간은 몰라서");
    });

    it("밤 10시 이후 근무를 찾는다", () => {
      const r = checkMinor(dayLabor({ start: "18:00", end: "23:00", break_minutes: 30 }), null);
      expect(r.summary).toContain("밤 10시 이후");
      expect(r.detail).toContain("18:00~23:00 근무가");
    });

    it("하루 7시간 안이면 확인한 범위를 알린다", () => {
      const r = checkMinor(dayLabor({ start: "10:00", end: "16:00", break_minutes: 30 }), null);
      expect(r.detail).toContain("하루 7시간 안에서 일하고, 밤 10시~오전 6시 근무도 없어요.");
      expect(r.detail).toContain("일주일 근무시간 합계도 확인하지 못했어요.");
    });

    it("시각 없이 하루 근로시간만 알면 밤 근무는 확인하지 못했다고 말한다", () => {
      const r = checkMinor(dayLabor(null, { daily_work_hours: 6 }), null);
      expect(r.detail).toContain("하루 7시간 안에서 일해요.");
      expect(r.detail).toContain("근무 시각은 몰라서 밤 10시~오전 6시에 일하는지는 확인하지 못했어요.");
    });
  });

  it("일급은 근무 시각으로 계산한 하루 근로시간으로 나눈다", () => {
    const c = dayLabor({ start: "09:00", end: "17:00" }, { ...daily(80_000), daily_work_hours: 8 }); // 7시간
    const found = wageBasisOf(c, null, TODAY);
    expect(found?.basis?.hours).toBe(7);
    expect(found?.basis?.perHour).toBeCloseTo(11_428.57, 1);
  });

  it("일용근로계약서 전체 점검: 휴게시간·필수 기재사항이 '안 보여요'로 나오지 않는다", () => {
    const c = dayLabor({}, { ...daily(100_000, { weekly_holiday_pay: "included" }), daily_work_hours: 8, ...period("2026-04-01", "2026-09-30") });
    const { results } = checkContract({ contract: c, today: TODAY });
    const status = Object.fromEntries(results.map((r) => [r.id, r.status]));
    expect(status).toMatchObject({ R1: "ok", R4: "ok", R5: "ok" });
  });
});

// D 묶음: "확인이 필요해요" 항목에 붙이는 묻는 문장 (docs/plan-sentences.md 4.1절 분류, 5.1절 문구)
describe("확인이 필요해요: 사장님께 묻는 문장", () => {
  const byId = (input: Parameters<typeof checkContract>[0]) =>
    Object.fromEntries(checkContract(input).results.map((r) => [r.id, r]));

  it("R1 시급: 계약기간 중에 최저시급이 오르면 오르는 해에 올려 주는지 묻는다", () => {
    const r = checkMinWage(contract({ ...period("2025-03-01", "2026-06-30"), ...wage(10_030) }), TODAY);
    expect(r.status).toBe("check");
    expect(r.summary).toContain("2026년 1월 1일부터");
    expect(r.request).toBe(ASK.raisePlanned("시급", 2026));
  });

  it("R1 시급: 끝나는 날이 없고 이미 올랐으면 지금도 일하고 있다는 전제로 말한다", () => {
    const r = checkMinWage(contract({ ...period("2024-03-01", null), ...wage(9_860) }), TODAY);
    expect(r.summary).toContain("지금도 일하고 있다면");
    expect(r.request).toBe(ASK.raiseNow("시급"));
    expect(r.request).toContain("지금도 계속 일하고 있는데");
  });

  it("R1 시급: 끝나는 날이 없고 아직 오르기 전이면 오르는 해를 넣어 묻는다", () => {
    const r = checkMinWage(contract({ ...period("2025-03-01", null), ...wage(10_030) }), TODAY);
    expect(r.summary).toContain("2026년 1월 1일부터");
    expect(r.request).toBe(ASK.raisePlanned("시급", 2026));
  });

  it("R1 월급: 따로 받는 수당이 있어 계산만으로 낮게 나오면 임금 구성을 묻는다", () => {
    const r = checkMinWage(contract({ ...YEAR_2026, schedule: FULL_TIME, ...monthly(2_000_000, { other_pay: true }) }), TODAY, 40 * 60);
    expect(r.status).toBe("check");
    expect(r.request).toBe(ASK.wageMakeup("월급"));
  });

  it("R1 월급: 연장근로수당이 섞여 있어 확인이 더 필요하면 임금 구성을 묻는다", () => {
    const r = checkMinWage(
      contract({ ...YEAR_2026, schedule: FULL_TIME, ...monthly(2_300_000, { overtime_included: true }) }),
      TODAY,
      40 * 60,
    );
    expect(r.summary).toContain("확인이 더 필요해요");
    expect(r.request).toBe(ASK.wageMakeup("월급"));
  });

  it("R1 일급: 임금 이름이 일급으로 들어간다", () => {
    const r = checkMinWage(contract({ ...YEAR_2026, schedule: FULL_TIME, ...daily(80_000, { other_pay: true }) }), TODAY);
    expect(r.status).toBe("check");
    expect(r.request).toBe(ASK.wageMakeup("일급"));
    expect(r.request).toContain("계약서의 일급에");
  });

  it("R2: 수습 중 급여가 적혀 있지 않으면 같은지 묻는다", () => {
    const r = checkProbation(contract(probation(3, null)), TODAY);
    expect(r.status).toBe("check");
    expect(r.request).toBe(ASK.probationWage("시급"));
  });

  it("R2 월급: 수습 중 금액만 계산하면 낮게 나오면 임금 구성을 묻는다", () => {
    const r = checkProbation(
      contract({ ...YEAR_2026, schedule: FULL_TIME, ...monthly(2_000_000, { other_pay: true }), ...probation(3, 0.9) }),
      TODAY,
      40 * 60,
    );
    expect(r.status).toBe("check");
    expect(r.request).toBe(ASK.wageMakeup("월급"));
  });

  it("R3: 주휴수당 대상인데 언급이 없으면 어떻게 받는지 묻는다", () => {
    const r = checkWeeklyHoliday(contract(wage(10_320, null)), 15 * 60, TODAY);
    expect(r.status).toBe("check");
    expect(r.request).toBe(ASK.holidayPay());
  });

  it("R3: 시급에 포함돼 있다고 적혀 있으면 얼마가 주휴수당인지 묻는다", () => {
    const r = checkWeeklyHoliday(contract(wage(11_000, "included")), 15 * 60, TODAY);
    expect(r.status).toBe("check");
    expect(r.request).toBe(ASK.holidayPayIncluded("시급"));
  });

  it("R3 월급: 주휴수당이 없다고 적혀 있으면 어떻게 받는지 묻는다", () => {
    const r = checkWeeklyHoliday(
      contract({ ...YEAR_2026, schedule: FULL_TIME, ...monthly(2_500_000, { weekly_holiday_pay: "none" }) }),
      40 * 60,
      TODAY,
    );
    expect(r.status).toBe("check");
    expect(r.request).toBe(ASK.holidayPay());
  });

  it("'없음'으로 정한 경우에는 문장을 붙이지 않는다", () => {
    // 급여 형태 모름 (4.1절 1번)
    expect(byId({ contract: contract({ wage: { type: null, amount: 10_000, weekly_holiday_pay: null } }), today: TODAY }).R1.request).toBeUndefined();
    // 시급을 확인할 수 없음 (2번)
    const noWage = checkMinWage(contract(wage(null)), TODAY);
    expect(noWage.status).toBe("check");
    expect(noWage.request).toBeUndefined();
    // 수습 중 업무에 따라서는 줄일 수 없어요 (12번)
    const simple = checkProbation(contract({ ...period("2026-03-01", null, true), ...probation(3, 0.9) }), TODAY);
    expect(simple.summary).toContain("업무에 따라서는");
    expect(simple.request).toBeUndefined();
    // 계약기간이 일주일이 안 됨, 근무 시간이 정해져 있지 않음 (13, 14번)
    const short = checkWeeklyHoliday(contract({ ...period("2026-03-01", "2026-03-03"), ...wage(10_320, null) }), 15 * 60, TODAY);
    expect(short.status).toBe("check");
    expect(short.request).toBeUndefined();
    const unknownHours = checkWeeklyHoliday(contract(wage(10_320, null)), null, TODAY);
    expect(unknownHours.status).toBe("check");
    expect(unknownHours.request).toBeUndefined();
  });

  it("'기준과 달라요' 문장은 그대로다", () => {
    const r1 = byId({ contract: contract(wage(9_000)), today: TODAY }).R1;
    expect(r1.status).toBe("problem");
    expect(r1.request).toBe(
      "사장님, 계약서를 다시 보다가 시급이 올해 최저시급보다 낮게 적혀 있는 것 같아서요. 최저시급에 맞게 고쳐 주실 수 있을까요? 감사합니다!",
    );
  });

  it("모든 문장은 '사장님,'으로 시작해 '감사합니다!'로 끝나고 빈 자리가 없다. '문제 없어요'에는 문장이 없다", () => {
    const inputs: Parameters<typeof checkContract>[0][] = [
      { contract: contract(), today: TODAY },
      { contract: contract({ ...period("2025-03-01", "2026-06-30"), ...wage(10_030, null) }), today: TODAY },
      { contract: contract({ ...period("2024-03-01", null), ...wage(9_860, "included"), ...probation(3, null) }), today: TODAY },
      { contract: contract({ ...YEAR_2026, schedule: FULL_TIME, ...monthly(2_000_000, { other_pay: true }), ...probation(3, 0.9) }), weeklyHours: 40, today: TODAY },
      { contract: contract({ ...YEAR_2026, schedule: FULL_TIME, ...daily(90_000, { overtime_included: true, weekly_holiday_pay: "included" }) }), today: TODAY },
      { contract: contract({ ...YEAR_2026, schedule: FULL_TIME, ...monthly(2_500_000, { weekly_holiday_pay: "none" }) }), weeklyHours: 40, today: TODAY },
      { contract: contract(wage(9_000, "none")), today: TODAY },
    ];
    let checked = 0;
    for (const input of inputs) {
      for (const r of checkContract(input).results) {
        if (r.status === "ok") expect(r.request, `${r.id} ${r.summary}`).toBeUndefined();
        if (!r.request) continue;
        checked++;
        expect(r.request.startsWith("사장님, ")).toBe(true);
        expect(r.request.endsWith("감사합니다!")).toBe(true);
        expect(r.request).not.toMatch(/undefined|NaN|null|\$\{/);
        expect(r.request.split(/(?<=[.?!])\s/).length).toBeLessThanOrEqual(3);
      }
    }
    expect(checked).toBeGreaterThan(8);
  });
});

// D-5: 문장이 생기기 전에 저장한 계약서에도 상세에서 문장을 보여 준다
describe("refreshRequests: 예전에 저장한 판정 결과에 문장 채우기", () => {
  // 문장이 없던 때처럼 "확인이 필요해요"의 문장을 지운다
  const withoutAsks = (r: ReturnType<typeof checkContract>) => ({
    ...r,
    results: r.results.map((x) => (x.status === "check" && x.id !== "R4" && x.id !== "R5" ? { ...x, request: undefined } : x)),
  });
  const input = { contract: contract({ ...period("2025-03-01", "2026-06-30"), ...wage(10_030, null) }), today: TODAY };

  it("문장이 없는 저장 결과에 문장을 채우고, 판정은 그대로 둔다", () => {
    const stored = withoutAsks(checkContract(input));
    expect(stored.results.find((r) => r.id === "R1")!.request).toBeUndefined();
    const refreshed = refreshRequests(stored, input);
    const r1 = refreshed.results.find((r) => r.id === "R1")!;
    expect(r1.request).toBe(ASK.raisePlanned("시급", 2026));
    expect(refreshed.results.find((r) => r.id === "R3")!.request).toBe(ASK.holidayPay());
    // 문장 말고는 저장한 것과 같다
    const withoutRequest = (r: (typeof stored.results)[number]) => ({ ...r, request: undefined });
    expect(refreshed.results.map(withoutRequest)).toEqual(stored.results.map(withoutRequest));
    expect(refreshed.ruleset).toEqual(stored.ruleset);
  });

  it("저장한 요약과 다시 판정한 요약이 다르면 채우지 않는다", () => {
    const stored = withoutAsks(checkContract(input));
    const changed = {
      ...stored,
      results: stored.results.map((r) => (r.id === "R1" ? { ...r, summary: "예전 규칙의 요약" } : r)),
    };
    expect(refreshRequests(changed, input).results.find((r) => r.id === "R1")!.request).toBeUndefined();
  });

  it("오늘 날짜로 판정이 달라졌으면 저장한 날짜로 한 번 더 맞춰 본다", () => {
    // 시작일을 모르는 시급 10,030원 계약: 2025년에 저장했을 때는 "2026년부터 올라야 해요", 지금은 "기준과 달라요"
    const savedAt = new Date(Date.UTC(2025, 5, 1));
    const old = { contract: contract({ ...period(null, null), ...wage(10_030) }) };
    const stored = withoutAsks(checkContract({ ...old, today: savedAt }));
    expect(stored.results.find((r) => r.id === "R1")!.status).toBe("check");
    expect(refreshRequests(stored, { ...old, today: TODAY }).results.find((r) => r.id === "R1")!.request).toBeUndefined();
    const filled = refreshRequests(stored, { ...old, today: TODAY }, savedAt);
    expect(filled.results.find((r) => r.id === "R1")!.request).toBe(ASK.raisePlanned("시급", 2026));
  });
});
