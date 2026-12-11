import { describe, expect, it } from "vitest";
import type { PayslipExtraction } from "../../lib/payslip-schema";
import { CheckablePayslipSchema } from "../../lib/payslip-schema";
import { scheduledMinutesInMonth } from "./helpers";
import { checkPayslip } from "./index";
import { PAYSLIP_ASK, PAYSLIP_FIX } from "./requests";
import { formatWon } from "../helpers";
import type { ContractForPayslip, PayslipRuleId } from "./types";

// 실제 명세서(설빙, 2023년 8월 근무분)를 옮긴 값. 월~목 13:00~17:00, 시급 9,620원.
const day = (d: "월" | "화" | "수" | "목") => ({ day: d, start: "13:00", end: "17:00", break_minutes: 0 });
const contract: ContractForPayslip = {
  contract_period: { start: "2023-04-03", end: null, indefinite: true },
  wage: { type: "hourly", amount: 9620, weekly_holiday_pay: "separate" },
  probation: { exists: false, months: null, wage_rate: null },
  schedule: [day("월"), day("화"), day("수"), day("목")],
  schedule_fixed: true,
};

const week = (n: number, amount: number, hours: number) => ({ name: `${n}주차 주휴수당`, kind: "weekly_holiday" as const, amount, hours });
const payslip: PayslipExtraction = {
  is_payslip: true,
  work_month: { year: 2023, month: 8 },
  pay_date: "2023-09-10",
  hourly_wage: 9620,
  daily_wage: null,
  work_hours: 76,
  work_days: 19,
  earnings: [
    { name: "급여", kind: "base", amount: 731_120, hours: null },
    week(1, 0, 12),
    week(2, 30_784, 16),
    week(3, 30_784, 16),
    week(4, 30_784, 16),
    week(5, 30_784, 16),
  ],
  deductions: [
    { name: "국민연금", kind: "national_pension", amount: 38_440 },
    { name: "건강보험", kind: "health_insurance", amount: 30_280 },
    { name: "고용보험", kind: "employment_insurance", amount: 7_680 },
  ],
  gross_total: 854_256,
  deduction_total: 76_400,
  net_pay: 777_856,
  tax_notes: [],
  low_confidence_fields: [],
};

// 이 파일의 도우미(run, runMonthly, runDaily)가 만든 대조 결과. 맨 끝에서 사장님께 보낼 문장을 한꺼번에 검사한다
const seen: ReturnType<typeof checkPayslip>[] = [];
const record = (r: ReturnType<typeof checkPayslip>) => {
  seen.push(r);
  return r;
};
const run = (p: Partial<PayslipExtraction> = {}, c: Partial<ContractForPayslip> = {}, weeklyHours?: number) =>
  record(checkPayslip({ contract: { ...contract, ...c }, payslip: { ...payslip, ...p }, weeklyHours }));
const pick = (r: ReturnType<typeof run>, id: PayslipRuleId) => r.results.find((x) => x.id === id)!;

describe("달력으로 세는 계약서 근무시간", () => {
  it("2023년 8월, 월~목 4시간이면 19일 76시간", () => {
    expect(scheduledMinutesInMonth(contract, 2023, 8)).toBe(76 * 60);
  });
  it("계약 시작일 전의 날은 세지 않는다", () => {
    // 8월 21일(월) 시작 → 21~24, 28~31 = 8일
    expect(scheduledMinutesInMonth({ ...contract, contract_period: { start: "2023-08-21", end: null, indefinite: true } }, 2023, 8)).toBe(32 * 60);
  });
  it("스케줄 근무거나 시간을 모르는 요일이 있으면 세지 않는다", () => {
    expect(scheduledMinutesInMonth({ ...contract, schedule_fixed: false }, 2023, 8)).toBeNull();
    expect(scheduledMinutesInMonth({ ...contract, schedule: [{ day: "월", start: null, end: null, break_minutes: null }] }, 2023, 8)).toBeNull();
  });
});

describe("P1 시급", () => {
  it("계약서 시급과 그해 최저시급 이상이면 문제 없음", () => {
    expect(pick(run(), "P1").status).toBe("ok");
  });
  it("그해 최저시급보다 낮으면 문제이고, 근무시간만큼 덜 받은 금액을 계산한다", () => {
    const r = pick(run({ hourly_wage: 9000 }), "P1");
    expect(r.status).toBe("problem");
    expect(r.shortfall).toBe((9620 - 9000) * 76);
  });
  it("최저시급은 넘지만 계약서 시급보다 낮으면 문제", () => {
    const r = pick(run({ hourly_wage: 10_000 }, { wage: { ...contract.wage, amount: 11_000 } }), "P1");
    expect(r.status).toBe("problem");
    expect(r.summary).toContain("계약서 시급");
    expect(r.shortfall).toBe(1000 * 76);
  });
  it("계약서에 수습 감액이 있고 그 범위 안이면 확인 필요", () => {
    const r = pick(run({ hourly_wage: 9900 }, { wage: { ...contract.wage, amount: 11_000 }, probation: { exists: true, months: 3, wage_rate: 0.9 } }), "P1");
    expect(r.status).toBe("check");
  });
  it("시급이 안 적혀 있으면 기본급 ÷ 시간으로 구하고 그 사실을 알린다", () => {
    const r = pick(run({ hourly_wage: null }), "P1");
    expect(r.status).toBe("ok");
    expect(r.premise).toContain("나눠 계산");
  });
  it("일한 연도를 모르면 문제 없음이 아니라 확인 필요", () => {
    expect(pick(run({ work_month: { year: null, month: null } }), "P1").status).toBe("check");
  });
});

// 금액만 적힌 명세서: 시급도 근무시간도 없고 기본급만 있다 (실제로 받은 명세서 가운데 이런 것이 있었다)
const amountsOnly: Partial<PayslipExtraction> = {
  hourly_wage: null,
  work_hours: null,
  work_days: null,
  pay_date: null,
  earnings: [{ name: "기본급", kind: "base", amount: 165_000, hours: null }],
  deductions: [{ name: "고용보험", kind: "employment_insurance", amount: 1_470 }],
  gross_total: 165_000,
  deduction_total: 1_470,
  net_pay: 163_530,
};

describe("금액만 적힌 명세서는 계약서 시급으로 어림한다", () => {
  it("P1: 시급을 못 찾았다고만 하지 않고, 계약서 시급과 그 시급으로 몇 시간치인지 알려 준다", () => {
    const r = pick(run(amountsOnly), "P1");
    expect(r.status).toBe("check");
    expect(r.summary).toContain("계약서 시급은 9,620원");
    expect(r.detail).toContain("약 17.2시간"); // 165,000 ÷ 9,620
    expect(r.shortfall).toBeUndefined();
  });
  it("P1: 계약서 시급이 일한 해의 최저시급보다 낮으면 같이 알린다", () => {
    const r = pick(run({ ...amountsOnly, work_month: { year: 2024, month: 7 } }), "P1");
    expect(r.status).toBe("check");
    expect(r.detail).toContain("2024년 최저시급 9,860원보다 낮아요");
  });
  it("P1: 기본급 항목도 없으면 어림하지 않고 계약서 시급만 알려 준다", () => {
    const r = pick(run({ ...amountsOnly, earnings: [{ name: "수당", kind: "other", amount: 165_000, hours: null }] }), "P1");
    expect(r.summary).toContain("계약서 시급은 9,620원");
    expect(r.detail).not.toContain("시간 치");
  });
  it("P1: 계약서 시급도 모르면 예전처럼 찾지 못했다고 알린다", () => {
    const r = pick(run(amountsOnly, { wage: { ...contract.wage, amount: null } }), "P1");
    expect(r.summary).toBe("명세서에서 시급을 찾지 못했어요.");
  });
  it("P3: 계약서 시급으로 1주 주휴수당을 알려 주되, 덜 받았다고 단정하지 않는다", () => {
    const r = pick(run(amountsOnly), "P3");
    expect(r.status).toBe("check");
    expect(r.amount?.value).toBe(30_784); // 주 16시간, 시급 9,620원
    expect(r.detail.startsWith(r.premise as string)).toBe(true);
    expect(r.shortfall).toBeUndefined();
  });
  it("P3: 주 15시간 미만 계약이면 시급이 없어도 대상이 아니라고 알려 준다", () => {
    expect(pick(run(amountsOnly, { schedule: [day("월")] }), "P3").status).toBe("ok");
  });
  it("P4: 기본급 ÷ 계약서 시급으로 어림한 시간을 계약서 일정과 견준다", () => {
    const r = pick(run(amountsOnly), "P4"); // 계약서 일정 76시간, 어림 17.2시간
    expect(r.status).toBe("check");
    expect(r.summary).toContain("어림한 근무시간이 계약서 일정보다");
    expect(r.amount?.value).toBe(76 * 9620 - 165_000);
    expect(r.detail.startsWith(r.premise as string)).toBe(true);
  });
  it("P4: 어림한 시간이 계약서 일정과 비슷해도 문제 없음이 아니라 확인 필요", () => {
    const r = pick(run({ ...amountsOnly, earnings: [{ name: "기본급", kind: "base", amount: 731_120, hours: null }] }), "P4");
    expect(r.status).toBe("check");
    expect(r.summary).toContain("크게 다르지 않아요");
  });
  it("P4: 기본급 항목이 없으면 어림하지 않는다", () => {
    const r = pick(run({ ...amountsOnly, earnings: [] }), "P4");
    expect(r.summary).toBe("명세서에 근무시간이 안 보여요.");
  });
  it("덜 받은 금액 합계에는 어림한 값을 더하지 않는다", () => {
    expect(run(amountsOnly).shortfall).toBe(0);
  });
});

describe("P2 기본급 계산", () => {
  it("시급 × 시간과 같으면 문제 없음", () => {
    expect(pick(run(), "P2").status).toBe("ok");
  });
  it("적으면 문제이고 차액을 알려 준다", () => {
    const r = pick(run({ earnings: [{ name: "급여", kind: "base", amount: 700_000, hours: null }] }), "P2");
    expect(r.status).toBe("problem");
    expect(r.shortfall).toBe(31_120);
  });
  it("10원 이하 차이는 끊어 적은 것으로 본다", () => {
    expect(pick(run({ earnings: [{ name: "급여", kind: "base", amount: 731_110, hours: null }] }), "P2").status).toBe("ok");
  });
  it("근무시간을 모르면 확인 필요", () => {
    expect(pick(run({ work_hours: null }), "P2").status).toBe("check");
  });
});

describe("P3 주휴수당", () => {
  it("주별로 맞게 들어 있어도, 15시간 미만으로 적힌 주가 있으면 달이 바뀌는 주인지 확인 필요", () => {
    const r = pick(run(), "P3");
    expect(r.status).toBe("check");
    expect(r.detail).toContain("1주차 주휴수당");
    expect(r.amount?.value).toBe(30_784);
  });
  it("모든 주가 계산대로면 문제 없음", () => {
    const earnings = payslip.earnings.filter((e) => e.name !== "1주차 주휴수당");
    expect(pick(run({ earnings }), "P3").status).toBe("ok");
  });
  it("준 주휴수당이 계산보다 적으면 문제", () => {
    const earnings = payslip.earnings.map((e) => (e.name === "2주차 주휴수당" ? { ...e, amount: 20_000 } : e));
    const r = pick(run({ earnings }), "P3");
    expect(r.status).toBe("problem");
    expect(r.shortfall).toBe(10_784);
  });
  it("15시간 이상 일한 주가 0원이면 결근 여부를 몰라 확인 필요", () => {
    const earnings = payslip.earnings.map((e) => (e.name === "3주차 주휴수당" ? { ...e, amount: 0 } : e));
    const r = pick(run({ earnings }), "P3");
    expect(r.status).toBe("check");
    expect(r.shortfall).toBeUndefined();
  });
  it("주별 시간이 없고 주휴수당 항목도 없으면, 주 15시간 이상 계약에서는 문제", () => {
    const r = pick(run({ earnings: [payslip.earnings[0]] }), "P3");
    expect(r.status).toBe("problem");
    expect(r.shortfall).toBe(30_784 * 4);
    expect(r.premise).toBeTruthy();
  });
  it("근무시간이 4주치에 못 미치는 달은 주휴수당이 없어도 문제라고 단정하지 않는다", () => {
    const r = pick(run({ earnings: [{ name: "급여", kind: "base", amount: 182_780, hours: null }], work_hours: 19 }), "P3");
    expect(r.status).toBe("check");
    expect(r.shortfall).toBeUndefined();
  });
  it("실제 첫 달 명세서: 빈 주차 줄은 빼고, 달 가운데의 짧은 주는 따로 지적하지 않는다", () => {
    // 2023년 4월은 토요일에 시작해 일요일에 끝난다. 첫 주만 달이 걸친 주로 본다.
    const earnings = [
      { name: "급여", kind: "base" as const, amount: 182_780, hours: null },
      week(1, 0, 6),
      week(2, 0, 10),
      week(3, 0, 3),
      { name: "4주차 주휴수당", kind: "weekly_holiday" as const, amount: 0, hours: null },
      { name: "5주차 주휴수당", kind: "weekly_holiday" as const, amount: 0, hours: null },
    ];
    const r = pick(run({ earnings, work_hours: 19, work_month: { year: 2023, month: 4 } }), "P3");
    expect(r.status).toBe("check");
    expect(r.detail).toContain("1주차 주휴수당");
    expect(r.detail).not.toContain("2주차");
    expect(r.detail).not.toContain("3주차");
  });
  it("달이 월요일에 시작하면 첫 주가 짧아도 달이 걸친 주로 보지 않는다", () => {
    // 2023년 5월은 월요일에 시작한다
    const earnings = [payslip.earnings[0], week(1, 0, 12), week(2, 30_784, 16)];
    expect(pick(run({ earnings, work_month: { year: 2023, month: 5 } }), "P3").status).toBe("ok");
  });
  it("계약서에 시급 포함이라고 적혀 있으면 문제 대신 확인 필요", () => {
    const r = pick(run({ earnings: [payslip.earnings[0]] }, { wage: { ...contract.wage, weekly_holiday_pay: "included" } }), "P3");
    expect(r.status).toBe("check");
  });
  it("주 15시간 미만 계약이면 대상이 아니라 문제 없음", () => {
    const r = pick(run({ earnings: [payslip.earnings[0]] }, { schedule: [day("월"), day("화")] }), "P3");
    expect(r.status).toBe("ok");
  });
  it("스케줄 근무인데 주 근로시간도 모르면 확인 필요", () => {
    expect(pick(run({ earnings: [payslip.earnings[0]] }, { schedule_fixed: false }), "P3").status).toBe("check");
  });
});

describe("P4 근무시간", () => {
  it("계약서 일정과 같으면 문제 없음", () => {
    expect(pick(run(), "P4").status).toBe("ok");
  });
  it("하루치보다 더 적으면 확인 필요 (문제라고 단정하지 않는다)", () => {
    const r = pick(run({ work_hours: 60 }), "P4");
    expect(r.status).toBe("check");
    expect(r.amount?.value).toBe(16 * 9620);
  });
  it("하루치 차이는 공휴일로 보고 넘어간다", () => {
    expect(pick(run({ work_hours: 72 }), "P4").status).toBe("ok");
  });
  it("계약서에 근무 시간이 없으면 확인 필요", () => {
    expect(pick(run({}, { schedule_fixed: false }), "P4").status).toBe("check");
  });
});

describe("P5 합계", () => {
  it("항목 합, 공제, 실지급액이 맞으면 문제 없음", () => {
    expect(pick(run(), "P5").status).toBe("ok");
  });
  it("실지급액이 계산과 다르면 확인 필요", () => {
    const r = pick(run({ net_pay: 700_000 }), "P5");
    expect(r.status).toBe("check");
    expect(r.amount?.value).toBe(77_856);
  });
  it("실지급액을 못 읽었으면 확인 필요", () => {
    expect(pick(run({ net_pay: null }), "P5").status).toBe("check");
  });
});

describe("P6 공제", () => {
  it("4대보험을 떼고 있으면 문제 없음", () => {
    expect(pick(run(), "P6").status).toBe("ok");
  });
  it("실제 명세서처럼 3.3%를 떼면 확인 필요", () => {
    const r = pick(run({ deductions: [{ name: "소득세", kind: "income_tax", amount: 28_190 }], deduction_total: 28_190, net_pay: 826_066, tax_notes: ["3.3%"] }), "P6");
    expect(r.status).toBe("check");
    expect(r.summary).toContain("3.3%");
    expect(r.detail).toContain("76시간");
  });
  it("3.3%라고 안 적혀 있어도 금액이 지급 합계의 3.3%면 알아본다", () => {
    const r = pick(run({ deductions: [{ name: "세금", kind: "income_tax", amount: 28_190 }], deduction_total: 28_190, net_pay: 826_066 }), "P6");
    expect(r.summary).toContain("3.3%");
  });
  it("유니폼비 같은 공제가 있으면 확인 필요", () => {
    const r = pick(run({ deductions: [...payslip.deductions, { name: "유니폼비", kind: "other", amount: 20_000 }] }), "P6");
    expect(r.status).toBe("check");
    expect(r.detail).toContain("유니폼비");
  });
  it("공제가 아예 없으면 확인 필요", () => {
    expect(pick(run({ deductions: [], deduction_total: 0, net_pay: 854_256 }), "P6").status).toBe("check");
  });
});

describe("P7 명세서 필수 기재사항", () => {
  it("모두 있으면 문제 없음", () => {
    expect(pick(run(), "P7").status).toBe("ok");
  });
  it("지급일이 없으면 빠진 항목으로 알린다", () => {
    const r = pick(run({ pay_date: null }), "P7");
    expect(r.status).toBe("check");
    expect(r.missing).toEqual(["임금 지급일"]);
  });
  it("공제했는데 내역이 없으면 빠진 항목", () => {
    expect(pick(run({ deductions: [] }), "P7").missing).toContain("공제 내역(무엇을 얼마나 뗐는지)");
  });
});

describe("전체 결과", () => {
  it("덜 받은 금액은 확실히 계산된 것만 더한다", () => {
    const earnings = [{ name: "급여", kind: "base" as const, amount: 700_000, hours: null }];
    const r = run({ hourly_wage: 9000, earnings, gross_total: 700_000, net_pay: 623_600 });
    // P1: (9620-9000)×76, P2: 9000×76-700000 = -16000 → 없음, P3: 주휴수당 없음 4주치(9000원 기준 28,800×4)
    expect(pick(r, "P1").shortfall).toBe(47_120);
    expect(pick(r, "P2").status).toBe("ok");
    expect(r.shortfall).toBe(47_120 + 28_800 * 4);
  });
  it("문제 → 확인 → 정상 순으로 정렬한다", () => {
    const order = run({ hourly_wage: 9000 }).results.map((x) => x.status);
    expect(order).toEqual([...order].sort((a, b) => ["problem", "check", "ok"].indexOf(a) - ["problem", "check", "ok"].indexOf(b)));
  });
  it("주급·건당 계약이나 급여 형태를 모르는 계약은 금액 대조를 건너뛰고 안내한다", () => {
    const other = run({}, { wage: { type: "other", amount: 500_000, weekly_holiday_pay: null } });
    expect(other.results.map((x) => x.id).sort()).toEqual(["P5", "P6", "P7"]);
    expect(other.notice).toContain("시급·월급·일급 계약만");
    const unknown = run({}, { wage: { type: null, amount: 500_000, weekly_holiday_pay: null } });
    expect(unknown.results.map((x) => x.id).sort()).toEqual(["P5", "P6", "P7"]);
    expect(unknown.notice).toContain("급여 형태");
  });
  it("0으로 적힌 근무시간은 적혀 있지 않은 것으로 본다 (시급 × 0시간과 맞다고 하지 않는다)", () => {
    const r = run({ work_hours: 0 });
    expect(pick(r, "P2").status).toBe("check");
    expect(pick(r, "P2").summary).toContain("근무시간");
    expect(pick(r, "P7").missing).toContain("계산방법(시급과 근무시간)");
  });
});

// ── 월급 계약 ──
// 월~금 09:00~18:00(휴게 1시간) 주 40시간. 한 달 기준 시간은 209시간(소수점까지는 208.57…시간)이다.
// 2026년 최저시급 10,320원이면 월 2,156,880원(209시간), 소수점까지 계산하면 2,152,458원이다.
const weekday = (d: "월" | "화" | "수" | "목" | "금") => ({ day: d, start: "09:00", end: "18:00", break_minutes: 60 });
const monthlyContract: ContractForPayslip = {
  contract_period: { start: "2026-03-02", end: null, indefinite: true },
  wage: { type: "monthly", amount: 2_200_000, weekly_holiday_pay: null, other_pay: false, overtime_included: false },
  probation: { exists: false, months: null, wage_rate: null },
  schedule: [weekday("월"), weekday("화"), weekday("수"), weekday("목"), weekday("금")],
  schedule_fixed: true,
};
const earning = (kind: PayslipExtraction["earnings"][number]["kind"], amount: number, name = "항목") => ({ name, kind, amount, hours: null });
const monthlyPayslip: PayslipExtraction = {
  is_payslip: true,
  work_month: { year: 2026, month: 6 },
  pay_date: "2026-07-10",
  hourly_wage: null,
  daily_wage: null,
  work_hours: 209,
  work_days: 22,
  earnings: [earning("base", 2_200_000, "기본급")],
  deductions: [
    { name: "국민연금", kind: "national_pension", amount: 99_000 },
    { name: "건강보험", kind: "health_insurance", amount: 78_000 },
    { name: "고용보험", kind: "employment_insurance", amount: 19_800 },
  ],
  gross_total: 2_200_000,
  deduction_total: 196_800,
  net_pay: 2_003_200,
  tax_notes: [],
  low_confidence_fields: [],
};
type MonthlyWage = Partial<ContractForPayslip["wage"]>;
const runMonthly = (p: Partial<PayslipExtraction> = {}, c: Partial<ContractForPayslip> = {}, wage: MonthlyWage = {}, weeklyHours?: number) =>
  record(
    checkPayslip({
      contract: { ...monthlyContract, ...c, wage: { ...monthlyContract.wage, ...wage } },
      payslip: { ...monthlyPayslip, ...p },
      weeklyHours,
    }),
  );
// 기본급만 있는 명세서 (합계도 같이 맞춘다)
const basePay = (amount: number, extra: PayslipExtraction["earnings"] = []) => {
  const earnings = [earning("base", amount, "기본급"), ...extra];
  const gross = earnings.reduce((a, e) => a + e.amount, 0);
  return { earnings, gross_total: gross, net_pay: gross - 196_800 };
};

describe("월급 계약: 대조 항목", () => {
  it("월급, 주휴수당, 근무시간을 보고 기본급 계산은 보지 않는다", () => {
    const r = runMonthly();
    expect(r.results.map((x) => x.id).sort()).toEqual(["P1", "P3", "P4", "P5", "P6", "P7"]);
    expect(r.notice).toBeUndefined();
    expect(pick(r, "P1").title).toBe("월급");
    expect(r.results.every((x) => x.status === "ok")).toBe(true);
    expect(r.shortfall).toBe(0);
  });
  it("명세서에 근무시간이 없으면 근무시간 항목을 보여 주지 않는다", () => {
    expect(runMonthly({ work_hours: null }).results.map((x) => x.id).sort()).toEqual(["P1", "P3", "P5", "P6", "P7"]);
  });
});

describe("P1 월급", () => {
  it("계약서 월급과 일한 해 최저임금 기준 이상이면 문제 없음", () => {
    const p1 = pick(runMonthly(), "P1");
    expect(p1.status).toBe("ok");
    expect(p1.summary).toBe("받은 월급은 계약서 월급과 2026년 최저임금 기준 이상이에요.");
    expect(p1.detail).toContain("209시간");
    expect(p1.detail).toContain("2,156,880원");
  });
  it("온전한 달인데 계약서 월급보다 적으면, 결근이 없었다는 전제를 밝히고 문제로 본다", () => {
    const p1 = pick(runMonthly(basePay(2_000_000)), "P1");
    expect(p1.status).toBe("problem");
    expect(p1.premise).toContain("결근");
    expect(p1.detail.startsWith(p1.premise as string)).toBe(true);
    // 계약서 기준 200,000원과 최저임금 기준 152,458원은 같은 돈이라 더하지 않고 큰 쪽만 쓴다
    expect(p1.shortfall).toBe(200_000);
    expect(p1.amount).toEqual({ label: "계약서 월급 기준 덜 받은 금액", value: 200_000 });
  });
  it("계약 첫 달은 일한 날만큼만 받을 수 있어서 문제라고 단정하지 않는다", () => {
    const p1 = pick(runMonthly(basePay(1_100_000), { contract_period: { start: "2026-06-15", end: null, indefinite: true } }), "P1");
    expect(p1.status).toBe("check");
    expect(p1.shortfall).toBeUndefined();
    expect(p1.detail).toContain("6월 15일");
    // 같은 설명을 두 번 하지 않는다
    expect(p1.detail.split("6월 15일").length).toBe(2);
  });
  it("계약 마지막 달, 계약기간 밖의 달, 시작일을 모르는 계약도 확인 필요", () => {
    const period = (start: string | null, end: string | null) => ({ contract_period: { start, end, indefinite: false } });
    expect(pick(runMonthly(basePay(1_100_000), period("2026-03-02", "2026-06-12")), "P1").status).toBe("check");
    expect(pick(runMonthly(basePay(1_100_000), period("2025-03-02", "2026-02-28")), "P1").detail).toContain("계약기간 밖");
    expect(pick(runMonthly(basePay(1_100_000), period(null, null)), "P1").status).toBe("check");
  });
  it("해가 바뀌어 최저임금이 올랐는데 월급이 그대로면 문제이고, 일한 해 기준으로 덜 받은 금액을 계산한다", () => {
    // 2025년(최저시급 10,030원, 월 2,096,270원)에 맺은 월급 2,100,000원을 2026년 1월에도 그대로 받음
    const r = runMonthly(
      { ...basePay(2_100_000), work_month: { year: 2026, month: 1 } },
      { contract_period: { start: "2025-03-03", end: null, indefinite: true } },
      { amount: 2_100_000 },
    );
    const p1 = pick(r, "P1");
    expect(p1.status).toBe("problem");
    expect(p1.summary).toContain("2026년 최저임금 기준");
    // 소수점까지 계산한 2,152,458원 기준 (확실히 모자란 금액만)
    expect(p1.shortfall).toBe(52_458);
    expect(r.shortfall).toBe(52_458);
  });
  it("209시간으로 올려 계산하면 모자라지만 소수점까지 계산하면 넘는 월급은 문제 없음으로 보고 그렇게 계산했다고 알린다", () => {
    const p1 = pick(runMonthly(basePay(2_153_000), {}, { amount: 2_153_000 }), "P1");
    expect(p1.status).toBe("ok");
    expect(p1.detail).toContain("208.57시간");
    expect(p1.detail).toContain("2,152,458원");
  });
  it("기본급만으로는 모자라도 식대 같은 수당을 더해 넘으면 2024년부터는 문제 없음", () => {
    const p1 = pick(runMonthly(basePay(2_000_000, [earning("allowance", 200_000, "식대")])), "P1");
    expect(p1.status).toBe("ok");
    expect(p1.detail).toContain("매달 받는 수당");
  });
  it("2023년까지는 수당의 일부만 최저임금 계산에 넣어서 확인 필요", () => {
    // 2023년 최저시급 9,620원: 소수점까지 계산하면 2,006,458원
    const r = runMonthly(
      { ...basePay(2_000_000, [earning("allowance", 200_000, "식대")]), work_month: { year: 2023, month: 6 }, pay_date: "2023-07-10" },
      { contract_period: { start: "2022-03-02", end: null, indefinite: true } },
    );
    expect(pick(r, "P1").status).toBe("check");
    expect(pick(r, "P1").detail).toContain("2023년에는");
  });
  it("상여금을 더해야 넘으면 매달 주는 돈인지 몰라 확인 필요", () => {
    const p1 = pick(runMonthly(basePay(2_000_000, [earning("bonus", 200_000, "상여")])), "P1");
    expect(p1.status).toBe("check");
    expect(p1.shortfall).toBeUndefined();
  });
  it("연장·야간·휴일수당은 최저임금 계산에 넣지 않는다", () => {
    const p1 = pick(runMonthly(basePay(2_000_000, [earning("overtime", 300_000, "연장수당")]), {}, { amount: 2_000_000 }), "P1");
    expect(p1.status).toBe("problem");
    expect(p1.shortfall).toBe(152_458);
  });
  it("수습 기간에 급여를 줄이는 범위 안이면 확인 필요", () => {
    const p1 = pick(runMonthly(basePay(1_980_000), { probation: { exists: true, months: 3, wage_rate: 0.9 } }), "P1");
    expect(p1.status).toBe("check");
    expect(p1.summary).toContain("수습");
    expect(p1.shortfall).toBeUndefined();
  });
  it("주 근무시간을 모르면 최저임금은 확인하지 못했다고 알린다", () => {
    const p1 = pick(runMonthly({}, { schedule: [], schedule_fixed: false }), "P1");
    expect(p1.status).toBe("check");
    expect(p1.summary).toContain("주 근무시간");
    // 직접 입력한 주 근로시간이 있으면 그 값으로 계산한다
    expect(pick(runMonthly({}, { schedule: [], schedule_fixed: false }, {}, 40), "P1").status).toBe("ok");
  });
  it("계약서에는 연장수당 포함이라고 적혀 있는데 명세서에 나뉘어 있지 않으면 문제 없음이라고 하지 않는다", () => {
    const p1 = pick(runMonthly({}, {}, { overtime_included: true }), "P1");
    expect(p1.status).toBe("check");
    expect(p1.detail).toContain("나뉘어 있지 않아요");
  });
  it("계약서가 수당을 따로 준다고 했으면 기본급만 계약서 월급과 견준다", () => {
    const p1 = pick(runMonthly(basePay(2_100_000, [earning("allowance", 200_000, "식대")]), {}, { other_pay: true }), "P1");
    expect(p1.status).toBe("check");
    expect(p1.summary).toBe("수당까지 더해야 계약서 월급이 돼요.");
  });
  it("연장수당이 월급에 포함된 계약인지 모르면, 연장수당까지 더해야 계약서 월급이 될 때 확인 필요", () => {
    const p1 = pick(
      runMonthly(basePay(2_200_000, [earning("overtime", 150_000, "연장수당")]), {}, { amount: 2_300_000, overtime_included: null }),
      "P1",
    );
    expect(p1.status).toBe("check");
    expect(p1.summary).toContain("연장·야간·휴일수당까지");
  });
  it("기본급 항목이 없거나 일한 연도를 모르면 확인 필요", () => {
    const noBase = pick(runMonthly({ earnings: [earning("other", 2_200_000, "급여")] }), "P1");
    expect(noBase.status).toBe("check");
    expect(noBase.summary).toContain("계약서 월급은 2,200,000원");
    expect(pick(runMonthly({ work_month: { year: null, month: 6 } }), "P1").status).toBe("check");
  });
  it("2018년 이전에 일한 급여는 환산 기준이 달라 최저임금은 확인하지 않는다", () => {
    const r = runMonthly(
      { work_month: { year: 2018, month: 6 }, pay_date: "2018-07-10" },
      { contract_period: { start: "2017-03-02", end: null, indefinite: true } },
    );
    expect(pick(r, "P1").status).toBe("check");
    expect(pick(r, "P1").summary).toContain("2018년 이전");
  });
});

describe("월급 계약의 주휴수당·근무시간·필수 기재사항", () => {
  it("P3: 월급에는 주휴수당이 들어 있다고 보고, 항목이 없어도 문제 없음", () => {
    const p3 = pick(runMonthly(), "P3");
    expect(p3.status).toBe("ok");
    expect(p3.summary).toContain("월급에 들어 있다고 보고");
    expect(p3.shortfall).toBeUndefined();
  });
  it("P3: 계약서에 따로 준다거나 없다고 적혀 있으면 확인 필요", () => {
    expect(pick(runMonthly({}, {}, { weekly_holiday_pay: "separate" }), "P3").status).toBe("check");
    expect(pick(runMonthly({}, {}, { weekly_holiday_pay: "none" }), "P3").status).toBe("check");
    const separate = runMonthly(basePay(2_200_000, [earning("weekly_holiday", 300_000, "주휴수당")]), {}, { weekly_holiday_pay: "separate" });
    expect(pick(separate, "P3").status).toBe("ok");
  });
  it("P3: 주 15시간 미만이면 대상이 아니라 문제 없음", () => {
    const short = { schedule: [{ day: "토" as const, start: "09:00", end: "14:00", break_minutes: 0 }] };
    expect(pick(runMonthly({ work_hours: null }, short, { amount: 300_000 }), "P3").summary).toContain("대상이 아니에요");
  });
  it("P4: 명세서 근무시간이 한 달 기준 시간(209시간)이면 맞는 것으로 본다", () => {
    const p4 = pick(runMonthly(), "P4");
    expect(p4.status).toBe("ok");
    expect(p4.summary).toContain("한 달 기준 시간");
  });
  it("P4: 실제로 일한 시간이 적혀 있으면 계약서 일정과 견준다", () => {
    // 2026년 6월은 평일이 22일이라 176시간
    expect(pick(runMonthly({ work_hours: 176 }), "P4").summary).toBe("명세서 근무시간이 계약서 일정과 비슷해요.");
    expect(pick(runMonthly({ work_hours: 120 }), "P4").status).toBe("check");
  });
  it("P7: 월급은 정해진 금액이라 계산방법(시급과 근무시간)을 요구하지 않는다", () => {
    const p7 = pick(runMonthly({ work_hours: null }), "P7");
    expect(p7.status).toBe("ok");
    expect(p7.detail).not.toContain("지급일, 임금 총액, 항목별 금액, 계산방법");
    expect(pick(runMonthly({ pay_date: null }), "P7").missing).toEqual(["임금 지급일"]);
  });
});

// ── 일급 계약 ──
// 토·일 09:00~18:00(휴게 1시간) 하루 8시간, 주 16시간. 일급 100,000원이면 시간당 12,500원이고 1주 주휴수당은 40,000원이다.
// 2026년 6월은 토요일 4번, 일요일 4번이라 근무일이 8일이다.
const weekend = (d: "토" | "일", end = "18:00") => ({ day: d, start: "09:00", end, break_minutes: 60 });
const dailyContract: ContractForPayslip = {
  contract_period: { start: "2026-03-07", end: null, indefinite: true },
  wage: { type: "daily", amount: 100_000, weekly_holiday_pay: "separate", other_pay: false, overtime_included: false },
  probation: { exists: false, months: null, wage_rate: null },
  schedule: [weekend("토"), weekend("일")],
  schedule_fixed: true,
};
const dailyPayslip: PayslipExtraction = {
  is_payslip: true,
  work_month: { year: 2026, month: 6 },
  pay_date: "2026-07-05",
  hourly_wage: null,
  daily_wage: 100_000,
  work_hours: null,
  work_days: 8,
  earnings: [earning("base", 800_000, "일급"), earning("weekly_holiday", 160_000, "주휴수당")],
  deductions: [{ name: "고용보험", kind: "employment_insurance", amount: 8_640 }],
  gross_total: 960_000,
  deduction_total: 8_640,
  net_pay: 951_360,
  tax_notes: [],
  low_confidence_fields: [],
};
const runDaily = (p: Partial<PayslipExtraction> = {}, c: Partial<ContractForPayslip> = {}, wage: MonthlyWage = {}) =>
  record(checkPayslip({ contract: { ...dailyContract, ...c, wage: { ...dailyContract.wage, ...wage } }, payslip: { ...dailyPayslip, ...p } }));

describe("일급 계약: 대조 항목", () => {
  it("일급, 기본급 계산, 주휴수당, 근무일수를 본다", () => {
    const r = runDaily();
    expect(r.results.map((x) => x.id).sort()).toEqual(["P1", "P2", "P3", "P4", "P5", "P6", "P7"]);
    expect(pick(r, "P1").title).toBe("일급");
    expect(pick(r, "P4").title).toBe("근무일수");
    expect(r.results.every((x) => x.status === "ok")).toBe(true);
    expect(r.notice).toBeUndefined();
  });
});

describe("P1 일급", () => {
  it("계약서 일급과 최저시급 이상이면 문제 없음", () => {
    const p1 = pick(runDaily(), "P1");
    expect(p1.status).toBe("ok");
    expect(p1.summary).toBe("명세서 일급 100,000원은 계약서 일급과 2026년 최저시급 이상이에요.");
    expect(p1.detail).toContain("시간당 12,500원");
  });
  it("계약서 일급보다 낮으면 문제이고, 근무일수만큼 덜 받은 금액을 계산한다", () => {
    const r = runDaily({ daily_wage: 90_000, earnings: [earning("base", 720_000), earning("weekly_holiday", 160_000)], gross_total: 880_000, net_pay: 871_360 });
    const p1 = pick(r, "P1");
    expect(p1.status).toBe("problem");
    expect(p1.shortfall).toBe(80_000);
    expect(p1.amount?.label).toBe("계약서 일급 기준 덜 받은 금액");
  });
  it("시간당으로 바꾼 금액이 일한 해 최저시급보다 낮으면 문제", () => {
    // 80,000원 ÷ 8시간 = 10,000원 < 10,320원. 8시간이면 82,560원 이상이어야 한다
    const r = runDaily({ daily_wage: 80_000, earnings: [earning("base", 640_000)], gross_total: 640_000, net_pay: 631_360 }, {}, { amount: 80_000, weekly_holiday_pay: "included" });
    const p1 = pick(r, "P1");
    expect(p1.status).toBe("problem");
    expect(p1.summary).toContain("시간당 10,000원");
    expect(p1.shortfall).toBe(2_560 * 8);
  });
  it("일급이 안 적혀 있으면 기본급 ÷ 근무일수로 구하고 그 사실을 알린다", () => {
    const p1 = pick(runDaily({ daily_wage: null }), "P1");
    expect(p1.status).toBe("ok");
    expect(p1.premise).toContain("기본급을 근무일수로 나눠");
  });
  it("일급도 근무일수도 없으면 계약서 일급으로 며칠치인지 어림해 알려 준다", () => {
    const p1 = pick(runDaily({ daily_wage: null, work_days: null }), "P1");
    expect(p1.status).toBe("check");
    expect(p1.summary).toContain("계약서 일급은 100,000원");
    expect(p1.detail).toContain("약 8일 치");
    expect(p1.shortfall).toBeUndefined();
  });
  it("근무일마다 근로시간이 다르면 가장 긴 날을 기준으로 보고, 한 달 금액은 계산하지 않는다", () => {
    // 토 8시간, 일 5시간. 80,000원은 8시간 일하는 토요일 기준으로 시간당 10,000원
    const r = runDaily({ daily_wage: 80_000, earnings: [earning("base", 640_000)], gross_total: 640_000, net_pay: 631_360 }, { schedule: [weekend("토"), weekend("일", "15:00")] }, { amount: 80_000 });
    const p1 = pick(r, "P1");
    expect(p1.status).toBe("problem");
    expect(p1.detail).toContain("토요일");
    expect(p1.shortfall).toBeUndefined();
    expect(p1.amount).toEqual({ label: "하루에 부족한 금액", value: 2_560 });
  });
  it("하루 근무 시간을 모르면 최저시급은 확인하지 못했다고 알린다", () => {
    const p1 = pick(runDaily({}, { schedule: [], schedule_fixed: false }), "P1");
    expect(p1.status).toBe("check");
    expect(p1.summary).toContain("하루 근무 시간");
  });
  it("요일 없이 적힌 하루 근무 시각이나 하루 근로시간으로도 계산한다", () => {
    const times = { schedule: [], schedule_fixed: null, daily_schedule: { start: "09:00", end: "18:00", break_minutes: 60 } };
    expect(pick(runDaily({}, times), "P1").status).toBe("ok");
    expect(pick(runDaily({}, { schedule: [], schedule_fixed: null, daily_work_hours: 8 }), "P1").detail).toContain("시간당 12,500원");
  });
  it("명세서가 시급으로 계산돼 있으면 시급으로 견준다", () => {
    const hourly = { daily_wage: null, work_days: null, hourly_wage: 12_500, work_hours: 64 };
    expect(pick(runDaily(hourly), "P1").status).toBe("ok");
    const low = pick(runDaily({ ...hourly, hourly_wage: 10_000, earnings: [earning("base", 640_000)], gross_total: 640_000, net_pay: 631_360 }), "P1");
    expect(low.status).toBe("problem");
    expect(low.shortfall).toBe(320 * 64);
  });
  it("실제 명세서처럼 근로일수 1, 근무시간 0.00으로 적혀 있어도 0으로 나누지 않는다", () => {
    const r = runDaily(
      { daily_wage: null, work_days: 1, work_hours: 0, earnings: [earning("base", 78_700, "정상근로")], gross_total: 78_700, deduction_total: 700, net_pay: 78_000, deductions: [{ name: "고용보험", kind: "employment_insurance", amount: 700 }] },
      {},
      { amount: 78_700 },
    );
    expect(pick(r, "P1").status).toBe("problem"); // 78,700 ÷ 8시간 = 9,837원 < 10,320원
    expect(Number.isFinite(pick(r, "P1").shortfall)).toBe(true);
  });
});

describe("일급 계약의 기본급 계산·주휴수당·근무일수·필수 기재사항", () => {
  it("P2: 일급 × 근무일수와 기본급이 맞는지 본다", () => {
    expect(pick(runDaily(), "P2").summary).toBe("기본급이 일급 × 근무일수와 맞아요.");
    const less = pick(runDaily({ earnings: [earning("base", 700_000), earning("weekly_holiday", 160_000)], gross_total: 860_000, net_pay: 851_360 }), "P2");
    expect(less.status).toBe("problem");
    expect(less.shortfall).toBe(100_000);
    expect(pick(runDaily({ daily_wage: null }), "P2").status).toBe("check");
  });
  it("P3: 일급을 시간당으로 바꿔 4주치 주휴수당을 계산한다", () => {
    expect(pick(runDaily(), "P3").status).toBe("ok");
    const none = pick(runDaily({ earnings: [earning("base", 800_000)], gross_total: 800_000, net_pay: 791_360 }), "P3");
    expect(none.status).toBe("problem");
    expect(none.shortfall).toBe(160_000);
    expect(none.detail).toContain("시간당 12,500원");
  });
  it("P3: 근무일마다 근로시간이 다르면 금액을 계산하지 않고 확인 필요", () => {
    const p3 = pick(runDaily({ earnings: [earning("base", 800_000)], gross_total: 800_000, net_pay: 791_360 }, { schedule: [weekend("토"), weekend("일", "17:00")] }), "P3");
    expect(p3.status).toBe("check");
    expect(p3.shortfall).toBeUndefined();
  });
  it("P3: 계약기간이 일주일이 안 되는 일용직은 계속 일했을 때만 주휴수당이 생긴다고 알린다", () => {
    const oneDay = {
      contract_period: { start: "2026-06-06", end: "2026-06-06", indefinite: false },
      schedule: [],
      schedule_fixed: null,
      daily_work_hours: 8,
    };
    const p3 = pick(runDaily({ work_days: 1, earnings: [earning("base", 100_000)], gross_total: 100_000, net_pay: 91_360 }, oneDay, { weekly_holiday_pay: null }), "P3");
    expect(p3.status).toBe("check");
    expect(p3.summary).toContain("계약기간이 1일");
  });
  it("P3: 일하는 날을 그때그때 정하는 계약은 주 근무시간을 몰라 확인 필요", () => {
    const p3 = pick(runDaily({}, { schedule: [], schedule_fixed: false, daily_work_hours: 8 }), "P3");
    expect(p3.status).toBe("check");
    expect(p3.detail).toContain("일주일 이상 계속 일하고");
  });
  it("P4: 계약서 근무 요일대로 센 날 수와 명세서 근무일수를 견준다", () => {
    expect(pick(runDaily(), "P4").summary).toBe("명세서 근무일수가 계약서 일정과 비슷해요.");
    const fewer = pick(runDaily({ work_days: 5 }), "P4");
    expect(fewer.status).toBe("check");
    expect(fewer.summary).toContain("3일 적어요");
    expect(fewer.amount).toEqual({ label: "차이 나는 날의 급여", value: 300_000 });
    // 하루 차이는 공휴일로 보고 넘어간다
    expect(pick(runDaily({ work_days: 7 }), "P4").status).toBe("ok");
  });
  it("P4: 근무 요일이 정해져 있지 않거나 근무일수가 없으면 확인 필요", () => {
    expect(pick(runDaily({}, { schedule: [], schedule_fixed: false, daily_work_hours: 8 }), "P4").status).toBe("check");
    expect(pick(runDaily({ work_days: null }), "P4").summary).toBe("명세서에 근무일수가 안 보여요.");
  });
  it("P7: 일급과 근무일수가 있으면 계산방법이 있는 것으로 본다", () => {
    expect(pick(runDaily(), "P7").status).toBe("ok");
    expect(pick(runDaily({ daily_wage: null }), "P7").missing).toEqual(["계산방법(일급과 근무일수)"]);
  });
});

describe("대조 API 입력 검사", () => {
  it("정상 명세서는 통과", () => {
    expect(CheckablePayslipSchema.safeParse(payslip).success).toBe(true);
  });
  it("13월, 음수 금액, 없는 날짜는 거부", () => {
    expect(CheckablePayslipSchema.safeParse({ ...payslip, work_month: { year: 2023, month: 13 } }).success).toBe(false);
    expect(CheckablePayslipSchema.safeParse({ ...payslip, net_pay: -1 }).success).toBe(false);
    expect(CheckablePayslipSchema.safeParse({ ...payslip, pay_date: "2023-02-30" }).success).toBe(false);
  });
});

describe("법적 근거 페이지와 대조 결과 카드의 조문이 같다", () => {
  it("조문마다 그 조문을 쓰는 대조 항목의 근거(PAYSLIP_BASIS)에 조 번호가 나온다", async () => {
    const { PAYSLIP_LEGAL_SOURCES } = await import("./legal-sources");
    const { PAYSLIP_BASIS, PAYSLIP_BASIS_CONVERTED } = await import("./standards");
    // 환산 조문(최저임금법 제5조의2 등)은 월급·일급 계약의 근거(PAYSLIP_BASIS_CONVERTED)에만 나온다
    const converted: Partial<Record<string, string>> = PAYSLIP_BASIS_CONVERTED;
    for (const source of PAYSLIP_LEGAL_SOURCES) {
      for (const a of source.articles) {
        for (const r of a.rules) expect(`${PAYSLIP_BASIS[r]} ${converted[r] ?? ""}`, `${r}에 ${source.name} ${a.jo}`).toContain(a.jo);
      }
    }
  });
  it("월급·일급 계약의 결과 카드는 환산 조문이 들어간 근거를 쓴다", async () => {
    const { PAYSLIP_BASIS, PAYSLIP_BASIS_CONVERTED } = await import("./standards");
    for (const r of [runMonthly(), runDaily()]) {
      expect(pick(r, "P1").basis).toBe(PAYSLIP_BASIS_CONVERTED.P1);
      expect(pick(r, "P3").basis).toBe(PAYSLIP_BASIS_CONVERTED.P3);
      expect(pick(r, "P7").basis).toBe(PAYSLIP_BASIS.P7);
    }
    expect(pick(run(), "P1").basis).toBe(PAYSLIP_BASIS.P1);
    expect(pick(run(), "P3").basis).toBe(PAYSLIP_BASIS.P3);
  });

  it("모든 대조 항목에 근거 조문이 하나 이상 있고, 이름은 결과 카드 제목과 같다", async () => {
    const { PAYSLIP_LEGAL_SOURCES, PAYSLIP_RULE_TITLES } = await import("./legal-sources");
    const used = new Set(PAYSLIP_LEGAL_SOURCES.flatMap((s) => s.articles.flatMap((a) => a.rules)));
    expect([...used].sort()).toEqual(["P1", "P2", "P3", "P4", "P5", "P6", "P7"]);
    // 시급(P1)과 근무시간(P4)은 임금 형태마다 카드 제목이 달라서 이름에 모두 들어 있다
    for (const result of [run(), runMonthly(), runDaily()]) {
      for (const r of result.results) expect([PAYSLIP_RULE_TITLES[r.id], ...PAYSLIP_RULE_TITLES[r.id].split("·")]).toContain(r.title);
    }
  });
});

// D 묶음: 사장님께 보낼 문장 (docs/plan-sentences.md 4.2절 분류, 5.1절 문구)
describe("사장님께 보낼 문장", () => {
  it("최저시급보다 낮으면 덜 받은 금액을 넣어 고쳐 달라고 한다", () => {
    const r = pick(run({ hourly_wage: 9000 }), "P1");
    expect(r.status).toBe("problem");
    expect(r.request).toBe(PAYSLIP_FIX.belowMinWage("시급", false, (9620 - 9000) * 76));
    expect(r.request).toContain("제가 계산해 보니 47,120원 차이가 나는데,");
  });

  it("계약서보다 낮으면 계약서대로 고쳐 달라고 한다", () => {
    const r = pick(run({ hourly_wage: 10_000 }, { wage: { ...contract.wage, amount: 11_000 } }), "P1");
    expect(r.request).toBe(PAYSLIP_FIX.belowContract("시급", 76_000));
  });

  it("덜 받은 금액을 계산하지 못했으면 금액 없는 문장을 쓴다", () => {
    for (const request of [
      PAYSLIP_FIX.belowMinWage("시급", false, undefined),
      PAYSLIP_FIX.belowMinWage("일급", true, undefined),
      PAYSLIP_FIX.belowContract("월급", 0),
    ]) {
      expect(request).not.toContain("차이");
      expect(request).not.toMatch(/undefined|0원/);
      expect(request).toMatch(/요\. (최저시급에 맞게|계약서대로) 고쳐 주실 수 있을까요\? 감사합니다!$/);
    }
    expect(PAYSLIP_FIX.belowMinWage("일급", true, 10_000)).toContain("일급을 시간당으로 계산해 보니 최저시급보다 낮은 것 같아서요.");
  });

  it("월급은 계약서 금액과 최저임금 두 판정 가운데 앞세운 쪽의 문장을 쓴다", () => {
    const r = pick(runMonthly(basePay(2_000_000)), "P1");
    expect(r.status).toBe("problem");
    expect(r.request).toBeDefined();
    expect(r.request).toContain(formatWon(r.shortfall!));
    expect(r.summary.includes("계약서 월급") === r.request!.includes("계약서에 적힌")).toBe(true);
  });

  it("3.3%를 떼면 세금·4대보험을 어떻게 처리하는지 묻는다", () => {
    const r = pick(run({ deductions: [{ name: "소득세", kind: "income_tax", amount: 28_190 }], deduction_total: 28_190, net_pay: 826_066, tax_notes: ["3.3%"] }), "P6");
    expect(r.request).toBe(PAYSLIP_ASK.taxMethod());
  });

  it("합계가 다르면 묻고, 합계를 못 읽었으면 문장이 없다", () => {
    expect(pick(run({ net_pay: 700_000 }), "P5").request).toBe(PAYSLIP_ASK.totalsMismatch());
    const unread = pick(run({ net_pay: null }), "P5");
    expect(unread.status).toBe("check");
    expect(unread.request).toBeUndefined();
  });

  it("빠진 항목은 괄호 설명 없는 짧은 이름으로 말한다", () => {
    const r = pick(run({ pay_date: null }), "P7");
    expect(r.request).toBe(PAYSLIP_ASK.missingItems(["지급일"]));
  });

  it("모든 문장은 '사장님,'으로 시작해 '감사합니다!'로 끝나고, '기준과 달라요'에는 모두 문장이 있다", () => {
    let requests = 0;
    for (const { results } of seen) {
      for (const r of results) {
        const where = `${r.id} ${r.summary}`;
        if (r.status === "ok") expect(r.request, where).toBeUndefined();
        if (r.status === "problem") {
          expect(r.request, where).toBeDefined();
          if (r.shortfall != null && r.shortfall > 0) expect(r.request, where).toContain(formatWon(r.shortfall));
        }
        if (!r.request) continue;
        requests++;
        expect(r.request.startsWith("사장님, "), where).toBe(true);
        expect(r.request.endsWith("감사합니다!"), where).toBe(true);
        expect(r.request, where).not.toMatch(/undefined|NaN|null|\$\{|\(|  |에 항목이/);
        expect(r.request.split(/(?<=[.?!])\s/).length, where).toBeLessThanOrEqual(3);
      }
    }
    expect(requests).toBeGreaterThan(50);
  });
});
