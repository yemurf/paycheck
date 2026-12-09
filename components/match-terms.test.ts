import { describe, expect, it } from "vitest";
import { matchTerms } from "./match-terms";

const noProbation = { exists: false, months: null, wage_rate: null };
const hourly = (over: Partial<Parameters<typeof matchTerms>[0]> = {}) =>
  matchTerms({
    wage: { type: "hourly", amount: 10_320, weekly_holiday_pay: "separate" },
    weeklyMinutes: 15 * 60,
    probation: noProbation,
    ...over,
  });

describe("내 계약서 카드의 급여명세서 대조 기준", () => {
  it("시급 계약은 시급, 주 근로시간, 주휴수당을 보여준다", () => {
    const terms = hourly();
    expect(terms.title).toBe("이 조건대로 받았는지 확인해요");
    expect(terms.rows).toEqual([
      { label: "시급", value: "10,320원" },
      { label: "주 근로시간", value: "15시간" },
      { label: "주휴수당", value: "따로 지급" },
    ]);
    expect(terms.notes).toEqual([]);
  });

  it("수습 중 급여를 줄이면 수습 줄을 더한다", () => {
    const terms = hourly({ probation: { exists: true, months: 3, wage_rate: 0.9 } });
    expect(terms.rows.at(-1)).toEqual({ label: "수습", value: "3개월 · 급여 90%" });
  });

  it("수습은 있지만 급여를 줄이지 않으면 급여 그대로, 비율을 모르면 모른다고 말한다", () => {
    expect(hourly({ probation: { exists: true, months: 1, wage_rate: 1 } }).rows.at(-1)?.value).toBe("1개월 · 급여 그대로");
    expect(hourly({ probation: { exists: true, months: null, wage_rate: null } }).rows.at(-1)?.value).toBe("급여 비율 모름");
  });

  it("모르는 값은 지어내지 않고 모른다고 보여준다", () => {
    const terms = hourly({ wage: { type: "hourly", amount: null, weekly_holiday_pay: null }, weeklyMinutes: null });
    expect(terms.rows.map((r) => r.value)).toEqual(["모름", "모름", "계약서에 언급 없음"]);
  });

  it("주 근로시간은 분까지 보여준다", () => {
    expect(hourly({ weeklyMinutes: 15 * 60 + 30 }).rows[1].value).toBe("15시간 30분");
  });

  it("월급·일급 계약도 시급 계약처럼 대조 기준을 보여준다", () => {
    const monthly = matchTerms({
      wage: { type: "monthly", amount: 2_156_880, weekly_holiday_pay: null },
      weeklyMinutes: 40 * 60,
      probation: noProbation,
    });
    expect(monthly.title).toBe("이 조건대로 받았는지 확인해요");
    expect(monthly.rows).toEqual([
      { label: "월급", value: "2,156,880원" },
      { label: "주 근로시간", value: "40시간" },
      // 월급은 계약서에 따로 적지 않아도 주휴수당이 들어 있는 금액으로 보고 대조한다
      { label: "주휴수당", value: "월급에 포함으로 계산" },
    ]);
    expect(monthly.notes).toEqual([]);

    const daily = matchTerms({
      wage: { type: "daily", amount: 90_000, weekly_holiday_pay: "included" },
      weeklyMinutes: null,
      probation: noProbation,
    });
    expect(daily.rows).toEqual([
      { label: "일급", value: "90,000원" },
      { label: "주 근로시간", value: "모름" },
      { label: "주휴수당", value: "일급에 포함" },
    ]);
    expect(daily.notes).toEqual([]);
  });

  it("급여 형태를 모르거나 기타이면 금액을 대조하지 않는다고 그 이유와 함께 미리 알린다", () => {
    const unknown = matchTerms({
      wage: { type: null, amount: 50_000, weekly_holiday_pay: null },
      weeklyMinutes: null,
      probation: noProbation,
    });
    expect(unknown.rows).toEqual([{ label: "급여", value: "50,000원" }]);
    expect(unknown.notes[0]).toContain("급여 형태를 몰라서");

    const other = matchTerms({
      wage: { type: "other", amount: null, weekly_holiday_pay: null },
      weeklyMinutes: null,
      probation: noProbation,
    });
    expect(other.title).toBe("계약 내용");
    expect(other.rows).toEqual([{ label: "급여", value: "모름" }]);
    expect(other.notes).toEqual([
      "시급·월급·일급 계약이 아니라서 합계, 공제, 필수 기재사항만 확인해요.",
      "계약한 금액대로 받았는지는 확인하지 못해요.",
    ]);
  });
});
