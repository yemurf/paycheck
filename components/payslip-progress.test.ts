import { describe, expect, it } from "vitest";
import { MOCK_PAYSLIP } from "../lib/mock-payslip";
import type { PayslipCheckResult } from "../rules/payslip/types";
import { parsePayslipProgress, serializePayslipProgress, type PayslipProgress } from "./payslip-progress";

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
