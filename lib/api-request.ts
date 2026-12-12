// API 라우트(app/api/**/route.ts)가 요청을 읽을 때 같이 쓰는 것. 응답은 lib/api-response.ts.

// 저장한 서류(계약서 점검 결과, 급여명세서 대조 결과)의 id 모양. DB가 만든 uuid다.
// 모양이 다르면 DB에 묻지 않고 답한다(주소의 id는 404, 본문의 id는 400).
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 본문을 JSON으로만 받는다: Content-Type이 application/json일 때만 읽고, 아니거나 읽지 못하면 null.
// 다른 사이트는 미리 묻는 요청(CORS preflight) 없이 JSON을 보낼 수 없어서, 몰래 보내는 요청(CSRF)을
// 로그인 쿠키의 sameSite: lax와 함께 두 겹으로 막는다. 탈퇴, 해결됐어요처럼 로그인한 사람의 데이터를 바꾸는 요청에 쓴다.
export async function readJsonOnly(request: Request): Promise<unknown> {
  const isJson = request.headers.get("content-type")?.toLowerCase().startsWith("application/json");
  return isJson ? request.json().catch(() => null) : null;
}

// 쿼리 값 고르기: 목록에 있는 값이면 그 값을, 없거나 목록 밖이면 기본값을 쓴다
export const pick = <T extends string>(allowed: readonly T[], value: string | null, fallback: T): T =>
  allowed.find((v) => v === value) ?? fallback;
