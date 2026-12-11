import type { Metadata } from "next";
import { LoginButtons } from "@/components/AuthArea";
import { BackHeader } from "@/components/BackHeader";

export const metadata: Metadata = {
  title: "로그인 | 페이체크",
  robots: { index: false },
};

// 랜딩 헤더나 홈의 "로그인"을 누르면 오는 곳. 카카오와 구글 중 하나를 고른다. ‹ 를 누르면 들어온 화면으로 돌아간다.
// 로그인을 마치면 홈(/home)으로 간다. 실패·취소 안내도 홈에서 띄운다(LoginNotice).
// 저장 카드, /my, 급여명세서 화면은 이 화면을 거치지 않고 그 자리에서 두 버튼을 바로 보여준다.
// 배치(DESIGN.md 7장): 가운데에 로고와 로그인하면 무엇을 할 수 있는지 한 줄, 버튼은 엄지가 닿는 아래쪽.
// 버튼을 위에 붙이면 화면 아래 2/3가 비어 보였다.
export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <BackHeader title="로그인" fallback="/home" />
      {/* 남은 높이의 가운데보다 조금 위에 둔다(아래 여백을 더 크게). 정가운데면 버튼 묶음 쪽으로 처져 보인다 */}
      <div className="flex flex-1 flex-col items-center justify-center pb-12 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- 정적 아이콘 */}
        <img src="/brand/paycheck-symbol.svg" alt="" width={64} height={64} className="squircle-mask" />
        <p className="mt-3 text-headline font-bold text-blue-600">페이체크</p>
        <p className="mt-6 text-title2 text-balance">계약서를 저장하고 급여명세서까지 확인해요</p>
        <p className="mt-2 text-body text-zinc-600 text-balance">
          급여명세서를 받을 때마다 저장한 계약서 기준으로 맞게 받았는지 볼 수 있어요.
        </p>
      </div>
      <LoginButtons next="/home" />
      <p className="mt-4 text-center text-body-sm text-zinc-500">계약서 점검은 로그인 없이 돼요.</p>
    </main>
  );
}
