import { firstIssueMessage } from "@/lib/contract-schema";
import { deletePayslipResultsOfContract } from "@/lib/payslip-results";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { dbFailure, deleteResult, getResult, SaveRequestSchema, updateResult } from "@/lib/saved-results";
import { getSessionUser } from "@/lib/session";

// GET    /api/results/:id → { data: { item: SavedDetail } } (계약 내용 + 판정 결과. 급여명세서 대조의 기준)
// PUT    /api/results/:id  { contract, weeklyHours?, minor? } → { data: { item: SavedSummary, deletedPayslips: N } }
//   저장한 계약 내용을 고친다. 결과는 받지 않고, 고친 내용으로 서버가 다시 판정해 함께 바꾼다.
//   다시 판정했으니 "해결됐어요" 표시를 비우고, 이 계약서로 대조한 급여명세서 결과(N개)를 지운다.
//   옛 계약으로 계산한 "덜 받은 금액"이 남으면 틀린 요구가 될 수 있어서다. 지우기를 먼저 한다:
//   고치기만 되고 지우기가 실패하면 옛 결과가 남지만, 반대면 대조 결과만 사라지고 다시 대조하면 된다.
// DELETE /api/results/:id → { data: { deleted: true } }
//   이 계약서로 대조한 급여명세서 결과는 DB가 함께 지운다(payslip_results의 on delete cascade).
// 본인 결과만 보고 고치고 지울 수 있다. 다른 사람 것이면 없는 것처럼 404.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status });

export async function GET(_request: Request, ctx: RouteContext<"/api/results/[id]">) {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "로그인이 필요해요.");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(404, "NOT_FOUND", "저장한 결과를 찾지 못했어요.");
  try {
    const item = await getResult(user.id, id);
    return item
      ? Response.json({ data: { item } }, { headers: { "Cache-Control": "no-store" } })
      : fail(404, "NOT_FOUND", "저장한 결과를 찾지 못했어요.");
  } catch (e) {
    return dbFailure(e);
  }
}

export async function PUT(request: Request, ctx: RouteContext<"/api/results/[id]">) {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "로그인이 필요해요.");
  if (isRateLimited(`save:${clientIp(request)}`)) return fail(429, "RATE_LIMITED", "잠시 후 다시 시도해 주세요.");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(404, "NOT_FOUND", "저장한 결과를 찾지 못했어요.");

  const parsed = SaveRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(400, "BAD_REQUEST", firstIssueMessage(parsed.error) ?? "고친 내용을 다시 확인해 주세요.");
  }

  try {
    // 남의 계약서 id면 user_id 조건에 걸려 지우는 줄이 없고, 고치기에서 404가 된다
    const deletedPayslips = await deletePayslipResultsOfContract(user.id, id);
    const item = await updateResult(user.id, id, parsed.data);
    return item ? Response.json({ data: { item, deletedPayslips } }) : fail(404, "NOT_FOUND", "저장한 결과를 찾지 못했어요.");
  } catch (e) {
    return dbFailure(e);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/results/[id]">) {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "로그인이 필요해요.");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(404, "NOT_FOUND", "저장한 결과를 찾지 못했어요.");
  try {
    return (await deleteResult(user.id, id))
      ? Response.json({ data: { deleted: true } })
      : fail(404, "NOT_FOUND", "저장한 결과를 찾지 못했어요.");
  } catch (e) {
    return dbFailure(e);
  }
}
