import { describe, expect, it } from "vitest";
import { MOCK_PAYSLIP } from "../lib/mock-payslip";
import type { PayslipCheckResult } from "../rules/payslip/types";
import { parsePayslipProgress, serializePayslipProgress, type PayslipProgress } from "./payslip-progress";
import { dropSavedMark } from "./payslip-progress-clear";

const VERSION = "2026-11-25.1";
const CONTRACT = "c1";
const result: PayslipCheckResult = { results: [], shortfall: 0, version: VERSION };

const progress = (overrides: Partial<PayslipProgress> = {}): PayslipProgress => ({
  step: "result",
  payslip: MOCK_PAYSLIP,
  result,
  ...overrides,
});

describe("급여명세서 대조: 새로고침 뒤 이어 보기", () => {
  it("맡긴 그대로 돌려준다", () => {
    expect(parsePayslipProgress(serializePayslipProgress(progress(), CONTRACT), CONTRACT, VERSION)).toEqual(progress());
    const confirming = progress({ step: "confirm", result: null });
    expect(parsePayslipProgress(serializePayslipProgress(confirming, CONTRACT), CONTRACT, VERSION)).toEqual(confirming);
  });

  it("맡긴 게 없거나 깨진 값이면 처음부터", () => {
    expect(parsePayslipProgress(null, CONTRACT, VERSION)).toBeNull();
    expect(parsePayslipProgress("{", CONTRACT, VERSION)).toBeNull();
    expect(parsePayslipProgress("null", CONTRACT, VERSION)).toBeNull();
    expect(parsePayslipProgress(JSON.stringify({ format: 1, contractId: CONTRACT, step: "result" }), CONTRACT, VERSION)).toBeNull();
    expect(parsePayslipProgress(JSON.stringify({ ...progress(), format: 0, contractId: CONTRACT }), CONTRACT, VERSION)).toBeNull();
    expect(parsePayslipProgress(JSON.stringify({ ...progress(), format: 1, contractId: CONTRACT, step: "upload" }), CONTRACT, VERSION)).toBeNull();
    const broken = { ...progress(), format: 1, contractId: CONTRACT, payslip: { ...MOCK_PAYSLIP, earnings: "없음" } };
    expect(parsePayslipProgress(JSON.stringify(broken), CONTRACT, VERSION)).toBeNull();
  });

  it("다른 계약서의 대조 화면에서는 이어 보지 않는다", () => {
    expect(parsePayslipProgress(serializePayslipProgress(progress(), CONTRACT), "c2", VERSION)).toBeNull();
  });

  it("대조 기준이 바뀌었으면 옛 결과는 버리고 확인 화면부터", () => {
    const resumed = parsePayslipProgress(serializePayslipProgress(progress(), CONTRACT), CONTRACT, "2099-01-01.1");
    expect(resumed).toEqual(progress({ step: "confirm", result: null }));
  });

  it("결과 없이 결과 화면이라고 맡겨져 있으면 확인 화면으로", () => {
    const raw = serializePayslipProgress(progress({ result: null }), CONTRACT);
    expect(parsePayslipProgress(raw, CONTRACT, VERSION)?.step).toBe("confirm");
  });
});

describe("급여명세서 대조: 저장 표시", () => {
  const saved = { ...result, saved: { status: "saved" as const, id: "p1", payMonth: "2026-11" } };

  it("저장했는지도 맡겨 두어 새로고침해도 표시가 그대로다", () => {
    const raw = serializePayslipProgress(progress({ result: saved }), CONTRACT);
    expect(parsePayslipProgress(raw, CONTRACT, VERSION)?.result?.saved).toEqual(saved.saved);
  });

  it("저장한 결과를 지우면 맡겨 둔 값에서 저장했어요만 거두고 대조 결과는 남긴다", () => {
    const raw = serializePayslipProgress(progress({ result: saved }), CONTRACT);
    for (const match of [{ id: "p1" }, { contractId: CONTRACT }]) {
      const next = parsePayslipProgress(dropSavedMark(raw, match), CONTRACT, VERSION);
      expect(next?.step).toBe("result");
      expect(next?.result).toEqual(result);
    }
  });

  it("다른 결과나 다른 계약서를 지운 것이면 그대로 둔다", () => {
    const raw = serializePayslipProgress(progress({ result: saved }), CONTRACT);
    expect(dropSavedMark(raw, { id: "p2" })).toBeNull();
    expect(dropSavedMark(raw, { contractId: "c2" })).toBeNull();
    expect(dropSavedMark(serializePayslipProgress(progress(), CONTRACT), { contractId: CONTRACT })).toBeNull();
    expect(dropSavedMark(null, { id: "p1" })).toBeNull();
    expect(dropSavedMark("{", { id: "p1" })).toBeNull();
  });
});
