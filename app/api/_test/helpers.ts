// 라우트 테스트(app/api/**/route.test.ts)가 같이 쓰는 값과 도우미.
// 라우트 함수를 vitest에서 직접 불러, 상태 코드·오류 코드와 문구·Cache-Control 헤더를 고정한다(docs/plan-refactor-perf.md 3.3의 S1).
// vi.mock은 파일마다 따로 걸어야 해서 여기에는 두지 않는다. 폴더 이름이 _로 시작해 주소가 되지 않는다.
import { vi } from "vitest";
import { MOCK_EXTRACTION } from "@/lib/mock-extraction";
import { MOCK_PAYSLIP } from "@/lib/mock-payslip";
import { buildPayslipRow } from "@/lib/payslip-results";
import { buildRow } from "@/lib/saved-results";
import { checkPayslip } from "@/rules/payslip";

export const USER = { id: "kakao:12345", name: "예진" };
export const CONTRACT_ID = "5b1f6c1e-0000-4000-8000-000000000001";
export const PAYSLIP_ID = "7c2e8d3f-0000-4000-8000-000000000009";
export const IP = "203.0.113.7";

// Cache-Control 헤더 값. 헤더가 없으면 null
export const NO_STORE = "no-store";
export const NO_HEADER = null;

// 응답에서 고정할 것만 펼친다
export async function shape(res: Response) {
  return { status: res.status, cache: res.headers.get("cache-control"), body: await res.json() };
}

// 오류 응답의 모양: { error: { code, message } }
export const errorShape = (status: number, cache: string | null, code: string, message: string) => ({
  status,
  cache,
  body: { error: { code, message } },
});

// 저장한 결과를 읽고 쓰다 난 DB 오류의 두 가지 응답(dbFailure). 어느 라우트에서나 no-store가 붙는다
export const DB_UNAVAILABLE = errorShape(503, NO_STORE, "DB_UNAVAILABLE", "저장 기능을 준비하고 있어요.");
export const DB_ERROR = errorShape(500, NO_STORE, "DB_ERROR", "잠시 후 다시 시도해 주세요.");

// DB에 저장된 계약서 점검 결과 한 줄. 판정은 실제 규칙 코드로 만든다
export const contractRow = (overrides: Record<string, unknown> = {}) => ({
  ...buildRow(USER.id, { contract: MOCK_EXTRACTION }),
  id: CONTRACT_ID,
  created_at: "2026-11-06T01:00:00Z",
  resolved_rules: [] as string[],
  ...overrides,
});

// DB에 저장된 급여명세서 대조 결과 한 줄
export const payslipRow = (overrides: Record<string, unknown> = {}) => ({
  ...buildPayslipRow(
    USER.id,
    CONTRACT_ID,
    checkPayslip({ contract: MOCK_EXTRACTION, weeklyHours: null, payslip: MOCK_PAYSLIP }),
    "2023-08",
    new Date("2026-12-11T01:00:00Z"),
  ),
  id: PAYSLIP_ID,
  ...overrides,
});

// 응답 본문과 비교할 수 있게 JSON을 한 번 거친 값 (undefined인 칸이 빠진다)
export const asJson = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const url = (path: string) => `https://paycheck.test${path}`;

export const getRequest = (path: string) => new Request(url(path), { headers: { "x-forwarded-for": IP } });

// JSON 본문 요청. contentType을 바꾸면 "JSON으로만 받는다"를 확인할 수 있다
export function jsonRequest(path: string, method: string, body: unknown, contentType = "application/json") {
  return new Request(url(path), {
    method,
    headers: { "content-type": contentType, "x-forwarded-for": IP },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

// 동적 주소([id])의 두 번째 인자
export const paramsOf = (id: string) => ({ params: Promise.resolve({ id }) });

// 올릴 사진 한 장 (내용은 3바이트, base64로 "AQID")
export const imageFile = (type = "image/jpeg") => new File([new Uint8Array([1, 2, 3])], "page.jpg", { type });

// 사진 올리기 요청: multipart/form-data의 "images" 필드
export function uploadRequest(path: string, files: File[]) {
  const form = new FormData();
  for (const file of files) form.append("images", file);
  return new Request(url(path), { method: "POST", headers: { "x-forwarded-for": IP }, body: form });
}

// 모의 AI의 1.5초 기다림을 가짜 시계(vi.useFakeTimers)로 넘길 때, 그 기다림이 걸릴 때까지 넘긴다.
// 사진을 읽는 동안에는 아직 걸리지 않아서, 바로 시계를 돌리면 아무 일도 일어나지 않는다
export async function timerStarted() {
  while (vi.getTimerCount() === 0) await new Promise((resolve) => setImmediate(resolve));
}
