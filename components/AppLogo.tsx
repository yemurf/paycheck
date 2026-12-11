import Link from "next/link";

// 앱 화면(홈, 점검 첫 화면, 마이)의 로고. 누르면 홈(/home)으로 간다. 랜딩 헤더의 로고만 랜딩(/)으로 간다(DESIGN.md 5장).
// 로고 크기(32px)는 그대로 두고 누르는 영역만 44px로 넓힌다. 음수 여백으로 아래 제목과의 간격은 그대로 둔다.
export function AppLogo() {
  return (
    <Link href="/home" aria-label="페이체크 홈으로" className="-my-1.5 flex min-h-11 w-fit shrink-0 items-center gap-2 active:opacity-70">
      {/* eslint-disable-next-line @next/next/no-img-element -- 정적 아이콘 */}
      <img src="/brand/paycheck-symbol.svg" alt="" width={32} height={32} className="squircle-mask" />
      <span className="text-headline font-bold text-blue-600">페이체크</span>
    </Link>
  );
}
