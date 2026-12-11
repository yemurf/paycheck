// 랜딩에서만 쓰는 단색 그림자 (DESIGN.md 9장). 카드 아래에 얇은 두께를 주는 장식이라 globals.css 공통 토큰으로 올리지 않는다.
// 다른 화면에는 쓰지 않는다(예외: 홈 첫 방문 화면은 히어로의 문서 카드 HERO_DOC을 그대로 쓴다). 모서리는 쓰는 곳에서 squircle-*·rounded-*로 따로 정한다.

// 흰 카드(통계 카드, 문장 카드, 급여명세서 대조 카드)
export const CARD = "border border-zinc-200 bg-white shadow-[0_3px_0_var(--color-zinc-200),0_8px_20px_rgb(24_24_27/0.05)]";
// 수습 기간 급여 결과 카드: 실제 결과 카드처럼 빨간 테두리 ("기준과 달라요")
export const CARD_PROBLEM = "border-[1.5px] border-red-200 bg-white shadow-[0_4px_0_var(--color-red-100),0_8px_20px_rgb(24_24_27/0.04)]";
// 연파랑 띠 위의 단계 카드
export const CARD_STEP = "border border-blue-100 bg-white shadow-[0_3px_0_var(--color-blue-100)]";
// 판정 칩
export const CHIP = "border border-zinc-200 bg-white shadow-[0_2px_0_var(--color-zinc-200)]";
// 히어로의 기울어진 문서 카드: 파란 테두리에 오른쪽 아래로 밀린 파란 그림자
export const HERO_DOC = "border-2 border-blue-600 bg-blue-50 shadow-[8px_10px_0_var(--color-blue-600)]";
// 주 버튼 "내 계약서"의 아래 두께(예전 CTA_EDGE)는 앱 전체의 파란 주 버튼이 같이 쓰게 되어 components/button-styles.ts로 옮겼다.
