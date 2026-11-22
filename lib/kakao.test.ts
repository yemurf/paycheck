import { describe, expect, it } from "vitest";
import { decodeState, encodeState, safeNextPath } from "./kakao";

const ORIGIN = "https://paycheck.example";

describe("로그인 뒤 돌아갈 경로", () => {
  it("우리 사이트 안의 경로는 그대로 둔다", () => {
    expect(safeNextPath("/my")).toBe("/my");
    expect(safeNextPath("/check?step=2#top")).toBe("/check?step=2#top");
    expect(safeNextPath("/")).toBe("/");
  });

  it("없거나 경로가 아니면 랜딩으로", () => {
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath("")).toBe("/");
    expect(safeNextPath("my")).toBe("/");
    expect(safeNextPath("https://evil.example/")).toBe("/");
    expect(safeNextPath(123 as unknown as string)).toBe("/");
  });

  // 브라우저와 new URL()은 탭·줄바꿈을 지우고 \를 /로 읽는다. 글자만 보고 검사하면 이 값들이 //evil.example이 된다.
  const tricky = [
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "\t//evil.example",
    "/\t\\evil.example",
    "/.//evil.example",
    "/x/..//evil.example",
    "///evil.example",
  ];
  it.each(tricky)("다른 사이트로 풀리는 값은 받지 않는다: %j", (value) => {
    const next = safeNextPath(value);
    expect(new URL(next, ORIGIN).origin).toBe(ORIGIN);
  });

  it("쿠키에 담긴 경로도 같은 검사를 거친다", () => {
    const raw = encodeState({ state: "s", next: "/\t/evil.example" });
    const next = decodeState(raw)!.next;
    expect(new URL(next, ORIGIN).origin).toBe(ORIGIN);
    expect(decodeState(encodeState({ state: "s", next: "/my" }))!.next).toBe("/my");
  });
});
