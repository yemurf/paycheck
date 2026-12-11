// 새로고침해도 확인 화면·결과 화면을 이어서 볼 수 있게, 진행 상태를 이 탭에만 잠깐 맡겨 둔다.
// 맡기는 것은 글자뿐이다: AI가 읽은 계약 내용, 사용자가 고친 값, 점검 결과. 사진은 맡기지 않는다.
// sessionStorage라서 탭을 닫으면 사라지고, 다른 탭이나 서버로는 가지 않는다.
// 처리 방식을 바꾸면 개인정보처리방침(app/privacy)도 같이 고친다.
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

// 새 점검 시작: 맡겨 둔 값을 지우고, 화면에 남아 있는 이전 점검도 버리라고 알린다.
// 점검 탭(TabBar)과 "내 계약서" 버튼(NewCheckLink)이 이동하기 직전에 부른다.
// 맡겨 둔 값만 지우면 모자라다: 다른 화면에 다녀와도 점검 화면의 상태는 그대로 남아 있어서(cacheComponents),
// 돌아오면 이전 확인·결과 화면이 그대로 보이고 맡겨 둔 값도 다시 생긴다. 그래서 횟수를 올려 App이 점검 흐름을 새로 만들게 한다.
let freshCount = 0;
const freshListeners = new Set<() => void>();

// 새 점검을 어느 화면부터 열지. "choose": 점검 탭 첫 화면(근로계약서 점검 / 급여명세서 확인 고르기),
// "contract": 근로계약서 점검 첫 화면(가리기 안내). "내 계약서 확인하기" 버튼은 무엇을 할지 이미 정해서 누르니 고르기를 건너뛴다.
export type FreshOpening = "choose" | "contract";
let freshOpening: FreshOpening = "choose";

export function startFresh(opening: FreshOpening = "choose") {
  clearProgress();
  freshOpening = opening;
  freshCount += 1;
  freshListeners.forEach((listener) => listener());
}

// 마지막으로 새 점검을 시작할 때 고른 첫 화면. 이 탭을 새로 열면(주소를 직접 열면) "choose"다.
export const freshOpeningNow = () => freshOpening;

// 점검 화면이 보이는 채로 /check로 넘어가며 새 점검을 시작할 때 쓴다(샘플 결과의 "내 계약서 확인하기").
// 그 자리에서 startFresh를 부르면 떠나는 화면이 먼저 새로 그려져서, 샘플 고르기 화면이 잠깐 비친다.
// 그래서 어느 화면부터 열지만 적어 두고, 도착한 /check가 보이는 순간(App) startFreshIfAsked로 시작한다.
let arrivalOpening: FreshOpening | null = null;

export function startFreshOnArrival(opening: FreshOpening) {
  arrivalOpening = opening;
}

export function startFreshIfAsked() {
  if (arrivalOpening == null) return;
  const opening = arrivalOpening;
  arrivalOpening = null;
  startFresh(opening);
}

export function subscribeFresh(listener: () => void) {
  freshListeners.add(listener);
  return () => {
    freshListeners.delete(listener);
  };
}

// 지금까지 새 점검을 시작한 횟수. 이 탭을 새로 열면 0부터다.
export const freshCountNow = () => freshCount;
