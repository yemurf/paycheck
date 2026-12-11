// 로그인한 사용자의 점검 결과 저장 (화면에서 쓰는 부분).
// 서버: POST·GET /api/results, GET·PUT·DELETE /api/results/:id (app/api/results). 판정은 서버가 다시 하니 결과는 보내지 않는다.
// 급여명세서 대조 결과는 components/payslip-results-api.ts (이 파일의 call을 같이 쓴다).
import type { ContractExtraction } from "@/lib/contract-schema";
import type { SavedDetail, SavedSummary } from "@/lib/saved-results";
// 테스트(vitest)가 "@/" 경로의 실제 코드를 못 찾아서 상대 경로로 가져온다
import { usageHeaders } from "../lib/visit-source";

export type { SavedDetail, SavedSummary };

// 저장에 보내는 값. 확인 화면이 점검할 때 쓴 값 그대로다 (ConfirmScreen의 checkInputOf).
export type SaveInput = { contract: ContractExtraction; weeklyHours: number | null; minor: boolean };

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; message: string };

const FALLBACK = "잠시 후 다시 시도해 주세요.";

export async function call<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, { cache: "no-store", ...init });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.data) return { ok: true, data: json.data as T };
    // 서버가 준 안내 문구를 그대로 보여 준다 (예: 503 "저장 기능을 준비하고 있어요.")
    return { ok: false, status: res.status, message: json?.error?.message ?? FALLBACK };
  } catch {
    return { ok: false, status: 0, message: "인터넷 연결을 확인하고 다시 시도해 주세요." };
  }
}

export const saveResult = (input: SaveInput) =>
  call<{ item: SavedSummary }>("/api/results", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...usageHeaders(false) },
    body: JSON.stringify(input),
  });

export const listResults = () => call<{ items: SavedSummary[] }>("/api/results");

// 저장한 계약서 하나 (급여명세서 대조 화면이 어떤 계약서인지 보여 줄 때 쓴다)
export const getResult = (id: string) => call<{ item: SavedSummary }>(`/api/results/${encodeURIComponent(id)}`);

// 저장한 계약서의 계약 내용 전체 (계약 내용 고치기 화면이 채워 넣을 값). 서버는 같은 주소에서 요약과 함께 준다.
export const getSavedDetail = (id: string) => call<{ item: SavedDetail }>(`/api/results/${encodeURIComponent(id)}`);

// 저장한 계약 내용을 고친다. 결과는 보내지 않는다: 서버가 고친 내용으로 다시 판정해서 함께 바꾼다.
// 다시 판정했으니 "해결됐어요" 표시가 비고, 이 계약서로 대조한 급여명세서 결과가 지워진다(deletedPayslips: 지운 개수).
export const updateResult = (id: string, input: SaveInput) =>
  call<{ item: SavedSummary; deletedPayslips: number }>(`/api/results/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

export const deleteResult = (id: string) =>
  call<{ deleted: true }>(`/api/results/${encodeURIComponent(id)}`, { method: "DELETE" });

// 탈퇴: 저장한 결과(급여명세서 대조 결과 포함)를 모두 지우고 카카오 연결을 끊고 로그아웃한다 (app/api/auth/withdraw).
// deleted: 지운 계약서 점검 결과 수, deletedPayslips: 지운 급여명세서 대조 결과 수
// confirm을 JSON으로 보내야만 서버가 받는다. unlinked가 false면 연결은 끊지 못한 것이다.
// 구글로 로그인한 사람은 서버가 연결을 끊을 수 없어서 늘 provider: "google", unlinked: false다.
export const withdraw = () =>
  call<{
    withdrawn: true;
    deleted: number;
    deletedPayslips: number;
    provider: "kakao" | "google" | null;
    unlinked: boolean;
  }>("/api/auth/withdraw", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: true }),
  });

// 로그인하러 카카오·구글에 다녀오면 페이지가 새로 열려 결과가 사라진다.
// 그래서 떠나기 전에 저장할 값을 이 탭에만 잠깐 맡겨 두고, /my에서 꺼내 서버에 저장한 뒤 지운다.
// sessionStorage는 탭을 닫으면 사라진다. 사생활 보호 모드 등에서는 쓰기가 막힐 수 있어 실패해도 넘어간다.
const PENDING_KEY = "pc_pending_save";

export function keepPendingSave(input: SaveInput) {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(input));
  } catch {}
}

export function readPendingSave(): SaveInput | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as SaveInput) : null;
  } catch {
    return null;
  }
}

export function clearPendingSave() {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {}
}

// 맡겨 둔 값을 서버에 저장한다. 맡겨 둔 값이 없으면 null.
// 서버 저장이 끝난 뒤에만 지운다. 먼저 지우면 인터넷이나 DB 문제로 실패했을 때 다시 저장할 원본이 없어서
// 사용자가 계약서를 처음부터 다시 분석해야 한다. 실패하면 남겨 두고, 다시 부르면 다시 시도한다.
// 400은 내용이 잘못된 것이라 다시 보내도 똑같이 실패하니 지운다.
export async function savePending(): Promise<ApiResult<{ item: SavedSummary }> | null> {
  const pending = readPendingSave();
  if (!pending) return null;
  const res = await saveResult(pending);
  if (res.ok || res.status === 400) clearPendingSave();
  return res;
}
