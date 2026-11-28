import type { Metadata } from "next";
import { Suspense } from "react";
import { PayslipFlow } from "@/components/PayslipFlow";

export const metadata: Metadata = {
  title: "급여명세서 대조 | 페이체크",
  robots: { index: false }, // 사람마다 다른 개인 화면이라 검색에 노출하지 않는다
};

type Params = PageProps<"/my/[id]/payslip">["params"];

// 주소의 id는 요청이 와야 알 수 있어서 Suspense 안에서 읽는다 (cacheComponents: 바깥 틀은 미리 만들어 둔다)
async function Flow({ params }: { params: Params }) {
  const { id } = await params;
  return <PayslipFlow contractId={id} />;
}

// /my/:id/payslip — 저장한 계약서(:id)를 기준으로 급여명세서를 대조한다.
export default function PayslipPage({ params }: PageProps<"/my/[id]/payslip">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Suspense
        fallback={
          <p role="status" className="py-12 text-center text-body-sm text-zinc-500">
            불러오고 있어요…
          </p>
        }
      >
        <Flow params={params} />
      </Suspense>
    </main>
  );
}
