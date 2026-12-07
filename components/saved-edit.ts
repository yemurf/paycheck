// 저장한 계약서를 '계약 내용 고치기' 화면(SavedEditFlow)에 채워 넣을 값으로 바꾼다.
import type { SavedDetail } from "../lib/saved-results";
import type { ConfirmState } from "./ConfirmScreen";

// 근거 문장과 흐릿한 항목 목록은 저장하지 않으니(lib/saved-results.ts) 빈 목록으로 채운다.
// 급여 금액은 저장하기 전에 이미 확인받은 값이라 '계약서의 금액과 같아요'를 체크해 둔다.
// 나이도 저장할 때 고른 값 그대로 둔다. 주 근로시간은 입력 칸이 글자를 받아서 글자로 바꾼다.
export function toConfirmState(item: Pick<SavedDetail, "contract" | "weeklyHours" | "minor">): ConfirmState {
  return {
    contract: { ...item.contract, evidence: [], low_confidence_fields: [] },
    weeklyHours: item.weeklyHours == null ? "" : String(item.weeklyHours),
    wageConfirmed: true,
    minor: item.minor,
  };
}
