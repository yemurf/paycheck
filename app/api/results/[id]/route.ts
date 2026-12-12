import { UUID } from "@/lib/api-request";
import { dbFailure, fail, ok, PLAIN } from "@/lib/api-response";
import { CheckRequestSchema, firstIssueMessage } from "@/lib/contract-schema";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { deleteResult, getResult, updateResult } from "@/lib/saved-results";
import { getSessionUser } from "@/lib/session";

// GET    /api/results/:id → { data: { item: SavedDetail } } (계약 내용 + 판정 결과. 급여명세서 대조의 기준)
// PUT    /api/results/:id  { contract, weeklyHours?, minor? } → { data: { item: SavedSummary } }
//   저장한 계약 내용을 고친다. 결과는 받지 않고, 고친 내용으로 서버가 다시 판정해 함께 바꾼다.
//   다시 판정했으니 "해결됐어요" 표시를 비운다. 이 계약서로 대조한 급여명세서 결과는 그대로 둔다(12/11 사용자 결정):
//   필요 없으면 마이의 "지난 급여명세서"에서 직접 지운다.
// DELETE /api/results/:id → { data: { deleted: true } }
//   이 계약서로 대조한 급여명세서 결과는 DB가 함께 지운다(payslip_results의 on delete cascade).
// 본인 결과만 보고 고치고 지울 수 있다. 다른 사람 것이면 없는 것처럼 404.
//
// 이 라우트의 오류 응답과 PUT·DELETE 성공 응답에는 다른 라우트와 달리 no-store가 없다(PLAIN).
// GET 성공 응답과 DB 오류 응답에만 붙는다. 예전부터 그랬고, 의도인지 정할 때까지 그대로 둔다.

const loginRequired = () => fail(401, "LOGIN_REQUIRED", "로그인이 필요해요.", PLAIN);
const notFound = () => fail(404, "NOT_FOUND", "저장한 결과를 찾지 못했어요.", PLAIN);

export async function GET(_request: Request, ctx: RouteContext<"/api/results/[id]">) {
  const user = await getSessionUser();
  if (!user) return loginRequired();
  const { id } = await ctx.params;
  if (!UUID.test(id)) return notFound();
  try {
    const item = await getResult(user.id, id);
    return item ? ok({ item }) : notFound();
  } catch (e) {
    return dbFailure(e);
  }
}

export async function PUT(request: Request, ctx: RouteContext<"/api/results/[id]">) {
  const user = await getSessionUser();
  if (!user) return loginRequired();
  if (isRateLimited(`save:${clientIp(request)}`)) return fail(429, "RATE_LIMITED", "잠시 후 다시 시도해 주세요.", PLAIN);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return notFound();

  const parsed = CheckRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(400, "BAD_REQUEST", firstIssueMessage(parsed.error) ?? "고친 내용을 다시 확인해 주세요.", PLAIN);
  }

  try {
    const item = await updateResult(user.id, id, parsed.data);
    return item ? ok({ item }, PLAIN) : notFound();
  } catch (e) {
    return dbFailure(e);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/results/[id]">) {
  const user = await getSessionUser();
  if (!user) return loginRequired();
  const { id } = await ctx.params;
  if (!UUID.test(id)) return notFound();
  try {
    return (await deleteResult(user.id, id)) ? ok({ deleted: true }, PLAIN) : notFound();
  } catch (e) {
    return dbFailure(e);
  }
}
