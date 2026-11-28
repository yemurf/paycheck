import { z } from "zod";
import { firstIssueMessage } from "@/lib/contract-schema";
import { CheckablePayslipSchema } from "@/lib/payslip-schema";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { dbFailure, getResult } from "@/lib/saved-results";
import { getSessionUser } from "@/lib/session";
import { failure } from "@/lib/upload-request";
import { logUsage, requestInfo } from "@/lib/usage";
import { checkPayslip } from "@/rules/payslip";

// 급여명세서를 저장해 둔 계약서와 대조한다.
// 요청: { contractId: 저장한 계약서 id, payslip: 사용자가 확인한 명세서 값 }
// 응답: { data: PayslipCheckResult } 또는 { error: { code, message } }
// 계약 내용은 브라우저가 보낸 값을 쓰지 않고 서버가 DB에서 꺼낸다(본인 것만). 판정은 규칙 코드(rules/payslip)가 한다.
// 명세서 값과 대조 결과는 저장하지 않는다.
const CheckRequestSchema = z.object({
  contractId: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i),
  payslip: CheckablePayslipSchema,
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return failure({ status: 401, code: "LOGIN_REQUIRED", message: "로그인하면 급여명세서를 대조할 수 있어요." });
  if (isRateLimited(`payslip-check:${clientIp(request)}`)) {
    return failure({ status: 429, code: "RATE_LIMITED", message: "잠시 후 다시 시도해 주세요." });
  }

  const parsed = CheckRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({ status: 400, code: "BAD_REQUEST", message: firstIssueMessage(parsed.error) ?? "입력한 내용을 다시 확인해 주세요." });
  }

  let saved;
  try {
    saved = await getResult(user.id, parsed.data.contractId);
  } catch (e) {
    return dbFailure(e);
  }
  if (!saved) return failure({ status: 404, code: "NOT_FOUND", message: "저장한 계약서를 찾지 못했어요." });

  const data = checkPayslip({ contract: saved.contract, weeklyHours: saved.weeklyHours, payslip: parsed.data.payslip });
  // 이용 기록에는 항목별 판정만 남긴다. 금액과 명세서 내용은 남기지 않는다.
  logUsage({ kind: "payslip_check", source: requestInfo(request).source, outcome: "ok", results: data.results });
  return Response.json({ data }, { headers: { "Cache-Control": "no-store" } });
}
