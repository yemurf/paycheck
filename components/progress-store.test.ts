import { describe, expect, it } from "vitest";
import type { CheckResult } from "../rules";
import type { ConfirmState } from "./ConfirmScreen";
import { freshCountNow, parseProgress, serializeProgress, startFresh, subscribeFresh, type Progress } from "./progress-store";

const VERSION = "2026-11-20.1";
const confirm = { contract: { workplace: "○○카페" }, weeklyHours: "", wageConfirmed: true, minor: false } as unknown as ConfirmState;
const result = { results: [], ruleset: { version: VERSION } } as unknown as CheckResult;
const checkedInput = { contract: confirm.contract, weeklyHours: null, minor: false };

const progress = (overrides: Partial<Progress> = {}): Progress => ({
  step: "result",
  sample: false,
  confirm,
  result,
  checkedInput,
  ...overrides,
});

describe("새로고침 뒤 이어 보기", () => {
  it("맡긴 그대로 돌려준다", () => {
    expect(parseProgress(serializeProgress(progress(), false), false, VERSION)).toEqual(progress());
    const confirming = progress({ step: "confirm", result: null, checkedInput: null });
    expect(parseProgress(serializeProgress(confirming, false), false, VERSION)).toEqual(confirming);
  });

  it("맡긴 게 없거나 깨진 값이면 처음부터", () => {
    expect(parseProgress(null, false, VERSION)).toBeNull();
    expect(parseProgress("{", false, VERSION)).toBeNull();
    expect(parseProgress("null", false, VERSION)).toBeNull();
    expect(parseProgress(JSON.stringify({ format: 1, samplePage: false, step: "result" }), false, VERSION)).toBeNull();
    expect(parseProgress(JSON.stringify({ ...progress(), format: 0, samplePage: false }), false, VERSION)).toBeNull();
    expect(parseProgress(JSON.stringify({ ...progress(), format: 1, samplePage: false, step: "upload" }), false, VERSION)).toBeNull();
  });

  it("샘플 체험 주소와 내 계약서 주소는 서로의 진행 상태를 이어 보지 않는다", () => {
    expect(parseProgress(serializeProgress(progress({ sample: true }), true), false, VERSION)).toBeNull();
    expect(parseProgress(serializeProgress(progress(), false), true, VERSION)).toBeNull();
  });

  it("그사이 판정 기준이 바뀌었으면 옛 결과는 버리고 확인 화면부터", () => {
    const restored = parseProgress(serializeProgress(progress(), false), false, "2026-12-01.1");
    expect(restored).toEqual({ step: "confirm", sample: false, confirm, result: null, checkedInput: null });
  });

  it("결과 화면이라고 적혀 있어도 결과가 없으면 확인 화면으로", () => {
    const restored = parseProgress(serializeProgress(progress({ result: null }), false), false, VERSION);
    expect(restored?.step).toBe("confirm");
  });
});

describe("새 점검 시작", () => {
  it("시작할 때마다 횟수가 오르고, 듣고 있는 화면에 알린다", () => {
    const before = freshCountNow();
    let heard = 0;
    const stop = subscribeFresh(() => {
      heard += 1;
    });
    startFresh();
    expect(freshCountNow()).toBe(before + 1);
    expect(heard).toBe(1);

    // 듣기를 그만둔 화면에는 알리지 않는다 (횟수는 계속 오른다)
    stop();
    startFresh();
    expect(freshCountNow()).toBe(before + 2);
    expect(heard).toBe(1);
  });
});
