import Link from "next/link";
import { AuthArea } from "@/components/AuthArea";

// 랜딩 헤더: 로고(랜딩으로 가는 링크) + 로그인 영역. 모바일과 데스크톱이 같다.
// 로그인 전에는 연파랑 "로그인"(DESIGN.md 7장의 랜딩 예외), 로그인 뒤에는 이름 + "홈"(/home) + 로그아웃.
// 점검 시작은 히어로의 "내 계약서" 버튼이 맡는다.
export function Header() {
  return (
    <header className="border-b border-zinc-200">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-2">
        <Link href="/" className="flex min-h-11 shrink-0 items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- 정적 아이콘 */}
          <img src="/brand/paycheck-symbol.svg" alt="" width={32} height={32} className="squircle-mask" />
          <span className="text-title3 text-blue-600">페이체크</span>
        </Link>
        <div className="min-w-0">
          <AuthArea next="/" variant="landing" />
        </div>
      </div>
    </header>
  );
}
