import { describe, expect, it } from "vitest";
import { MOCK_EXTRACTION } from "../lib/mock-extraction";
import { toSavedContract } from "../lib/saved-results";
import { toConfirmState } from "./saved-edit";

const saved = (overrides: { weeklyHours?: number | null; minor?: boolean } = {}) => ({
  contract: toSavedContract(MOCK_EXTRACTION),
  weeklyHours: null,
  minor: false,
  ...overrides,
});

describe("저장한 계약서를 고치기 화면에 채우기", () => {
  it("저장한 계약 내용을 그대로 채우고, 저장하지 않는 근거 문장과 흐릿한 항목은 빈 목록으로 둔다", () => {
    const state = toConfirmState(saved());
    expect(state.contract).toEqual({ ...MOCK_EXTRACTION, evidence: [], low_confidence_fields: [] });
  });

  it("고치지 않고 다시 저장해도 저장되는 계약 내용이 달라지지 않는다", () => {
    const state = toConfirmState(saved());
    expect(toSavedContract(state.contract)).toEqual(toSavedContract(MOCK_EXTRACTION));
  });

  it("이미 확인받은 급여 금액과 나이는 다시 묻지 않는다", () => {
    expect(toConfirmState(saved()).wageConfirmed).toBe(true);
    expect(toConfirmState(saved({ minor: true })).minor).toBe(true);
    expect(toConfirmState(saved({ minor: false })).minor).toBe(false);
  });

  it("주 근로시간은 입력 칸에 넣을 글자로 바꾸고, 없으면 비워 둔다", () => {
    expect(toConfirmState(saved({ weeklyHours: 12.5 })).weeklyHours).toBe("12.5");
    expect(toConfirmState(saved({ weeklyHours: 0 })).weeklyHours).toBe("0");
    expect(toConfirmState(saved()).weeklyHours).toBe("");
  });
});
