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
export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <BackHeader title="로그인" fallback="/home" />
      <p className="text-body text-zinc-700">
        로그인하면 점검 결과를 저장해 두고, 급여명세서를 받을 때마다 그 계약서 기준으로 확인할 수 있어요.
      </p>
      <p className="mt-2 text-body-sm text-zinc-500">계약서 점검은 로그인 없이 돼요.</p>
      <div className="mt-6">
        <LoginButtons next="/home" />
      </div>
    </main>
  );
}
