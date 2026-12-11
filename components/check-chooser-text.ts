// 점검 탭 고르기 화면(CheckChooser)의 안내 상자 문구와, "급여명세서 확인"을 눌렀을 때 갈 곳.
// 화면 없이 테스트할 수 있게 글자와 판단만 여기에 둔다.
// 테스트(vitest)가 "@/" 경로의 실제 코드를 못 찾아서 상대 경로로 가져온다
import type { SavedSummary } from "../lib/saved-results";

type Item = Pick<SavedSummary, "id" | "workplace" | "createdAt">;

// 저장한 계약서를 어디까지 불러왔는지.
// guest: 로그인 전. error: 로그인은 했는데 목록을 불러오지 못함(인터넷, 저장 기능 준비 중).
export type SavedContracts =
  | { status: "loading" }
  | { status: "guest" }
  | { status: "ok"; items: Item[] }
  | { status: "error" };

export type Note = { title: string; lines: string[] };

// 목록은 최근 50개까지만 온다(lib/saved-results.ts의 listResults). 50개면 더 있을 수 있어서 "50개"라고 단정하지 않는다.
const LIST_LIMIT = 50;
// 안내 상자에 이름을 적는 계약서 수. 더 있으면 "외 N개"로 줄인다(360px 폰에서 한두 줄에 들어가게).
const NAMED = 2;

// 저장한 날짜는 한국 시간으로 "12월 3일" (내 계약서 카드의 "12월 3일 점검"과 같은 날짜)
const savedOn = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" }).format(new Date(iso));

// 계약서를 부르는 이름. 근무지 이름이 없으면 저장한 날짜로 대신한다. 뒤에 "계약서"가 붙는 자리에 쓴다.
const labelOf = (item: Item) => item.workplace?.trim() || `${savedOn(item.createdAt)}에 저장한`;

// 안내 상자에 적을 말. 불러오는 중이거나 불러오지 못했으면 null(상자를 그리지 않는다).
export function savedContractsNote(saved: SavedContracts): Note | null {
  if (saved.status === "loading" || saved.status === "error") return null;
  if (saved.status === "guest") {
    return {
      title: "급여명세서는 저장한 계약서와 비교해요",
      lines: ["계약서 점검은 로그인 없이 돼요.", "저장할 때만 카카오나 구글로 로그인해요."],
    };
  }
  const { items } = saved;
  if (items.length === 0) {
    return {
      title: "저장한 계약서가 아직 없어요",
      lines: ["급여명세서는 저장한 계약서와 비교해요.", "먼저 근로계약서를 점검하고 저장해 주세요."],
    };
  }
  // 같은 가게의 계약서를 여러 번 저장했으면 이름은 한 번만 적는다
  const labels = [...new Set(items.map(labelOf))];
  const named = labels.slice(0, NAMED);
  const others = items.filter((item) => !named.includes(labelOf(item))).length;
  return {
    title: items.length >= LIST_LIMIT ? `저장한 계약서 ${LIST_LIMIT}개 이상` : `저장한 계약서 ${items.length}개`,
    lines: [
      `${named.join(", ")}${others > 0 ? ` 외 ${others}개의` : ""} 계약서가 있어요.`,
      items.length === 1 ? "급여명세서는 이 계약서와 비교해요." : "급여명세서는 이 가운데 하나를 골라 비교해요.",
    ],
  };
}

// "급여명세서 확인"을 누르면 갈 곳. 주소면 그 화면으로, "gate"면 안내 화면(로그인 또는 먼저 점검)을 보여 준다.
// 아직 불러오는 중이면 null(다 불러온 뒤에 다시 묻는다).
// - 계약서가 있으면: 가장 최근에 저장한 계약서의 급여명세서 사진 올리기로 바로 간다(payslipHref).
//   여러 개면 사진 올리기 화면 위의 "기준 계약서"에서 다른 가게로 바꾼다(components/PayslipFlow.tsx).
// - 불러오지 못함: 내 계약서로 보낸다. 다시 불러오고, 안 되면 그 화면이 이유를 알려 준다.
export function payslipTarget(saved: SavedContracts): string | "gate" | null {
  if (saved.status === "loading") return null;
  if (saved.status === "guest") return "gate";
  if (saved.status === "error") return "/my";
  if (saved.items.length === 0) return "gate";
  return payslipHref(saved.items[0].id);
}

// 급여명세서 확인(사진 올리기부터)의 주소. 목록은 최근에 저장한 것부터 오니, 홈과 점검 탭은 items[0]을 넘긴다.
export const payslipHref = (contractId: string) => `/my/${encodeURIComponent(contractId)}/payslip`;
