import { describe, expect, it } from "vitest";
import { cleanPath, cleanSource, detectSource } from "./visit-source";

describe("유입 경로", () => {
  it("링크에 붙인 utm_source를 먼저 쓴다", () => {
    expect(detectSource("?utm_source=Instagram", "https://www.google.com/", "paycheck-pi.vercel.app")).toBe("instagram");
  });

  it("utm_source가 없으면 들어오기 전 사이트 주소를 쓴다", () => {
    expect(detectSource("", "https://www.google.com/search?q=1", "paycheck-pi.vercel.app")).toBe("google.com");
  });

  it("우리 사이트 안에서 옮겨 온 것이나 정보가 없는 것은 direct", () => {
    expect(detectSource("", "https://paycheck-pi.vercel.app/", "paycheck-pi.vercel.app")).toBe("direct");
    expect(detectSource("", "", "paycheck-pi.vercel.app")).toBe("direct");
  });

  it("이상한 utm_source는 버리고 다음 기준으로 넘어간다", () => {
    expect(detectSource("?utm_source=<script>", "", "paycheck-pi.vercel.app")).toBe("direct");
  });

  it("허용한 글자 40자까지만 받는다", () => {
    expect(cleanSource(" Kakao ")).toBe("kakao");
    expect(cleanSource("a".repeat(41))).toBeNull();
    expect(cleanSource("인스타")).toBeNull();
    expect(cleanSource("a b")).toBeNull();
    expect(cleanSource(null)).toBeNull();
  });

  it("페이지 주소는 쿼리 없는 경로만 받는다", () => {
    expect(cleanPath("/check/sample")).toBe("/check/sample");
    expect(cleanPath("/")).toBe("/");
    expect(cleanPath("/my?login=ok")).toBeNull();
    expect(cleanPath("https://evil.example")).toBeNull();
  });
});
