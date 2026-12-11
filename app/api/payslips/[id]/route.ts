import { deletePayslipResult, getPayslipResult } from "@/lib/payslip-results";
import { dbFailure } from "@/lib/saved-results";
import { getSessionUser } from "@/lib/session";

// GET    /api/payslips/:id → { data: { item: SavedPayslipDetail } } (판정 결과 + 어느 계약서(가게)의 것인지)
// DELETE /api/payslips/:id → { data: { deleted: true } }
// 본인 결과만 보고 지울 수 있다. 다른 사람 것이거나 없거나 id가 uuid 모양이 아니면 없는 것처럼 404.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });
const NOT_FOUND = "저장한 대조 결과를 찾지 못했어요.";

export async function GET(_request: Request, ctx: RouteContext<"/api/payslips/[id]">) {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "로그인이 필요해요.");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(404, "NOT_FOUND", NOT_FOUND);
  try {
    const item = await getPayslipResult(user.id, id);
    return item
      ? Response.json({ data: { item } }, { headers: { "Cache-Control": "no-store" } })
      : fail(404, "NOT_FOUND", NOT_FOUND);
  } catch (e) {
    return dbFailure(e);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/payslips/[id]">) {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "로그인이 필요해요.");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(404, "NOT_FOUND", NOT_FOUND);
  try {
    return (await deletePayslipResult(user.id, id))
      ? Response.json({ data: { deleted: true } }, { headers: { "Cache-Control": "no-store" } })
      : fail(404, "NOT_FOUND", NOT_FOUND);
  } catch (e) {
    return dbFailure(e);
  }
}
