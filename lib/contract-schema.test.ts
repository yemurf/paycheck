import { describe, expect, it } from "vitest";
import { CheckableContractSchema, firstIssueMessage, fromModelExtraction, type ContractExtraction } from "./contract-schema";

function contract(overrides: Partial<ContractExtraction> = {}): ContractExtraction {
  return {
    is_contract: true,
    contract_period: { start: "2026-03-01", end: "2026-12-31", indefinite: false },
    workplace: "○○카페 △△점",
    job_description: "음료 제조 및 매장 관리",
    wage: { type: "hourly", amount: 10_320, weekly_holiday_pay: "separate" },
    wage_components: "기본급, 주휴수당",
    probation: { exists: false, months: null, wage_rate: null },
    schedule: [{ day: "월", start: "09:00", end: "18:00", break_minutes: 60 }],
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

const check = (overrides: Partial<ContractExtraction>) => CheckableContractSchema.safeParse(contract(overrides));
const messageOf = (overrides: Partial<ContractExtraction>) => {
  const parsed = check(overrides);
  return parsed.success ? null : firstIssueMessage(parsed.error);
};
const schedule = (entry: Partial<ContractExtraction["schedule"][number]>) => ({
  schedule: [{ day: "월" as const, start: "09:00", end: "18:00", break_minutes: 60, ...entry }],
});

describe("점검·저장에 받는 계약 내용 검증", () => {
  it("정상 계약과 못 읽어서 비어 있는 값은 받는다", () => {
    expect(check({}).success).toBe(true);
    expect(
      check({
        contract_period: { start: null, end: null, indefinite: null },
        wage: { type: null, amount: null, weekly_holiday_pay: null },
        schedule: [{ day: "월", start: null, end: null, break_minutes: null }],
      }).success,
    ).toBe(true);
    expect(check(schedule({ start: "22:00", end: "02:00", break_minutes: 30 })).success).toBe(true); // 자정을 넘기는 근무
    expect(check(schedule({ start: "18:00", end: "24:00", break_minutes: 30 })).success).toBe(true);
  });

  it("휴게시간이 머무는 시간 이상이면 받지 않는다", () => {
    expect(messageOf(schedule({ break_minutes: 1000 }))).toContain("월요일 휴게시간");
    expect(check(schedule({ break_minutes: 540 })).success).toBe(false);
    expect(check(schedule({ break_minutes: -10 })).success).toBe(false);
    // 근무 시간을 몰라도 하루(1,440분)를 넘는 휴게는 없다
    expect(check(schedule({ start: null, end: null, break_minutes: 2000 })).success).toBe(false);
  });

  it("없는 날짜와 시각은 받지 않는다", () => {
    expect(messageOf({ contract_period: { start: "2026-13-01", end: null, indefinite: false } })).toContain("계약 시작일");
    expect(check({ contract_period: { start: "2026-02-30", end: null, indefinite: false } }).success).toBe(false);
    expect(check({ contract_period: { start: "2026-03-01", end: "내년", indefinite: false } }).success).toBe(false);
    expect(messageOf(schedule({ start: "09:75" }))).toContain("월요일 근무 시간");
    // 시작과 종료가 같으면 24시간 근무로 계산되니 받지 않는다. 하루 종일(00:00~24:00)은 받는다.
    expect(messageOf(schedule({ start: "09:00", end: "09:00", break_minutes: null }))).toContain("시작과 종료 시각이 같아요");
    expect(check(schedule({ start: "00:00", end: "24:00", break_minutes: 60 })).success).toBe(true);
    expect(check(schedule({ end: "25:00" })).success).toBe(false);
  });

  it("계약 종료일이 시작일보다 앞서면 받지 않는다", () => {
    expect(messageOf({ contract_period: { start: "2026-03-01", end: "2026-02-28", indefinite: false } })).toContain("종료일");
  });

  it("범위를 벗어난 숫자는 받지 않는다", () => {
    expect(messageOf({ wage: { type: "hourly", amount: -1, weekly_holiday_pay: null } })).toContain("급여");
    expect(check({ wage: { type: "hourly", amount: 10_000_000_000, weekly_holiday_pay: null } }).success).toBe(false);
    // 90%를 0.9가 아니라 90으로 보내면 "급여 그대로"으로 읽히니 막는다
    expect(messageOf({ probation: { exists: true, months: 3, wage_rate: 90 } })).toContain("수습");
    expect(check({ probation: { exists: true, months: 3, wage_rate: -0.1 } }).success).toBe(false);
    expect(check({ probation: { exists: true, months: -1, wage_rate: 0.9 } }).success).toBe(false);
    expect(check({ probation: { exists: true, months: 3, wage_rate: 0.895 } }).success).toBe(true);
  });
});

describe("요일 없이 적힌 하루 근무 시각 검증", () => {
  const ds = (d: Partial<NonNullable<ContractExtraction["daily_schedule"]>>) =>
    messageOf({ schedule: [], daily_schedule: { start: "09:00", end: "18:00", break_minutes: 60, ...d } });

  it("정상 값과 비어 있는 값은 받는다", () => {
    expect(ds({})).toBeNull();
    expect(ds({ start: null, end: null, break_minutes: null })).toBeNull();
    expect(check({ daily_schedule: null }).success).toBe(true);
    expect(check({}).success).toBe(true); // 예전에 저장한 계약에는 값이 없다
  });

  it("없는 시각, 같은 시작·종료, 말이 안 되는 휴게는 받지 않는다", () => {
    expect(ds({ start: "25:00" })).toBe("하루 근무 시각을 다시 확인해 주세요.");
    expect(ds({ end: "09:00" })).toBe("근무 시작과 종료 시각이 같아요. 다시 확인해 주세요.");
    expect(ds({ break_minutes: -1 })).toBe("휴게시간을 다시 확인해 주세요.");
    expect(ds({ break_minutes: 540 })).toBe("휴게시간이 근무시간보다 길어요. 다시 확인해 주세요.");
  });
});

describe("AI가 읽은 값 정리", () => {
  it("형식이 틀린 날짜·시각은 못 읽은 것으로 돌린다", () => {
    const m = {
      ...contract(),
      contract_period: { start: "2026-13-01", end: "", indefinite: false },
      workplace: "",
      job_description: "",
      wage_components: "",
      // 모델은 월급·일급 점검에 쓰는 값도 꼭 채워서 보낸다
      wage: { ...contract().wage, other_pay: false, overtime_included: false },
      daily_work_hours: null,
      daily_schedule: { start: "", end: "", break_minutes: null },
      schedule: [{ day: "월" as const, start: "09:75", end: "18:00", break_minutes: 60 }],
      pay_method: { payday: "", method: "" },
    };
    const c = fromModelExtraction(m);
    expect(c.contract_period.start).toBeNull();
    expect(c.schedule[0].start).toBeNull();
    expect(c.schedule[0].end).toBe("18:00");
    expect(c.daily_schedule).toBeNull();
  });

  it("요일 없이 적힌 근무 시각은 그대로 두고, 요일별 일정을 읽었으면 버린다", () => {
    const m = {
      ...contract(),
      contract_period: { start: "2026-04-01", end: "2026-09-30", indefinite: false },
      workplace: "",
      job_description: "",
      wage_components: "",
      wage: { ...contract().wage, other_pay: false, overtime_included: false },
      daily_work_hours: 8,
      daily_schedule: { start: "09:00", end: "18:00", break_minutes: 60 },
      schedule: [],
      pay_method: { payday: "", method: "" },
    };
    expect(fromModelExtraction(m).daily_schedule).toEqual({ start: "09:00", end: "18:00", break_minutes: 60 });
    expect(fromModelExtraction({ ...m, daily_schedule: { start: "9시", end: "", break_minutes: 60 } }).daily_schedule).toEqual({
      start: null,
      end: null,
      break_minutes: 60,
    });
    const withDays = { ...m, schedule: [{ day: "월" as const, start: "09:00", end: "18:00", break_minutes: 60 }] };
    expect(fromModelExtraction(withDays).daily_schedule).toBeNull();
  });
});
