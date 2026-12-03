import type { TokenUsage } from "@/lib/claude";
import { DAILY_LIMIT_FAILURE, overDailyLimit } from "@/lib/daily-limit";
import { MOCK_PAYSLIP } from "@/lib/mock-payslip";
import { extractPayslip } from "@/lib/payslip-extract";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/session";
import { extractFailure, failure, readImages } from "@/lib/upload-request";
import { logUsage, requestInfo } from "@/lib/usage";

// 재시도 1회까지 30초 × 2. 3장 이상은 재시도 없이 55초 (lib/upload-limits.ts)
export const maxDuration = 60;

// 급여명세서 사진을 읽는다. 저장한 계약서와 대조하는 기능이라 로그인한 사용자만 쓸 수 있다.
// 요청: multipart/form-data, "images" 필드에 가린 사진 1~30장
// 응답: { data: PayslipExtraction } 또는 { error: { code, message } }
// 이미지는 메모리에서만 쓰고 저장·로그하지 않는다.
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return failure({ status: 401, code: "LOGIN_REQUIRED", message: "로그인하면 급여명세서를 대조할 수 있어요." });
  if (isRateLimited(`payslip-extract:${clientIp(request)}`)) {
    return failure({ status: 429, code: "RATE_LIMITED", message: "잠시 후 다시 시도해 주세요." });
  }

  const started = Date.now();
  let usage: TokenUsage | null = null;
  const done = (response: Response, outcome: string) => {
    logUsage({ kind: "payslip_extract", source: requestInfo(request).source, outcome, ms: Date.now() - started, usage });
    return response;
  };

  const upload = await readImages(request, "급여명세서");
  if ("error" in upload) return failure(upload.error);

  if (process.env.MOCK_AI === "1") {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return done(Response.json({ data: MOCK_PAYSLIP }), "ok");
  }

  // 하루 전체 한도. 계약서 읽기와 합쳐서 센다 (lib/daily-limit.ts)
  if (await overDailyLimit("read")) return done(failure(DAILY_LIMIT_FAILURE), DAILY_LIMIT_FAILURE.code);

  try {
    const data = await extractPayslip(upload.files, (u) => (usage = u));
    if (!data.is_payslip) {
      return done(
        failure({ status: 422, code: "NOT_PAYSLIP", message: "급여명세서가 아닌 것 같아요. 명세서 전체가 나오게 다시 올려 주세요." }),
        "NOT_PAYSLIP",
      );
    }
    return done(Response.json({ data }), "ok");
  } catch (error) {
    const f = extractFailure(error);
    return done(failure(f), f.code);
  }
}
