// 값을 화면에 보여 줄 글자로 바꾸거나, 입력 칸의 글자를 값으로 바꾸는 작은 도우미. 서버와 브라우저 양쪽에서 쓴다.
// 금액은 여기가 아니라 rules/helpers.ts의 formatWon과 lib/money-input.ts에 있다.

// "2026-11-03" → "2026년 11월 3일". 형식이 다르면 받은 그대로 돌려준다
export function koreanDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일` : iso;
}

// 저장한 때(ISO 시각)를 한국 시간 날짜로: "11월 6일"
export const savedOn = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" }).format(new Date(iso));

// 입력 칸의 글자를 숫자로. 쉼표는 빼고 읽는다("1,234" → 1234). 빈 칸이거나 숫자가 아니면 null
export function toNumber(value: string): number | null {
  if (value.trim() === "") return null;
  const n = Number(value.replaceAll(",", ""));
  return Number.isFinite(n) ? n : null;
}
