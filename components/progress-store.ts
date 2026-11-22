// 새로고침해도 확인 화면·결과 화면을 이어서 볼 수 있게, 진행 상태를 이 탭에만 잠깐 맡겨 둔다.
// 맡기는 것은 글자뿐이다: AI가 읽은 계약 내용, 사용자가 고친 값, 점검 결과. 사진은 맡기지 않는다.
// sessionStorage라서 탭을 닫으면 사라지고, 다른 탭이나 서버로는 가지 않는다.
// 처리 방식을 바꾸면 개인정보 처리 안내(app/privacy)도 같이 고친다.
import type { CheckResult } from "@/rules";
import type { ConfirmState } from "./ConfirmScreen";
import type { SaveInput } from "./saved-results-api";

const KEY = "pc_progress";
const FORMAT = 1; // 맡기는 모양을 바꾸면 올린다. 옛 모양으로 맡긴 값은 버린다.

export type Progress = {
  step: "confirm" | "result";
  sample: boolean; // 샘플 체험 중이었는지
  confirm: ConfirmState;
  result: CheckResult | null;
  checkedInput: SaveInput | null;
};

type Stored = Progress & { format: number; samplePage: boolean };

// samplePage: 샘플 체험 주소(/check/sample)에서 맡긴 것인지. 다른 주소에서 맡긴 진행 상태는 이어 보지 않는다.
export function serializeProgress(progress: Progress, samplePage: boolean): string {
  const stored: Stored = { format: FORMAT, samplePage, ...progress };
  return JSON.stringify(stored);
}

// 맡겨 둔 값을 읽는다. 모양이 다르거나 이 화면에서 쓸 수 없으면 null.
// rulesVersion: 지금 판정 기준. 그사이 기준이 바뀌었으면 옛 결과는 버리고 확인 화면부터 다시 점검하게 한다.
export function parseProgress(raw: string | null, samplePage: boolean, rulesVersion: string): Progress | null {
  if (!raw) return null;
  let v: Partial<Stored> | null;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object" || v.format !== FORMAT || v.samplePage !== samplePage) return null;
  if (v.step !== "confirm" && v.step !== "result") return null;
  if (!v.confirm || typeof v.confirm !== "object" || !v.confirm.contract || typeof v.sample !== "boolean") return null;

  const fresh = v.result?.ruleset?.version === rulesVersion && Array.isArray(v.result?.results);
  const result = fresh ? (v.result ?? null) : null;
  return {
    step: v.step === "result" && result ? "result" : "confirm",
    sample: v.sample,
    confirm: v.confirm,
    result,
    checkedInput: result ? (v.checkedInput ?? null) : null,
  };
}

// 사생활 보호 모드 등에서는 저장소가 막혀 있을 수 있다. 실패하면 이어 보기만 안 될 뿐이니 넘어간다.
export function saveProgress(progress: Progress, samplePage: boolean) {
  try {
    sessionStorage.setItem(KEY, serializeProgress(progress, samplePage));
  } catch {}
}

export function loadProgress(samplePage: boolean, rulesVersion: string): Progress | null {
  try {
    return parseProgress(sessionStorage.getItem(KEY), samplePage, rulesVersion);
  } catch {
    return null;
  }
}

export function clearProgress() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}
