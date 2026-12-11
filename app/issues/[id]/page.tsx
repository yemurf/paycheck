import type { Metadata } from "next";
import { Suspense } from "react";
import { IssueDetail } from "@/components/issues/IssueDetail";
import { IssuesNote } from "@/components/issues/IssueNotes";

export const metadata: Metadata = {
  title: "사장님께 말할 것 | 페이체크",
  robots: { index: false }, // 사람마다 다른 개인 화면이라 검색에 노출하지 않는다
};

type Params = PageProps<"/issues/[id]">["params"];

// 주소의 id는 요청이 와야 알 수 있어서 Suspense 안에서 읽는다 (cacheComponents: 바깥 틀은 미리 만들어 둔다)
async function Detail({ params }: { params: Params }) {
  const { id } = await params;
  return <IssueDetail id={id} />;
}

// /issues/:id — 사장님께 말할 것 항목 하나의 상세. id는 "{계약서 id}-{규칙 id}".
// 홈의 미리보기와 전체 목록(/issues)에서 온다. 하단 탭은 두지 않는다(‹ 로 들어온 화면에 돌아간다).
export default function IssueDetailPage({ params }: PageProps<"/issues/[id]">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Suspense fallback={<IssuesNote text="불러오고 있어요…" status />}>
        <Detail params={params} />
      </Suspense>
    </main>
  );
}
