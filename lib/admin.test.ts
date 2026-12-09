import { describe, expect, it } from "vitest";
import { adminIds, isAdmin } from "./admin";

const user = (id: string) => ({ id, name: null });

describe("운영자 확인", () => {
  it("환경변수에 적힌 회원번호만 운영자다", () => {
    expect(isAdmin(user("kakao:111"), "kakao:111,kakao:222")).toBe(true);
    expect(isAdmin(user("kakao:222"), "kakao:111, kakao:222")).toBe(true);
    expect(isAdmin(user("kakao:333"), "kakao:111,kakao:222")).toBe(false);
  });

  it("로그인하지 않았거나 환경변수가 비어 있으면 아무도 운영자가 아니다", () => {
    expect(isAdmin(null, "kakao:111")).toBe(false);
    for (const empty of [undefined, "", " ", ","]) expect(isAdmin(user("kakao:111"), empty)).toBe(false);
  });

  it("숫자만 적어도 카카오 회원번호로 읽고, 그 밖의 모양은 버린다", () => {
    expect(adminIds("111, kakao:222 ,abc,kakao:,*")).toEqual(["kakao:111", "kakao:222"]);
    expect(isAdmin(user("kakao:111"), "111")).toBe(true);
    // 일부만 같은 번호는 통과하지 못한다
    expect(isAdmin(user("kakao:11"), "kakao:111")).toBe(false);
    expect(isAdmin(user("kakao:1111"), "kakao:111")).toBe(false);
  });

  it("구글 회원번호도 적을 수 있고, 숫자만 같은 카카오 번호와는 다른 사람이다", () => {
    expect(adminIds("google:109876543210987654321, kakao:1")).toEqual(["google:109876543210987654321", "kakao:1"]);
    expect(isAdmin(user("google:999"), "google:999")).toBe(true);
    expect(isAdmin(user("google:999"), "999")).toBe(false);
    expect(isAdmin(user("kakao:999"), "google:999")).toBe(false);
  });
});
