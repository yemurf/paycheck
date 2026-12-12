// API 라우트(app/api/**/route.ts)가 같이 쓰는 응답.
//   성공: { data }                      → ok(data)
//   실패: { error: { code, message } }  → fail(status, code, message)
// 화면은 이 두 모양만 읽는다 (lib/api-client.ts, components/saved-results-api.ts, components/payslip-results-api.ts).
// message는 화면에 그대로 보이는 문구다.
import { DbError } from "./db";

export type ApiFailure = { status: number; code: string; message: string };

// 응답에 Cache-Control: no-store를 붙일지. 기본은 붙인다: 로그인한 사람의 데이터와 그 오류 응답이 중간에 남지 않게.
type CacheOption = { noStore?: boolean };

// 붙이지 않을 때 넘긴다. 이 파일로 모으기 전부터 헤더가 없던 응답(/api/check, /api/extract, /api/payslip/*의 오류,
// /api/results/:id의 오류와 PUT·DELETE, /api/results의 201)을 그대로 두려는 것이다.
// 헤더가 없는 것이 의도였는지는 아직 정하지 않았다(docs/plan-refactor-perf.md 질문 9). 새 응답에는 쓰지 않는다.
export const PLAIN: CacheOption = { noStore: false };

const cacheHeaders = ({ noStore = true }: CacheOption) => (noStore ? { "Cache-Control": "no-store" } : undefined);

export function ok<T>(data: T, options: CacheOption & { status?: number } = {}): Response {
  return Response.json({ data }, { status: options.status ?? 200, headers: cacheHeaders(options) });
}

export function fail(status: number, code: string, message: string, options: CacheOption = {}): Response {
  return Response.json({ error: { code, message } }, { status, headers: cacheHeaders(options) });
}

// 다른 곳에서 만들어 온 실패(사진 읽기 lib/upload-request.ts, 하루 한도 lib/daily-limit.ts)를 응답으로 바꾼다
export const failWith = (failure: ApiFailure, options?: CacheOption): Response =>
  fail(failure.status, failure.code, failure.message, options);

// 저장한 결과를 읽고 쓰다 난 DB 오류의 응답. DB 설정이 없으면 503(준비 중), 그 밖에는 500.
// 어느 라우트에서 부르든 no-store가 붙는다.
export function dbFailure(e: unknown): Response {
  console.error("results db", e);
  return e instanceof DbError && e.code === "UNCONFIGURED"
    ? fail(503, "DB_UNAVAILABLE", "저장 기능을 준비하고 있어요.")
    : fail(500, "DB_ERROR", "잠시 후 다시 시도해 주세요.");
}
