// 한국 시간(UTC+9) 계산에 같이 쓰는 값. 서버와 브라우저 양쪽에서 쓴다.
// 한국에는 서머타임이 없어서 UTC와의 차이가 늘 9시간이다.
export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;
export const KST_OFFSET_MS = 9 * HOUR_MS;

// 요일 이름. Date의 getUTCDay()·getDay()가 돌려주는 순서다(0 = 일요일)
export const WEEKDAYS: readonly string[] = ["일", "월", "화", "수", "목", "금", "토"];
