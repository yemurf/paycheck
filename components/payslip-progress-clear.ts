// 탭에 맡겨 둔 급여명세서 대조(payslip-progress.ts)를 지우거나, 그 안의 "저장했어요"만 거둔다.
// payslip-progress.ts와 따로 둔다: 그 파일은 읽을 때 모양을 확인하느라 zod(gzip 32KB)를 쓰는데,
// 여기 함수만 쓰는 화면(마이의 계약서 상세, 저장한 대조 결과, 설정의 탈퇴)까지 zod를 받을 이유가 없다.
// 그래서 이 파일은 zod나 스키마 파일의 값을 가져오지 않는다(타입만 가져온다. 타입은 빌드에서 지워진다).
import type { StoredPayslipProgress } from "./payslip-progress";

export const PAYSLIP_PROGRESS_KEY = "pc_payslip_progress";

// 저장한 대조 결과를 지운 뒤, 맡겨 둔 결과의 "저장했어요"를 거둔다(대조 결과는 그대로 둔다).
// 지운 결과를 다시 "저장했어요"라고 보여 주지 않으려는 것이다(docs/plan-home.md 6.6).
// match: 지운 대조 결과의 id, 또는 지운·고친 계약서의 id(그 계약서로 대조한 결과가 모두 지워진다). 고칠 것이 없으면 null.
export function dropSavedMark(raw: string | null, match: { id?: string; contractId?: string }): string | null {
  if (!raw) return null;
  let v: StoredPayslipProgress | null;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  const saved = v?.result?.saved;
  if (!v || !v.result || saved?.status !== "saved") return null;
  if (saved.id !== match.id && (!match.contractId || v.contractId !== match.contractId)) return null;
  const { saved: _drop, ...rest } = v.result; // eslint-disable-line @typescript-eslint/no-unused-vars
  return JSON.stringify({ ...v, result: rest });
}

export function forgetSavedPayslip(match: { id?: string; contractId?: string }) {
  try {
    const next = dropSavedMark(sessionStorage.getItem(PAYSLIP_PROGRESS_KEY), match);
    if (next) sessionStorage.setItem(PAYSLIP_PROGRESS_KEY, next);
  } catch {}
}

export function clearPayslipProgress() {
  try {
    sessionStorage.removeItem(PAYSLIP_PROGRESS_KEY);
  } catch {}
}
