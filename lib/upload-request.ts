// 사진을 받아 AI로 읽는 API(계약서 /api/extract, 급여명세서 /api/payslip/extract)가 같이 쓰는 부분.
import Anthropic from "@anthropic-ai/sdk";
import { ExtractionError, type ContractFile, type ImageMediaType } from "./extract";
import { MAX_PAGES } from "./upload-limits";

const MAX_BYTES = 5 * 1024 * 1024; // Claude 이미지 1장 한도
const IMAGE_TYPES: ImageMediaType[] = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export type ApiFailure = { status: number; code: string; message: string };

export const failure = (f: ApiFailure) => Response.json({ error: { code: f.code, message: f.message } }, { status: f.status });

// 요청: multipart/form-data, "images" 필드에 가린 사진 1~30장(MAX_PAGES) (브라우저에서 JPEG로 변환·축소한 것)
// what: 안내 문구에 넣을 문서 이름 ("계약서", "급여명세서")
// 이미지는 메모리에서만 쓰고 저장·로그하지 않는다.
export async function readImages(request: Request, what: string): Promise<{ files: ContractFile[] } | { error: ApiFailure }> {
  const unreadable = "사진을 열 수 없어요. 다른 사진으로 다시 올려주세요.";
  let images: File[];
  try {
    const form = await request.formData();
    images = form.getAll("images").filter((v): v is File => v instanceof File);
  } catch {
    return { error: { status: 400, code: "BAD_REQUEST", message: unreadable } };
  }
  if (images.length === 0 || images.length > MAX_PAGES) {
    return { error: { status: 400, code: "BAD_REQUEST", message: `${what} 사진을 1~${MAX_PAGES}장 올려주세요.` } };
  }
  for (const image of images) {
    if (!IMAGE_TYPES.includes(image.type as ImageMediaType) || image.size > MAX_BYTES) {
      return { error: { status: 400, code: "INVALID_IMAGE", message: unreadable } };
    }
  }
  const files = await Promise.all(
    images.map(async (image) => ({
      mediaType: image.type as ImageMediaType,
      data: Buffer.from(await image.arrayBuffer()).toString("base64"),
    })),
  );
  return { files };
}

// AI 호출이 실패했을 때 사용자에게 돌려줄 응답
export function extractFailure(error: unknown): ApiFailure {
  const slow = "분석이 늦어지고 있어요. 잠시 후 다시 눌러주세요.";
  if (error instanceof ExtractionError) {
    console.error("extract failed:", error.code);
    return { status: 502, code: error.code, message: slow };
  }
  if (error instanceof Anthropic.RateLimitError) {
    return { status: 503, code: "UPSTREAM_BUSY", message: "잠시 후 다시 시도해 주세요." };
  }
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return { status: 504, code: "TIMEOUT", message: slow };
  }
  if (error instanceof Anthropic.APIError) {
    console.error("claude api error:", error.status, error.message);
    return { status: 502, code: "UPSTREAM_ERROR", message: slow };
  }
  // API 키 누락 등 설정 문제
  console.error("extract failed:", error instanceof Error ? error.message : error);
  return { status: 500, code: "SERVER_ERROR", message: slow };
}
