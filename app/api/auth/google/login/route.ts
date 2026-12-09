import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { authorizeUrl, GoogleError, STATE_COOKIE, stateCookieOptions } from "@/lib/google";
import { encodeState, safeNextPath } from "@/lib/kakao";

// GET /api/auth/google/login?next=/my
// 구글 로그인 화면으로 보낸다. 로그인을 마치면 /api/auth/google/callback으로 돌아오고, 그다음 next로 간다.
// 카카오 로그인(app/api/auth/kakao/login)과 같은 흐름이다.
export async function GET(request: NextRequest) {
  const state = randomBytes(16).toString("hex");
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));

  let url: string;
  try {
    url = authorizeUrl(request.nextUrl.origin, state);
  } catch (e) {
    console.error("google login config", e);
    const message = e instanceof GoogleError ? "구글 로그인 설정이 아직 안 됐어요." : "잠시 후 다시 시도해 주세요.";
    return Response.json({ error: { code: "LOGIN_UNAVAILABLE", message } }, { status: 500 });
  }

  const response = NextResponse.redirect(url);
  response.cookies.set(STATE_COOKIE, encodeState({ state, next }), stateCookieOptions);
  return response;
}
