// 로그인한 사용자의 급여명세서 대조 결과 (화면에서 쓰는 부분).
// 서버: GET /api/payslips, GET·DELETE /api/payslips/:id (app/api/payslips), POST /api/issues/resolve. 저장은 대조할 때 서버가 한다(POST /api/payslip/check).
import type { SavedPayslipDetail, SavedPayslipSummary } from "../lib/payslip-results";
import { call } from "./saved-results-api";

export type { SavedPayslipDetail, SavedPayslipSummary };

// 최근 100개, 최근에 저장한 것부터
export const listPayslips = () => call<{ items: SavedPayslipSummary[] }>("/api/payslips");

// 저장한 대조 결과 하나 (판정 결과 전체와 어느 계약서(가게)의 것인지)
export const getSavedPayslip = (id: string) =>
  call<{ item: SavedPayslipDetail }>(`/api/payslips/${encodeURIComponent(id)}`);

export const deletePayslip = (id: string) =>
  call<{ deleted: true }>(`/api/payslips/${encodeURIComponent(id)}`, { method: "DELETE" });

// 사장님께 말할 것 항목의 "해결됐어요"를 켜거나 끈다(POST /api/issues/resolve). 계약서 항목과 급여명세서 항목 모두 쓴다.
// key: "{계약서 id}-R2" 또는 "{대조 결과 id}-P3" (lib/issue-key.ts). 같은 요청을 두 번 보내도 결과가 같다.
// 본문은 JSON으로만 보낸다(서버가 다른 모양은 받지 않는다).
export const setResolved = (key: string, resolved: boolean) =>
  call<{ key: string; resolved: boolean }>("/api/issues/resolve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, resolved }),
  });
