// 로그인한 사용자의 급여명세서 대조 결과 (화면에서 쓰는 부분).
// 서버: GET /api/payslips, GET·DELETE /api/payslips/:id (app/api/payslips). 저장은 대조할 때 서버가 한다(POST /api/payslip/check).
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
