import { NextResponse, type NextRequest } from "next/server";
import { fetchGoogleUser, STATE_COOKIE, stateCookieOptions } from "@/lib/google";
import { decodeState, safeNextPath } from "@/lib/kakao";
import { recordSignup } from "@/lib/members";
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";

// GET /api/auth/google/callback?code=...&state=...
// 구글에서 돌아오면 회원번호·이름을 읽어 로그인 쿠키를 만들고, 처음에 있던 화면(next)으로 보낸다.
// 실패하면 next?login=failed, 사용자가 취소하면 next?login=cancelled로 보낸다.
// 처음 로그인한 사람이면 가입을 한 줄 남긴다 (운영자 대시보드의 신규 가입). 남기지 못해도 로그인은 된다.
// 카카오 콜백(app/api/auth/kakao/callback)과 같은 흐름이다.
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const params = request.nextUrl.searchParams;
  const saved = decodeState(request.cookies.get(STATE_COOKIE)?.value);
  // decodeState가 이미 검사하지만, 이동 직전에 한 번 더 거친다 (여기가 실제로 이동시키는 곳이라서)
  const next = safeNextPath(saved?.next);

  const done = (result?: "failed" | "cancelled") => {
    const url = new URL(next, origin);
    if (result) url.searchParams.set("login", result);
    const response = NextResponse.redirect(url);
    response.cookies.set(STATE_COOKIE, "", { ...stateCookieOptions, maxAge: 0 });
    return response;
  };

  // 구글은 사용자가 동의 화면에서 취소하면 error=access_denied로 돌려보낸다
  if (params.get("error")) return done(params.get("error") === "access_denied" ? "cancelled" : "failed");
  const code = params.get("code");
  // 다른 브라우저나 다른 사이트에서 시작된 요청이면 받지 않는다
  if (!code || !saved || params.get("state") !== saved.state) return done("failed");

  try {
    const user = await fetchGoogleUser(origin, code);
    const response = done();
    response.cookies.set(SESSION_COOKIE, createSessionToken(user), sessionCookieOptions);
    recordSignup(user.id);
    return response;
  } catch (e) {
    console.error("google callback", e);
    return done("failed");
  }
}
