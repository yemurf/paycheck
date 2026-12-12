// 급여명세서 대조도 새로고침 뒤에 이어 볼 수 있게, 읽은 값과 대조 결과를 이 탭에만 잠깐 맡겨 둔다 (progress-store와 같은 방식).
// 맡겨 두지 않으면 새로고침할 때마다 사진을 다시 올려야 하고, 그때마다 AI가 명세서를 또 읽어서 시간과 비용이 든다.
// 맡기는 것은 글자뿐이다: AI가 읽은 명세서 값, 사용자가 고친 값, 대조 결과. 사진은 맡기지 않는다.
// sessionStorage라서 탭을 닫으면 사라지고, 다른 탭이나 서버로는 가지 않는다.
// 이 탭 저장과 따로, 대조 결과(읽은 값은 빼고)는 대조할 때 서버가 로그인한 계정에 저장한다(app/api/payslip/check, lib/payslip-results.ts).
// 처리 방식을 바꾸면 개인정보처리방침(app/privacy)도 같이 고친다.
// 맡겨 둔 값을 지우거나 "저장했어요"만 거두는 함수는 payslip-progress-clear.ts에 있다.
// 이 파일은 읽을 때 모양을 확인하느라 zod(gzip 32KB)를 쓰는데, 지우기만 하는 화면(마이의 상세·설정)까지 zod를 받지 않게 나눴다.
import { PayslipExtractionSchema, withPayslipDefaults, type PayslipExtraction } from "../lib/payslip-schema";
import type { PayslipSaveState } from "../lib/payslip-results";
import type { PayslipCheckResult } from "../rules/payslip/types";
import { PAYSLIP_PROGRESS_KEY as KEY } from "./payslip-progress-clear";

const FORMAT = 1; // 맡기는 모양을 바꾸면 올린다. 옛 모양으로 맡긴 값은 버린다.

// saved: 서버가 대조 결과를 내 계정에 저장했는지(POST /api/payslip/check의 응답). 결과 화면의 저장 표시에 쓴다.
// 응답을 통째로 맡기므로 새로고침해도 표시가 그대로다. saved가 없는 값(6b 배포 전에 맡긴 것, 지운 뒤)은 표시를 두지 않는다.
export type PayslipResultState = PayslipCheckResult & { saved?: PayslipSaveState };

export type PayslipProgress = {
  step: "confirm" | "result";
  payslip: PayslipExtraction;
  result: PayslipResultState | null;
};

export type StoredPayslipProgress = PayslipProgress & { format: number; contractId: string };

// contractId: 어느 계약서와 대조하던 것인지. 다른 계약서의 대조 화면에서는 이어 보지 않는다.
export function serializePayslipProgress(progress: PayslipProgress, contractId: string): string {
  const stored: StoredPayslipProgress = { format: FORMAT, contractId, ...progress };
  return JSON.stringify(stored);
}

// 맡겨 둔 값을 읽는다. 모양이 다르거나 이 화면에서 쓸 수 없으면 null.
// rulesVersion: 지금 대조 기준. 그사이 기준이 바뀌었으면 옛 결과는 버리고 확인 화면부터 다시 대조하게 한다.
export function parsePayslipProgress(raw: string | null, contractId: string, rulesVersion: string): PayslipProgress | null {
  if (!raw) return null;
  let v: Partial<StoredPayslipProgress> | null;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object" || v.format !== FORMAT || v.contractId !== contractId) return null;
  if (v.step !== "confirm" && v.step !== "result") return null;
  const payslip = PayslipExtractionSchema.safeParse(withPayslipDefaults(v.payslip));
  if (!payslip.success) return null;

  const fresh = v.result?.version === rulesVersion && Array.isArray(v.result?.results);
  const result = fresh ? (v.result ?? null) : null;
  return { step: v.step === "result" && result ? "result" : "confirm", payslip: payslip.data, result };
}

// 사생활 보호 모드 등에서는 저장소가 막혀 있을 수 있다. 실패하면 이어 보기만 안 될 뿐이니 넘어간다.
export function savePayslipProgress(progress: PayslipProgress, contractId: string) {
  try {
    sessionStorage.setItem(KEY, serializePayslipProgress(progress, contractId));
  } catch {}
}

export function loadPayslipProgress(contractId: string, rulesVersion: string): PayslipProgress | null {
  try {
    return parsePayslipProgress(sessionStorage.getItem(KEY), contractId, rulesVersion);
  } catch {
    return null;
  }
}
