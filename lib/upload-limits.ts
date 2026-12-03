// 사진 올리기 한도. 화면(UploadScreen), 보내기 전 압축(api-client), 서버(upload-request)가 같이 쓴다.

// 한 번에 읽는 최대 장 수. 전자계약 PDF는 동의서·서약서까지 붙어 17쪽 넘게 오기도 해서 넉넉히 잡았다.
// Claude는 한 요청에 이미지 100장까지 받지만, 장이 많을수록 비용과 읽는 시간이 늘어 30장으로 끊는다.
export const MAX_PAGES = 30;

// 한 요청에 보내는 사진 합계. Vercel 함수는 요청 본문을 4.5MB까지만 받으니 여유를 두고 4MB로 맞춘다.
export const UPLOAD_BUDGET_BYTES = 4 * 1024 * 1024;

// AI를 기다리는 시간. 1~2장은 30초에 재시도 1번(lib/claude.ts 기본값)이고,
// 장이 많으면 읽는 데 오래 걸리니 재시도 없이 55초까지 기다린다. API의 maxDuration(60초)을 넘지 않게 한다.
export function aiRequestOptions(pages: number): { timeout: number; maxRetries: number } | undefined {
  return pages > 2 ? { timeout: 55_000, maxRetries: 0 } : undefined;
}
