import type { Metadata } from "next";
import { Suspense } from "react";
import { SavedPayslip, SavedPayslipLoading } from "@/components/my/SavedPayslip";

export const metadata: Metadata = {
  title: "저장한 대조 결과 | 페이체크",
  robots: { index: false }, // 사람마다 다른 개인 화면이라 검색에 노출하지 않는다
};

type Params = PageProps<"/my/[id]/payslip/[pid]">["params"];

// 주소의 id는 요청이 와야 알 수 있어서 Suspense 안에서 읽는다 (cacheComponents: 바깥 틀은 미리 만들어 둔다)
async function View({ params }: { params: Params }) {
  const { id, pid } = await params;
  return <SavedPayslip contractId={id} payslipId={pid} />;
}

// /my/:id/payslip/:pid — 저장한 급여명세서 대조 결과(:pid) 하나를 다시 본다. :id는 대조한 계약서.
// 마이와 내 계약서 화면의 "지난 급여명세서"에서 온다. 하단 탭은 두지 않는다(‹ 로 들어온 화면에 돌아간다).
export default function SavedPayslipPage({ params }: PageProps<"/my/[id]/payslip/[pid]">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Suspense fallback={<SavedPayslipLoading />}>
        <View params={params} />
      </Suspense>
    </main>
  );
}
