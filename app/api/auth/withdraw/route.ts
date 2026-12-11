import { NextResponse } from "next/server";
import { dbConfigured } from "@/lib/db";
import { unlinkKakaoUser } from "@/lib/kakao";
import { deleteMember } from "@/lib/members";
import { deleteAllPayslipResults } from "@/lib/payslip-results";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { dbFailure, deleteAllResults } from "@/lib/saved-results";
import { getSessionUser, loginProvider, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";

// POST /api/auth/withdraw  { "confirm": true }
//   → { data: { withdrawn: true, deleted: N, deletedPayslips: M, provider: "kakao" | "google" | null, unlinked: boolean } }
//   deleted: 지운 계약서 점검 결과 수, deletedPayslips: 지운 급여명세서 대조 결과 수
// 탈퇴: ① 급여명세서 대조 결과 → 계약서 점검 결과 → 회원 표의 내 줄(회원번호, 가입한 때) 순서로 지우고
// ② 카카오 연결을 끊고 ③ 로그인 쿠키를 지운다.
// 계약서를 지우면 DB가 대조 결과도 함께 지우지만(on delete cascade) 먼저 따로 지운다. 지운 개수를 알 수 있고,
// 연결 설정이 빠진 DB에서도 대조 결과가 남지 않는다.
// 구글로 로그인한 사람은 ②를 하지 못한다. 구글은 연결을 끊을 때 그 사람의 토큰이 있어야 하는데(카카오의 어드민 키 같은
// 방법이 없다) 토큰을 저장하지 않기 때문이다. 받은 정보가 회원번호와 이름뿐이라, 화면에서 구글 계정 설정에서
// 직접 끊는 방법을 안내한다(provider: "google", unlinked: false).
//
// 본문을 JSON으로만 받는다. 다른 사이트는 미리 묻는 요청(CORS preflight) 없이 JSON을 보낼 수 없어서,
// 몰래 탈퇴시키는 요청(CSRF)을 쿠키의 sameSite: lax와 함께 두 겹으로 막는다.
//
// 대조 결과, 점검 결과, 회원 줄 가운데 하나라도 삭제가 실패하면 탈퇴를 멈추고(로그인 유지) 다시 시도하게 한다.
// 카카오 연결 끊기는 결과를 지운 뒤라 실패해도 탈퇴를 마친다. 개인정보는 이미 지워졌다.
// 대신 끊지 못했다고 응답에 담아, 화면이 직접 끊는 방법을 안내하게 한다.

const fail = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "로그인이 필요해요.");
  if (isRateLimited(`withdraw:${clientIp(request)}`)) return fail(429, "RATE_LIMITED", "잠시 후 다시 시도해 주세요.");

  const isJson = request.headers.get("content-type")?.toLowerCase().startsWith("application/json");
  const body = isJson ? ((await request.json().catch(() => null)) as { confirm?: unknown } | null) : null;
  if (body?.confirm !== true) return fail(400, "BAD_REQUEST", "탈퇴 확인이 필요해요.");

  // DB 설정이 없는 환경(개발 등)에는 저장된 결과도 없으니 지울 것 없이 넘어간다
  let deleted = 0;
  let deletedPayslips = 0;
  try {
    if (dbConfigured()) {
      deletedPayslips = await deleteAllPayslipResults(user.id);
      deleted = await deleteAllResults(user.id);
      await deleteMember(user.id);
    }
  } catch (e) {
    return dbFailure(e);
  }

  // 끊지 못했으면 화면이 "카카오 설정에서 직접 끊어 주세요"라고 안내하게 알려 준다 (unlinked: false)
  const provider = loginProvider(user.id);
  let unlinked = false;
  if (provider === "kakao") {
    try {
      await unlinkKakaoUser(user.id);
      unlinked = true;
    } catch (e) {
      console.error("kakao unlink", e);
    }
  }

  const response = NextResponse.json(
    { data: { withdrawn: true, deleted, deletedPayslips, provider, unlinked } },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions, maxAge: 0 });
  return response;
}
