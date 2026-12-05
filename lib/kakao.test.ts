import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodeState, encodeState, KakaoError, safeNextPath, unlinkKakaoUser } from "./kakao";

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

describe("탈퇴할 때 카카오 연결 끊기", () => {
  type Call = { url: string; init: RequestInit };
  let calls: Call[];
  let status: number;

  beforeEach(() => {
    calls = [];
    status = 200;
    vi.stubEnv("KAKAO_ADMIN_KEY", "admin_test");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ id: 12345 }), { status });
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("어드민 키로 회원번호를 지정해 끊는다", async () => {
    await unlinkKakaoUser("kakao:12345");
    expect(calls[0].url).toBe("https://kapi.kakao.com/v1/user/unlink");
    expect(calls[0].init.method).toBe("POST");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("KakaoAK admin_test");
    const body = new URLSearchParams(String(calls[0].init.body));
    expect(body.get("target_id_type")).toBe("user_id");
    expect(body.get("target_id")).toBe("12345");
  });

  it("어드민 키가 없거나 카카오 회원번호가 아니면 요청하지 않는다", async () => {
    await expect(unlinkKakaoUser("naver:1")).rejects.toBeInstanceOf(KakaoError);
    vi.stubEnv("KAKAO_ADMIN_KEY", "");
    await expect(unlinkKakaoUser("kakao:12345")).rejects.toBeInstanceOf(KakaoError);
    expect(calls).toHaveLength(0);
  });

  it("카카오가 실패를 돌려주면 오류", async () => {
    status = 401;
    await expect(unlinkKakaoUser("kakao:12345")).rejects.toBeInstanceOf(KakaoError);
  });
});
