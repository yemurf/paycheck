import { describe, expect, it } from "vitest";
import type { PayslipExtraction } from "../../lib/payslip-schema";
import { CheckablePayslipSchema } from "../../lib/payslip-schema";
import { scheduledMinutesInMonth } from "./helpers";
import { checkPayslip } from "./index";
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

const run = (p: Partial<PayslipExtraction> = {}, c: Partial<ContractForPayslip> = {}, weeklyHours?: number) =>
  checkPayslip({ contract: { ...contract, ...c }, payslip: { ...payslip, ...p }, weeklyHours });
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
    expect(r.detail).not.toContain("시간치");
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
  it("시급 계약이 아니면 금액 대조를 건너뛰고 안내한다", () => {
    const r = run({}, { wage: { type: "monthly", amount: 2_000_000, weekly_holiday_pay: null } });
    expect(r.results.map((x) => x.id).sort()).toEqual(["P5", "P6", "P7"]);
    expect(r.notice).toBeTruthy();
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
    const { PAYSLIP_BASIS } = await import("./standards");
    for (const source of PAYSLIP_LEGAL_SOURCES) {
      for (const a of source.articles) {
        for (const r of a.rules) expect(PAYSLIP_BASIS[r], `${r}에 ${source.name} ${a.jo}`).toContain(a.jo);
      }
    }
  });

  it("모든 대조 항목에 근거 조문이 하나 이상 있고, 이름은 결과 카드 제목과 같다", async () => {
    const { PAYSLIP_LEGAL_SOURCES, PAYSLIP_RULE_TITLES } = await import("./legal-sources");
    const used = new Set(PAYSLIP_LEGAL_SOURCES.flatMap((s) => s.articles.flatMap((a) => a.rules)));
    expect([...used].sort()).toEqual(["P1", "P2", "P3", "P4", "P5", "P6", "P7"]);
    for (const r of checkPayslip({ contract, payslip }).results) expect(PAYSLIP_RULE_TITLES[r.id]).toBe(r.title);
  });
});
