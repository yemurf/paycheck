import { fail, failWith, ok, PLAIN } from "@/lib/api-response";
import type { TokenUsage } from "@/lib/claude";
import { DAILY_LIMIT_FAILURE, overDailyLimit } from "@/lib/daily-limit";
import { MOCK_PAYSLIP } from "@/lib/mock-payslip";
import { extractPayslip } from "@/lib/payslip-extract";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/session";
import { extractFailure, readImages } from "@/lib/upload-request";
import { logUsage, requestInfo } from "@/lib/usage";

// 재시도 1회까지 30초 × 2. 3장 이상은 재시도 없이 55초 (lib/upload-limits.ts)
export const maxDuration = 60;

// 급여명세서 사진을 읽는다. 저장한 계약서와 대조하는 기능이라 로그인한 사용자만 쓸 수 있다.
// 요청: multipart/form-data, "images" 필드에 가린 사진 1~30장
// 응답: { data: PayslipExtraction } 또는 { error: { code, message } }
// 이미지는 메모리에서만 쓰고 저장·로그하지 않는다.
// 이 라우트의 응답에는 예전부터 no-store가 없다(PLAIN).
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "로그인하면 급여명세서를 확인할 수 있어요.", PLAIN);
  if (isRateLimited(`payslip-extract:${clientIp(request)}`)) {
    return fail(429, "RATE_LIMITED", "잠시 후 다시 시도해 주세요.", PLAIN);
  }

  const started = Date.now();
  let usage: TokenUsage | null = null;
  const done = (response: Response, outcome: string) => {
    logUsage({ kind: "payslip_extract", source: requestInfo(request).source, outcome, ms: Date.now() - started, usage });
    return response;
  };

  const upload = await readImages(request, "급여명세서");
  if ("error" in upload) return failWith(upload.error, PLAIN);

  if (process.env.MOCK_AI === "1") {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return done(ok(MOCK_PAYSLIP, PLAIN), "ok");
  }

  // 하루 전체 한도. 계약서 읽기와 합쳐서 센다 (lib/daily-limit.ts)
  if (await overDailyLimit("read")) return done(failWith(DAILY_LIMIT_FAILURE, PLAIN), DAILY_LIMIT_FAILURE.code);

  try {
    const data = await extractPayslip(upload.files, (u) => (usage = u));
    if (!data.is_payslip) {
      return done(
        fail(422, "NOT_PAYSLIP", "급여명세서가 아닌 것 같아요. 명세서 전체가 나오게 다시 올려 주세요.", PLAIN),
        "NOT_PAYSLIP",
      );
    }
    return done(ok(data, PLAIN), "ok");
  } catch (error) {
    const f = extractFailure(error);
    return done(failWith(f, PLAIN), f.code);
  }
}
