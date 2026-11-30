import { z } from "zod";
import { CheckableContractSchema, firstIssueMessage } from "@/lib/contract-schema";
import { addExplanations } from "@/lib/explain";
import type { TokenUsage } from "@/lib/claude";
import { overDailyLimit } from "@/lib/daily-limit";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { logUsage, requestInfo } from "@/lib/usage";
import { checkContract } from "@/rules";

const CheckRequestSchema = z.object({
  contract: CheckableContractSchema,
  weeklyHours: z.number().min(0).max(168).nullable().optional(),
  minor: z.boolean().optional(),
});

// 요청: { contract: 사용자가 확인한 추출값, weeklyHours?: 평소 주 근로시간, minor?: 18세 미만인지 }
// 응답: { data: CheckResult } 또는 { error: { code, message } }
// 판정은 코드(rules)가 하고, Claude는 쉬운 설명(F7)만 붙인다.
// 설명이 실패하거나 숫자 검사에 걸리면 규칙별 기본 문구(detail)가 그대로 보인다.
export const maxDuration = 30;

export async function POST(request: Request) {
  if (isRateLimited(`check:${clientIp(request)}`)) {
    return Response.json(
      { error: { code: "RATE_LIMITED", message: "잠시 후 다시 시도해 주세요." } },
      { status: 429 },
    );
  }

  const parsed = CheckRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: firstIssueMessage(parsed.error) ?? "입력한 내용을 다시 확인해 주세요." } },
      { status: 400 },
    );
  }

  const started = Date.now();
  const data = checkContract(parsed.data);
  let usage: TokenUsage | null = null;
  let outcome = "ok";
  if (process.env.MOCK_AI !== "1") {
    if (await overDailyLimit("explain")) {
      // 하루 한도를 넘으면 AI 설명만 건너뛴다. 판정은 규칙 코드가 한 것이라 결과는 기본 문구로 그대로 보인다.
      outcome = "EXPLAIN_SKIPPED";
    } else {
      try {
        data.results = await addExplanations(data.results, (u) => (usage = u));
      } catch (e) {
        console.error("explain failed", e);
        outcome = "EXPLAIN_FAILED"; // 결과는 기본 문구로 그대로 보인다
      }
    }
  }
  // 이용 기록에는 규칙별 판정(문제/확인/정상)만 남긴다. 계약 내용은 남기지 않는다.
  logUsage({ kind: "check", ...requestInfo(request), outcome, ms: Date.now() - started, usage, results: data.results });
  return Response.json({ data });
}
