// 구글 로그인 (OAuth 2.0 / OpenID Connect, 인가 코드 방식). 카카오 로그인(lib/kakao.ts)과 같은 흐름이다.
// 1) 구글 로그인 화면으로 보낸다 → 2) 돌아온 인가 코드로 토큰을 받는다 → 3) 토큰으로 회원번호(sub)·이름을 읽는다.
// 구글 토큰은 회원 정보를 읽는 데만 쓰고 저장하지 않는다. 이메일은 받지 않는다(scope에 email을 넣지 않는다).
// 돌아갈 경로 검사와 state 쿠키 내용은 카카오와 같은 함수를 쓴다.
import type { SessionUser } from "./session";

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USER_URL = "https://openidconnect.googleapis.com/v1/userinfo";

export class GoogleError extends Error {}

function config() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new GoogleError("GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET이 없어요. .env.local을 확인해 주세요.");
  }
  return { clientId, clientSecret };
}

// Google Cloud 콘솔의 "승인된 리디렉션 URI"와 글자 하나까지 같아야 한다
export const callbackUrl = (origin: string) => `${origin}/api/auth/google/callback`;

export function authorizeUrl(origin: string, state: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config().clientId);
  url.searchParams.set("redirect_uri", callbackUrl(origin));
  url.searchParams.set("scope", "openid profile"); // 회원번호(sub)와 이름만
  url.searchParams.set("state", state);
  // 구글 계정이 여러 개인 사람이 고를 수 있게, 로그아웃한 뒤 다른 계정으로 들어올 수 있게 계정 선택 화면을 띄운다
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

export async function fetchGoogleUser(origin: string, code: string): Promise<SessionUser> {
  const { clientId, clientSecret } = config();

  const tokenRes = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: callbackUrl(origin),
      code,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const token = (await tokenRes.json().catch(() => null)) as { access_token?: string } | null;
  if (!tokenRes.ok || !token?.access_token) {
    throw new GoogleError(`구글 토큰 발급 실패 (${tokenRes.status})`);
  }

  const userRes = await fetch(USER_URL, {
    headers: { Authorization: `Bearer ${token.access_token}` },
    signal: AbortSignal.timeout(10_000),
  });
  const user = (await userRes.json().catch(() => null)) as { sub?: unknown; name?: unknown } | null;
  // sub는 숫자로만 된 글자(최대 255자)다. 회원번호로 쓰므로 모양이 다르면 받지 않는다
  if (!userRes.ok || typeof user?.sub !== "string" || !/^\d{1,255}$/.test(user.sub)) {
    throw new GoogleError(`구글 회원 정보 조회 실패 (${userRes.status})`);
  }

  return {
    id: `google:${user.sub}`,
    name: typeof user.name === "string" && user.name.trim() ? user.name.trim() : null,
  };
}

// 로그인을 시작한 브라우저가 돌아온 브라우저와 같은지 확인하는 값(state)과 돌아갈 경로를 잠깐 담아 두는 쿠키.
// 카카오 쿠키와 이름·경로를 나눠서, 두 로그인을 번갈아 눌러도 서로 덮어쓰지 않는다.
export const STATE_COOKIE = "pc_google_state";
export const stateCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/api/auth/google",
  maxAge: 10 * 60, // 10분 안에 로그인을 마쳐야 한다
};

