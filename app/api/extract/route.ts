import { fail, failWith, ok, PLAIN } from "@/lib/api-response";
import type { TokenUsage } from "@/lib/claude";
import { DAILY_LIMIT_FAILURE, overDailyLimit } from "@/lib/daily-limit";
import { extractContract } from "@/lib/extract";
import { MOCK_EXTRACTION } from "@/lib/mock-extraction";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { extractFailure, readImages } from "@/lib/upload-request";
import { logUsage, requestInfo } from "@/lib/usage";

// 재시도 1회까지 30초 × 2. 3장 이상은 재시도 없이 55초 (lib/upload-limits.ts)
export const maxDuration = 60;

// 요청: multipart/form-data, "images" 필드에 가린 사진 1~30장 (브라우저에서 JPEG로 변환·축소한 것)
// 응답: { data: ContractExtraction } 또는 { error: { code, message } }
// 이미지는 메모리에서만 쓰고 저장·로그하지 않는다. 이용 기록에는 성공 여부, 걸린 시간, AI 사용량만 남긴다.
// 이 라우트의 응답에는 예전부터 no-store가 없다(PLAIN).
export async function POST(request: Request) {
  if (isRateLimited(`extract:${clientIp(request)}`)) {
    return fail(429, "RATE_LIMITED", "잠시 후 다시 시도해 주세요.", PLAIN);
  }

  const started = Date.now();
  let usage: TokenUsage | null = null;
  // 응답을 돌려주면서 이용 기록을 남긴다. outcome은 ok 또는 오류 코드.
  const done = (response: Response, outcome: string) => {
    logUsage({ kind: "extract", ...requestInfo(request), outcome, ms: Date.now() - started, usage });
    return response;
  };

  const upload = await readImages(request, "계약서");
  if ("error" in upload) return failWith(upload.error, PLAIN);

  // API 키 없이 화면을 개발·시연할 때. Claude를 부르지 않고 샘플 계약서를 돌려준다.
  if (process.env.MOCK_AI === "1") {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return done(ok(MOCK_EXTRACTION, PLAIN), "ok");
  }

  // 하루 전체 한도. AI를 부르기 직전에 본다 (lib/daily-limit.ts)
  if (await overDailyLimit("read")) return done(failWith(DAILY_LIMIT_FAILURE, PLAIN), DAILY_LIMIT_FAILURE.code);

  try {
    const data = await extractContract(upload.files, (u) => (usage = u));
    if (!data.is_contract) {
      return done(
        fail(422, "NOT_CONTRACT", "근로계약서가 아닌 것 같아요. 계약서 전체가 나오게 다시 찍어주세요.", PLAIN),
        "NOT_CONTRACT",
      );
    }
    return done(ok(data, PLAIN), "ok");
  } catch (error) {
    const f = extractFailure(error);
    return done(failWith(f, PLAIN), f.code);
  }
}
