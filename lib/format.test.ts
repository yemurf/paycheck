import { describe, expect, it } from "vitest";
import { koreanDate, savedOn, toNumber } from "./format";

describe("글자로 바꾸기", () => {
  it("날짜를 한국어로 쓴다", () => {
    expect(koreanDate("2027-01-01")).toBe("2027년 1월 1일");
    expect(koreanDate("2026-11-03")).toBe("2026년 11월 3일");
    expect(koreanDate("2026-12-10")).toBe("2026년 12월 10일");
  });

  it("날짜 형식이 아니면 받은 그대로 돌려준다", () => {
    expect(koreanDate("")).toBe("");
    expect(koreanDate("2026-12")).toBe("2026-12");
    expect(koreanDate("2026-11-05T15:30:00Z")).toBe("2026-11-05T15:30:00Z");
  });

  it("저장한 날짜는 한국 시간으로 쓴다", () => {
    expect(savedOn("2026-11-05T15:30:00Z")).toBe("11월 6일"); // 한국은 6일 0시 30분
    expect(savedOn("2026-11-05T14:59:59Z")).toBe("11월 5일");
  });
});

describe("입력 칸의 글자를 숫자로", () => {
  it("쉼표를 빼고 읽는다", () => {
    expect(toNumber("10320")).toBe(10320);
    expect(toNumber("2,156,880")).toBe(2156880);
    expect(toNumber(" 7.5 ")).toBe(7.5);
    expect(toNumber("0")).toBe(0);
  });

  it("빈 칸이거나 숫자가 아니면 null", () => {
    expect(toNumber("")).toBeNull();
    expect(toNumber("   ")).toBeNull();
    expect(toNumber("만원")).toBeNull();
    expect(toNumber("1e999")).toBeNull(); // Infinity
  });
});
