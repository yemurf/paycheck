import { z } from "zod";
import { readJsonOnly } from "@/lib/api-request";
import { dbFailure, fail, ok } from "@/lib/api-response";
import { parseIssueKey } from "@/lib/issue-key";
import { setPayslipResolved } from "@/lib/payslip-results";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { setResolved } from "@/lib/saved-results";
import { getSessionUser } from "@/lib/session";

// POST /api/issues/resolve  { key: "{서류 id}-R2" 또는 "{대조 결과 id}-P3", resolved: true | false }
//   → { data: { key, resolved } }
// 사장님께 말할 것 항목의 "해결됐어요"를 켜거나 끈다. 표시는 그 서류의 줄(check_results·payslip_results의 resolved_rules)에
// 남겨서, 서류를 지우면 해결 표시도 같이 사라진다. 같은 요청을 두 번 보내도 결과가 같다.
// key 모양이 틀리면 400. 서류가 없거나 내 것이 아니거나, 그 규칙이 결과에 없거나 "문제 없어요"이면 404.
//
// 본문을 JSON으로만 받는다 (lib/api-request.ts의 readJsonOnly). 다른 사이트가 몰래 보내는 요청(CSRF)을 막는다.

const BodySchema = z.object({ key: z.string().max(100), resolved: z.boolean() });

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "로그인이 필요해요.");
  if (isRateLimited(`resolve:${clientIp(request)}`)) return fail(429, "RATE_LIMITED", "잠시 후 다시 시도해 주세요.");

  const parsed = BodySchema.safeParse(await readJsonOnly(request));
  const key = parsed.success ? parseIssueKey(parsed.data.key) : null;
  if (!parsed.success || !key) return fail(400, "BAD_REQUEST", "어떤 항목인지 알 수 없어요.");

  const { resolved } = parsed.data;
  try {
    const next =
      key.kind === "contract"
        ? await setResolved(user.id, key.docId, key.ruleId, resolved)
        : await setPayslipResolved(user.id, key.docId, key.ruleId, resolved);
    return next ? ok({ key: parsed.data.key, resolved }) : fail(404, "NOT_FOUND", "이 항목을 찾지 못했어요.");
  } catch (e) {
    return dbFailure(e);
  }
}
