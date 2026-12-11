import type { Metadata } from "next";
import { Suspense } from "react";
import { ContractDetail } from "@/components/my/ContractDetail";

export const metadata: Metadata = {
  title: "내 계약서 | 페이체크",
  robots: { index: false }, // 사람마다 다른 개인 화면이라 검색에 노출하지 않는다
};

type Params = PageProps<"/my/[id]">["params"];

// 주소의 id는 요청이 와야 알 수 있어서 Suspense 안에서 읽는다 (cacheComponents: 바깥 틀은 미리 만들어 둔다)
async function Detail({ params }: { params: Params }) {
  const { id } = await params;
  return <ContractDetail contractId={id} />;
}

// /my/:id — 저장한 계약서(:id) 하나. 마이(/my)의 계약서 줄을 누르면 온다. 하단 탭은 두지 않는다(‹ 로 마이에 돌아간다).
export default function ContractPage({ params }: PageProps<"/my/[id]">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Suspense
        fallback={
          <p role="status" className="py-12 text-center text-body-sm text-zinc-500">
            불러오고 있어요…
          </p>
        }
      >
        <Detail params={params} />
      </Suspense>
    </main>
  );
}
