import { describe, expect, test } from "vitest";
import { isRateLimited } from "./rate-limit";

describe("IP당 분당 제한", () => {
  test("1분에 30번까지 받고 31번째를 막는다", () => {
    const key = "test-limit:1.2.3.4";
    const now = 1_000_000;
    for (let i = 0; i < 30; i++) expect(isRateLimited(key, now + i)).toBe(false);
    expect(isRateLimited(key, now + 30)).toBe(true);
  });

  test("1분이 지나면 다시 받는다", () => {
    const key = "test-window:1.2.3.4";
    const now = 2_000_000;
    for (let i = 0; i < 30; i++) isRateLimited(key, now);
    expect(isRateLimited(key, now + 59_999)).toBe(true);
    expect(isRateLimited(key, now + 60_000)).toBe(false);
  });

  test("API마다 따로 센다", () => {
    const now = 3_000_000;
    for (let i = 0; i < 30; i++) isRateLimited("extract:5.6.7.8", now);
    expect(isRateLimited("extract:5.6.7.8", now)).toBe(true);
    expect(isRateLimited("check:5.6.7.8", now)).toBe(false);
  });
});
