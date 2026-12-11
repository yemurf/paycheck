import { describe, expect, it } from "vitest";
import { initialOf, periodText, PROVIDER_NAME, providerOf, rowCounts } from "./summary";

describe("로그인 수단", () => {
  it("회원 번호의 앞말로 카카오와 구글을 가린다", () => {
    expect(providerOf("kakao:1234567890")).toBe("kakao");
    expect(providerOf("google:109876543210987654321")).toBe("google");
  });

  it("앞말이 없는 옛 번호는 카카오로 본다", () => {
    expect(providerOf("1234567890")).toBe("kakao");
  });

  it("글 속에서는 한글 이름으로 부른다", () => {
    expect(PROVIDER_NAME[providerOf("google:1")]).toBe("구글");
    expect(PROVIDER_NAME[providerOf("kakao:1")]).toBe("카카오");
  });
});

describe("프로필 첫 글자", () => {
  it("이름의 첫 글자를 쓴다", () => {
    expect(initialOf("지수")).toBe("지");
    expect(initialOf("  yejin ")).toBe("y");
  });

  it("이모지로 시작하는 이름도 한 글자로 자른다", () => {
    expect(initialOf("👩‍💻개발자")).toBe("👩‍💻");
  });

  it("이름이 없으면 null", () => {
    expect(initialOf(null)).toBeNull();
    expect(initialOf("   ")).toBeNull();
  });
});

describe("계약서 한 줄에 적는 개수", () => {
  it("기준과 달라요, 확인 필요 가운데 있는 것만 순서대로", () => {
    expect(rowCounts({ problem: 1, check: 2, ok: 4 })).toEqual(["problem", "check"]);
    expect(rowCounts({ problem: 0, check: 3, ok: 4 })).toEqual(["check"]);
    expect(rowCounts({ problem: 2, check: 0, ok: 5 })).toEqual(["problem"]);
  });

  it("문제 없음만 있으면 비운다 (화면은 '문제 없어요'라고 적는다)", () => {
    expect(rowCounts({ problem: 0, check: 0, ok: 7 })).toEqual([]);
  });
});

describe("계약 기간", () => {
  it("시작일과 종료일을 점으로 적는다", () => {
    expect(periodText({ start: "2026-09-01", end: "2027-02-28", indefinite: false })).toBe("2026.09.01 – 2027.02.28");
  });

  it("기간을 정하지 않은 계약", () => {
    expect(periodText({ start: "2026-09-01", end: null, indefinite: true })).toBe("2026.09.01부터 · 기간 정함 없음");
  });

  it("모르는 날짜는 모른다고 적는다", () => {
    expect(periodText({ start: null, end: null, indefinite: false })).toBe("시작일 모름 – 종료일 모름");
  });
});
