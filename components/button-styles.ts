// 파란 주 버튼의 모양 (DESIGN.md 5장). 랜딩 "내 계약서"에서 시작한 듀오링고식 버튼을 앱 전체의 파란 주 버튼에 쓴다.
// 아래 4px 진한 파랑(blue-800) 두께가 있고, 누르면 버튼이 4px 내려가며 두께가 사라져 실제로 눌린 것처럼 보인다(0.1초).
// 모바일에는 마우스를 올리는 동작이 없어서, 누르는 순간의 반응을 이것으로 준다(누름 빛 data-press와 함께).
// 마우스를 올리면 blue-500으로 조금 밝아질 뿐 떠오르지 않는다(hover:는 마우스가 있는 기기에서만 켜진다).
// PrimaryButton(button)과 같은 모양의 링크(Link, a)가 함께 쓴다. 크기·모서리·글자는 쓰는 곳에서 정한다.
//
// "use client" 파일(ui.tsx)에 두지 않는다: 서버 컴포넌트(랜딩 CTA, 홈 첫 방문, 소식 상세)가 클라이언트 파일에서
// 문자열을 가져오면 문자열이 아니라 클라이언트 참조가 된다.
export const PRIMARY_FILL =
  "bg-blue-600 text-white shadow-[0_4px_0_var(--color-blue-800)] transition-[translate,box-shadow,background-color] duration-100 ease-out hover:bg-blue-500 active:translate-y-1 active:bg-blue-600 active:shadow-none";

// 꺼진 주 버튼(button에만): 두께 없이 납작한 회색. 누를 수 없으니 눌러도 내려앉지 않는다.
// 글자 zinc-400은 꺼진 버튼이라 대비 기준(4.5:1)에서 빠진다(WCAG 1.4.3 예외). 읽혀야 하는 회색 버튼은 COPY_DONE_COLOR(ui.tsx).
export const PRIMARY_DISABLED =
  "disabled:bg-zinc-200 disabled:text-zinc-400 disabled:shadow-none disabled:hover:bg-zinc-200 disabled:active:translate-y-0";
