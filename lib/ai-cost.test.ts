import { describe, expect, it } from "vitest";
import { costUsd, modelKey } from "./ai-cost";

describe("AI 예상 비용", () => {
  it("부르는 곳마다 다른 모델 이름을 한 이름으로 맞춘다", () => {
    expect(modelKey("anthropic/claude-sonnet-5.5")).toBe("claude-sonnet-5-5");
    expect(modelKey("claude-sonnet-5-5")).toBe("claude-sonnet-5-5");
    expect(modelKey("claude-haiku-5-5-20261001")).toBe("claude-haiku-5-5");
    expect(modelKey("Anthropic/Claude-Opus-5.5")).toBe("claude-opus-5-5");
  });

  it("토큰 수에 100만 토큰당 단가를 곱한다", () => {
    // Sonnet 5.5: 입력 $2, 출력 $10
    expect(costUsd("anthropic/claude-sonnet-5.5", 1_000_000, 0)).toBe(2);
    expect(costUsd("anthropic/claude-sonnet-5.5", 7716, 180)).toBeCloseTo(0.017232, 6);
    // Haiku 5.5: 입력 $0.1, 출력 $0.5
    expect(costUsd("claude-haiku-5-5", 10_000, 1_000)).toBeCloseTo(0.0015, 6);
  });

  it("단가를 모르는 모델은 0이 아니라 null이다", () => {
    expect(costUsd("gpt-9", 1000, 1000)).toBeNull();
    // 이름이 비슷해도 다른 모델이면 단가를 빌려 쓰지 않는다
    expect(costUsd("claude-sonnet-5-50", 1000, 1000)).toBeNull();
    expect(modelKey("gpt-9")).toBe("gpt-9");
  });
});
