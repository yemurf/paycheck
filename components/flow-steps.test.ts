import { describe, expect, it } from "vitest";
import { CONTRACT_STEPS, PAYSLIP_STEPS, stepCaption, stepSpoken } from "./flow-steps";

describe("점검 흐름 단계", () => {
  it.each([
    ["근로계약서 점검", CONTRACT_STEPS],
    ["급여명세서 대조", PAYSLIP_STEPS],
  ])("%s은 사진 올리기 → 읽은 내용 확인 → 결과, 세 단계다", (_, steps) => {
    expect([steps.upload, steps.confirm, steps.result].map((s) => s.at)).toEqual([1, 2, 3]);
    expect([steps.upload, steps.confirm, steps.result].every((s) => s.of === 3)).toBe(true);
  });

  it("급여명세서 1단계 이름에 가게 고르기를 적지 않는다(이 화면에서 고르지 않는다)", () => {
    expect(PAYSLIP_STEPS.upload.label).toBe("사진 올리기");
  });

  it("막대 밑 글씨는 숫자만, 낭독기는 몇 단계 중 몇 단계로 읽는다", () => {
    expect(stepCaption(CONTRACT_STEPS.confirm)).toBe("2 / 3");
    expect(stepSpoken(CONTRACT_STEPS.confirm)).toBe("3단계 중 2단계");
  });
});
