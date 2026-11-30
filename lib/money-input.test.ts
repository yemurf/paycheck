import { describe, expect, it } from "vitest";
import { formatMoneyText, moneyCaret } from "./money-input";

describe("formatMoneyText", () => {
  it("세 자리마다 쉼표를 넣는다", () => {
    expect(formatMoneyText("165000")).toBe("165,000");
    expect(formatMoneyText("1234567")).toBe("1,234,567");
    expect(formatMoneyText("999")).toBe("999");
  });

  it("이미 쉼표가 있어도 다시 맞춘다", () => {
    expect(formatMoneyText("16,5000")).toBe("165,000");
    expect(formatMoneyText("1,234,5678")).toBe("12,345,678");
  });

  it("숫자가 아닌 글자와 앞의 0은 버린다", () => {
    expect(formatMoneyText("12a3원")).toBe("123");
    expect(formatMoneyText("05")).toBe("5");
    expect(formatMoneyText("0")).toBe("0");
    expect(formatMoneyText("")).toBe("");
    expect(formatMoneyText("abc")).toBe("");
  });
});

describe("moneyCaret", () => {
  it("맨 뒤에 이어 쓰면 커서도 맨 뒤에 둔다", () => {
    expect(moneyCaret("1234", 4)).toBe(5); // 1,234|
    expect(moneyCaret("165,0000", 8)).toBe(9); // 1,650,000|
  });

  it("가운데를 고치면 커서 앞 숫자 개수를 지킨다", () => {
    expect(moneyCaret("19,234", 2)).toBe(2); // 19|,234 (1 뒤에 9를 넣음)
    expect(moneyCaret("1,34", 2)).toBe(1); // 1|34 (2를 지움)
    expect(moneyCaret("1234,567", 1)).toBe(1); // 1|,234,567 (맨 앞에 1을 넣음)
  });

  it("쉼표를 지우면 쉼표는 다시 생기고 커서만 그 앞으로 간다", () => {
    expect(formatMoneyText("1234")).toBe("1,234");
    expect(moneyCaret("1234", 1)).toBe(1); // 1|,234
  });

  it("앞의 0을 떼면 커서도 그만큼 당긴다", () => {
    expect(moneyCaret("05", 2)).toBe(1); // 5|
    expect(moneyCaret("0", 1)).toBe(1); // 0|
    expect(moneyCaret("", 0)).toBe(0);
  });
});
