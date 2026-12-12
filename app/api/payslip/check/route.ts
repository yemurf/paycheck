import { z } from "zod";
import { UUID } from "@/lib/api-request";
import { dbFailure, fail, ok, PLAIN } from "@/lib/api-response";
import { firstIssueMessage } from "@/lib/contract-schema";
import { saveAfterCheck } from "@/lib/payslip-results";
import { CheckablePayslipSchema } from "@/lib/payslip-schema";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { getResult } from "@/lib/saved-results";
import { getSessionUser } from "@/lib/session";
import { logUsage, requestInfo } from "@/lib/usage";
import { checkPayslip } from "@/rules/payslip";

// 급여명세서를 저장해 둔 계약서와 대조한다.
// 요청: { contractId: 저장한 계약서 id, payslip: 사용자가 확인한 명세서 값 }
// 응답: { data: PayslipCheckResult & { saved } } 또는 { error: { code, message } }
//   saved: { status: "saved", id, payMonth } | { status: "no-month" } | { status: "failed" } (lib/payslip-results.ts의 PayslipSaveState)
//   옛 화면 코드가 깨지지 않게 PayslipCheckResult의 모양은 그대로 두고 saved만 더했다.
// 계약 내용은 브라우저가 보낸 값을 쓰지 않고 서버가 DB에서 꺼낸다(본인 것만). 판정은 규칙 코드(rules/payslip)가 한다.
// 대조 결과는 로그인한 계정에 자동으로 저장한다(계약서 하나에 일한 달마다 한 줄, 같은 달은 덮어씀).
// 명세서에서 읽은 값과 사진은 저장하지 않는다. 일한 달을 모르면 저장하지 않고, 저장이 실패해도 대조 결과는 그대로 준다.
// 이 라우트의 오류 응답에는 예전부터 no-store가 없다(PLAIN). 성공 응답과 DB 오류 응답에는 붙는다.
const PayslipCheckRequestSchema = z.object({
  contractId: z.string().regex(UUID),
  payslip: CheckablePayslipSchema,
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "로그인하면 급여명세서를 확인할 수 있어요.", PLAIN);
  if (isRateLimited(`payslip-check:${clientIp(request)}`)) {
    return fail(429, "RATE_LIMITED", "잠시 후 다시 시도해 주세요.", PLAIN);
  }

  const parsed = PayslipCheckRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(400, "BAD_REQUEST", firstIssueMessage(parsed.error) ?? "입력한 내용을 다시 확인해 주세요.", PLAIN);
  }

  let saved;
  try {
    saved = await getResult(user.id, parsed.data.contractId);
  } catch (e) {
    return dbFailure(e);
  }
  if (!saved) return fail(404, "NOT_FOUND", "저장한 계약서를 찾지 못했어요.", PLAIN);

  const data = checkPayslip({ contract: saved.contract, weeklyHours: saved.weeklyHours, payslip: parsed.data.payslip });
  // 이용 기록에는 항목별 판정만 남긴다. 금액과 명세서 내용은 남기지 않는다.
  logUsage({ kind: "payslip_check", source: requestInfo(request).source, outcome: "ok", results: data.results });
  // 저장하는 결과는 서버가 방금 계산한 것, 계약서 id는 DB에서 본인 것으로 확인한 것만 쓴다
  const saveState = await saveAfterCheck(user.id, saved.id, data, parsed.data.payslip.work_month);
  return ok({ ...data, saved: saveState });
}
