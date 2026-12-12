import { dbFailure, fail, ok, PLAIN } from "@/lib/api-response";
import { CheckRequestSchema, firstIssueMessage } from "@/lib/contract-schema";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { listResults, saveResult } from "@/lib/saved-results";
import { getSessionUser } from "@/lib/session";
import { logUsage, requestInfo } from "@/lib/usage";

// 로그인한 사용자의 점검 결과.
// GET  /api/results → { data: { items: SavedSummary[] } } 최근 50개
//   items[].issues[].request: 사장님께 보낼 문장(있을 때만). 예전에 저장한 계약서도 지금 규칙으로 채운다(lib/saved-results.ts의 summarize)
// POST /api/results  { contract, weeklyHours?, minor? } → { data: { item: SavedSummary } }
//   판정은 서버가 다시 한다. 사진은 받지도 저장하지도 않는다.
// 로그인 안 했으면 401, DB 설정이 없으면 503.

export async function GET() {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "로그인하면 저장한 결과를 볼 수 있어요.");
  try {
    return ok({ items: await listResults(user.id) });
  } catch (e) {
    return dbFailure(e);
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "로그인하면 결과를 저장할 수 있어요.");
  if (isRateLimited(`save:${clientIp(request)}`)) return fail(429, "RATE_LIMITED", "잠시 후 다시 시도해 주세요.");

  const parsed = CheckRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(400, "BAD_REQUEST", firstIssueMessage(parsed.error) ?? "저장할 내용을 다시 확인해 주세요.");
  }

  try {
    const item = await saveResult(user.id, parsed.data);
    logUsage({ kind: "save", source: requestInfo(request).source, outcome: "ok" }); // 누가 저장했는지는 남기지 않는다
    return ok({ item }, { status: 201, ...PLAIN }); // 이 라우트에서 이 응답에만 예전부터 no-store가 없다
  } catch (e) {
    return dbFailure(e);
  }
}
