// 랜딩에서만 쓰는 단색 그림자 (DESIGN.md 9장). 카드 아래에 얇은 두께를 주는 장식이라 globals.css 공통 토큰으로 올리지 않는다.
// 다른 화면에는 쓰지 않는다. 모서리는 쓰는 곳에서 squircle-*·rounded-*로 따로 정한다.

// 흰 카드(통계 카드, 문장 카드)
export const CARD = "border border-zinc-200 bg-white shadow-[0_3px_0_var(--color-zinc-200),0_8px_20px_rgb(24_24_27/0.05)]";
// 수습 기간 급여 결과 카드: 실제 결과 카드처럼 빨간 테두리 ("기준과 달라요")
export const CARD_PROBLEM = "border-[1.5px] border-red-200 bg-white shadow-[0_4px_0_var(--color-red-100),0_8px_20px_rgb(24_24_27/0.04)]";
// 급여명세서 대조표: 계약서와 같다는 뜻의 초록 테두리
export const CARD_MATCH = "border-[1.5px] border-green-200 bg-white shadow-[0_4px_0_var(--color-green-100),0_8px_20px_rgb(24_24_27/0.04)]";
// 연파랑 띠 위의 단계 카드
export const CARD_STEP = "border border-blue-100 bg-white shadow-[0_3px_0_var(--color-blue-100)]";
// 판정 칩
export const CHIP = "border border-zinc-200 bg-white shadow-[0_2px_0_var(--color-zinc-200)]";
// 히어로의 기울어진 문서 카드: 파란 테두리에 오른쪽 아래로 밀린 파란 그림자
export const HERO_DOC = "border-2 border-blue-600 bg-blue-50 shadow-[8px_10px_0_var(--color-blue-600)]";
// 주 버튼 "내 계약서": 아래 4px 진한 파랑 두께. 누르면 버튼이 4px 내려가며 두께가 사라져 실제로 눌린 것처럼 보인다.
// 모바일에는 마우스를 올리는 동작이 없어서, 누르는 순간의 반응을 이것으로 준다(누름 빛 data-press와 함께).
export const CTA_EDGE =
  "shadow-[0_4px_0_var(--color-blue-800)] active:translate-y-1 active:shadow-none transition-[translate,box-shadow,background-color] duration-100 ease-out";
