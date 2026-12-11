import { listPayslipResults } from "@/lib/payslip-results";
import { dbFailure } from "@/lib/saved-results";
import { getSessionUser } from "@/lib/session";

// 로그인한 사용자의 급여명세서 대조 결과 (저장은 대조할 때 POST /api/payslip/check가 한다).
// GET /api/payslips → { data: { items: SavedPayslipSummary[] } } 최근 100개, 최근에 저장한 것부터
//   items[].issues[].request: 사장님께 보낼 문장(저장한 판정 결과에 있을 때만)
// 로그인 안 했으면 401, DB 설정이 없으면 503.

const fail = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "로그인하면 저장한 계산 결과를 볼 수 있어요.");
  try {
    return Response.json(
      { data: { items: await listPayslipResults(user.id) } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return dbFailure(e);
  }
}
