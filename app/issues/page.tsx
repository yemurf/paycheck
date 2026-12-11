import type { Metadata } from "next";
import { IssuesScreen } from "@/components/issues/IssuesScreen";

export const metadata: Metadata = {
  title: "사장님께 말할 것 | 페이체크",
  robots: { index: false }, // 사람마다 다른 개인 화면이라 검색에 노출하지 않는다
};

// /issues — 저장한 계약서들에서 모은 "사장님께 말할 것" 전체. 홈의 "전체 보기"로 온다. 하단 탭은 두지 않는다(‹ 로 홈에 돌아간다).
export default function IssuesPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <IssuesScreen />
    </main>
  );
}
