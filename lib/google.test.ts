import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authorizeUrl, callbackUrl, fetchGoogleUser, GoogleError } from "./google";
import { loginProvider } from "./session";

const ORIGIN = "https://paycheck.example";

describe("구글 로그인 화면 주소", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("회원번호와 이름만 요청하고, 돌아올 주소와 state를 붙인다", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client_test");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret_test");
    const url = new URL(authorizeUrl(ORIGIN, "state123"));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("client_id")).toBe("client_test");
    expect(url.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/api/auth/google/callback`);
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBe("openid profile"); // 이메일은 받지 않는다
    expect(url.searchParams.get("state")).toBe("state123");
    // 비밀값은 주소에 실리지 않는다
    expect(url.toString()).not.toContain("secret_test");
  });

  it("설정이 없으면 오류", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    expect(() => authorizeUrl(ORIGIN, "s")).toThrow(GoogleError);
  });
});

describe("구글 회원 정보 읽기", () => {
  type Call = { url: string; init: RequestInit };
  let calls: Call[];
  let tokenStatus: number;
  let userBody: unknown;

  beforeEach(() => {
    calls = [];
    tokenStatus = 200;
    userBody = { sub: "109876543210987654321", name: "정예진" };
    vi.stubEnv("GOOGLE_CLIENT_ID", "client_test");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret_test");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(JSON.stringify({ access_token: "at_test" }), { status: tokenStatus });
      }
      return new Response(JSON.stringify(userBody), { status: 200 });
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("인가 코드로 토큰을 받고, 토큰으로 회원번호·이름을 읽는다", async () => {
    const user = await fetchGoogleUser(ORIGIN, "code123");
    expect(user).toEqual({ id: "google:109876543210987654321", name: "정예진" });

    const body = new URLSearchParams(String(calls[0].init.body));
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code")).toBe("code123");
    expect(body.get("client_secret")).toBe("secret_test");
    expect(body.get("redirect_uri")).toBe(callbackUrl(ORIGIN));

    expect(calls[1].url).toBe("https://openidconnect.googleapis.com/v1/userinfo");
    expect((calls[1].init.headers as Record<string, string>).Authorization).toBe("Bearer at_test");
  });

  it("이름이 없거나 비어 있으면 null", async () => {
    userBody = { sub: "1", name: "  " };
    expect((await fetchGoogleUser(ORIGIN, "c")).name).toBeNull();
    userBody = { sub: "1" };
    expect((await fetchGoogleUser(ORIGIN, "c")).name).toBeNull();
  });

  it("토큰을 못 받거나 회원번호 모양이 이상하면 오류", async () => {
    tokenStatus = 400;
    await expect(fetchGoogleUser(ORIGIN, "c")).rejects.toBeInstanceOf(GoogleError);
    tokenStatus = 200;
    for (const sub of [undefined, 123, "", "abc", "1:2"]) {
      userBody = { sub, name: "x" };
      await expect(fetchGoogleUser(ORIGIN, "c")).rejects.toBeInstanceOf(GoogleError);
    }
  });
});

describe("어느 로그인으로 만든 회원번호인지", () => {
  it("카카오·구글을 가리고, 그 밖의 모양은 null", () => {
    expect(loginProvider("kakao:12345")).toBe("kakao");
    expect(loginProvider("google:109876543210987654321")).toBe("google");
    for (const id of ["", "naver:1", "google:", "google:abc", "kakao:1x"]) expect(loginProvider(id)).toBeNull();
  });
});
