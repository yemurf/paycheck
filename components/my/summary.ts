// 마이(/my)와 내 계약서 화면(/my/:id)에 쓰는 글자 계산. 화면 코드 없이 계산만 둔다(테스트하기 쉽게).
// 테스트(vitest)에는 "@/" 경로 별칭이 없어서, 실행되는 import는 상대 경로로 쓴다.
import type { SavedSummary } from "../../lib/saved-results";

// 로그인 수단. 회원 번호는 "kakao:123" 또는 "google:123" 모양이다(lib/session.ts).
// 앞말이 없는 옛 번호는 카카오로 본다(lib/admin.ts와 같다).
export type Provider = "kakao" | "google";

export const providerOf = (userId: string): Provider => (userId.startsWith("google:") ? "google" : "kakao");

// 글 속에서 부르는 이름. 둘 다 "로"가 붙는다: "카카오로 로그인했어요", "구글로 로그인했어요"
export const PROVIDER_NAME: Record<Provider, string> = { kakao: "카카오", google: "구글" };

// 프로필 동그라미에 넣는 이름 첫 글자. 이름이 없거나 빈칸뿐이면 null (동그라미에 사람 아이콘을 둔다).
// 이모지처럼 여러 코드가 한 글자를 이루는 이름도 한 글자로 자른다.
export function initialOf(name: string | null | undefined): string | null {
  const trimmed = name?.trim();
  if (!trimmed) return null;
  const [first] = new Intl.Segmenter("ko", { granularity: "grapheme" }).segment(trimmed);
  return first?.segment ?? null;
}

// 계약서 점검 결과 개수의 이름과 숫자 색 (DESIGN.md 4장: 0은 회색).
export const COUNTS = [
  { key: "problem", label: "기준과 달라요", tone: "text-red-600" },
  { key: "check", label: "확인 필요", tone: "text-amber-700" },
  { key: "ok", label: "문제 없음", tone: "text-green-700" },
] as const;

export type CountKey = (typeof COUNTS)[number]["key"];

// 마이의 계약서 한 줄에 적는 개수: 사장님께 말할 것이 있는 상태(기준과 달라요, 확인 필요)만, 0개인 것은 뺀다.
// 빈 배열이면 화면은 "문제 없어요" 한마디만 적는다.
export function rowCounts(counts: SavedSummary["counts"]): CountKey[] {
  return COUNTS.filter((c) => c.key !== "ok" && counts[c.key] > 0).map((c) => c.key);
}

const dot = (iso: string | null) => (iso ? iso.replaceAll("-", ".") : null);

// 계약 기간: "2026.09.01 – 2027.02.28", 기간을 정하지 않았으면 "2026.09.01부터 · 기간 정함 없음"
export function periodText(p: SavedSummary["period"]): string {
  const start = dot(p.start) ?? "시작일 모름";
  if (p.indefinite) return `${start}부터 · 기간 정함 없음`;
  return `${start} – ${dot(p.end) ?? "종료일 모름"}`;
}
