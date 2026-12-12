"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LoginButtons, useAuth } from "@/components/AuthArea";
import { monthLabel, savedOn } from "@/components/issues/collect";
import { forgetSavedPayslip } from "@/components/payslip-progress-clear";
import { deletePayslip, getSavedPayslip, type SavedPayslipDetail } from "@/components/payslip-results-api";
import { PayslipResult } from "@/components/PayslipResult";
import { RemoveConfirm } from "@/components/RemoveConfirm";
import { ScreenHeader } from "@/components/ui";

const TITLE = "계산 결과";

type Loaded =
  | { status: "loading" }
  | { status: "ok"; item: SavedPayslipDetail }
  | { status: "missing" }
  | { status: "error"; message: string };

// 주소의 id를 읽는 동안과 불러오는 동안의 화면 (app/my/[id]/payslip/[pid]/page.tsx의 Suspense도 쓴다)
export function SavedPayslipLoading() {
  return (
    <>
      <ScreenHeader title={TITLE} backHref="/my" />
      <p role="status" className="py-12 text-center text-body-sm text-zinc-500">
        불러오고 있어요…
      </p>
    </>
  );
}

// /my/:id/payslip/:pid: 저장한 급여명세서 대조 결과 하나 (docs/plan-home.md 6-13). 마이와 내 계약서 화면의 "지난 급여명세서"에서 온다.
// 대조 직후의 결과 화면(PayslipResult)을 그대로 쓴다. 명세서 값을 저장하지 않아서 "입력한 내용 고치기"는 없고,
// 대신 "이달 다시 대조하기"(/my/:id/payslip, 사진부터)와 "이 대조 결과 지우기"를 둔다.
// 다른 사람 것이거나 없는 id, 주소의 계약서(:id)와 대조한 계약서가 다르면 찾지 못한 것으로 본다.
export function SavedPayslip({ contractId, payslipId }: { contractId: string; payslipId: string }) {
  const auth = useAuth();
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });

  const userId = auth.status === "ready" ? auth.user?.id : undefined;
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    getSavedPayslip(payslipId).then((res) => {
      if (!alive) return;
      if (res.ok) setLoaded(res.data.item.contractId === contractId ? { status: "ok", item: res.data.item } : { status: "missing" });
      // 404: 지웠거나 내 것이 아니다. 그 밖(인터넷, DB)은 서버가 준 안내를 그대로 보여 준다
      else setLoaded(res.status === 404 ? { status: "missing" } : { status: "error", message: res.message });
    });
    return () => {
      alive = false;
    };
  }, [userId, contractId, payslipId]);

  if (auth.status === "loading" || (userId && loaded.status === "loading")) return <SavedPayslipLoading />;

  if (!userId) {
    return (
      <>
        <ScreenHeader title={TITLE} backHref="/my" />
        <section className="squircle-3xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
          <p className="text-body text-zinc-700">로그인하면 저장한 급여명세서 계산 결과를 볼 수 있어요.</p>
          <div className="mt-4">
            <LoginButtons next={`/my/${contractId}/payslip/${payslipId}`} />
          </div>
        </section>
      </>
    );
  }

  if (loaded.status !== "ok") {
    return (
      <>
        <ScreenHeader title={TITLE} backHref="/my" />
        {/* 돌아가는 길은 머리줄의 ‹ 하나로 충분하다(12/11: "마이로 돌아가기" 버튼을 뺐다) */}
        <p role="alert" className={`py-12 text-center text-body ${loaded.status === "error" ? "text-red-700" : "text-zinc-700"}`}>
          {loaded.status === "error" ? loaded.message : "저장한 계산 결과를 찾지 못했어요."}
        </p>
      </>
    );
  }

  return <View item={loaded.item} />;
}

function View({ item }: { item: SavedPayslipDetail }) {
  const router = useRouter();
  const month = monthLabel(item.payMonth);
  // 마이와 내 계약서 화면 두 곳에서 들어오므로 ‹ 는 들어온 화면으로. 주소를 직접 열었으면 그 계약서 화면으로
  const back = () => (window.history.length > 1 ? router.back() : router.push(`/my/${item.contractId}`));

  return (
    <div className="flex flex-1 flex-col">
      <PayslipResult
        result={item.result}
        onBack={back}
        // 대조 직후 화면의 "기준 계약서" 줄과 같은 자리. 계약서의 금액은 이 응답에 없어서 일한 달을 적는다
        contractLine={
          <p className="mb-4 rounded-xl bg-zinc-100 px-4 py-3 text-body-sm text-zinc-700">
            기준 계약서: <strong className="font-semibold text-zinc-900">{item.contract.workplace?.trim() || "근무 장소 모름"}</strong> ·{" "}
            <span className="whitespace-nowrap">{monthLabel(item.payMonth, true)} 급여명세서</span>
          </p>
        }
        note={<p className="mb-4 text-body-sm text-zinc-500">{savedOn(item.createdAt)}에 계산한 결과예요.</p>}
        actions={
          // 다시 대조하면 같은 달 결과를 덮어쓴다(해결 표시도 비운다). 명세서 값을 저장하지 않아 사진부터 다시 올린다
          <Link
            href={`/my/${item.contractId}/payslip`}
            data-press
            className="flex min-h-14 w-full items-center justify-center squircle-2xl border border-zinc-200 bg-white px-4 py-3 text-center text-headline text-zinc-800 [--press-color:rgb(36_87_197/0.16)] transition active:scale-[0.98] active:bg-zinc-50"
          >
            {month} 다시 계산해 보기
          </Link>
        }
        bottom={
          <RemoveConfirm
            label="이 계산 결과 지우기"
            question={[`${month} 계산 결과를 지울까요?`, "지우면 되돌릴 수 없어요."]}
            remove={async () => {
              const res = await deletePayslip(item.id);
              // 이미 지워졌으면(다른 화면에서 지움) 지운 것과 같다
              if (!res.ok && res.status !== 404) return res.message;
              forgetSavedPayslip({ id: item.id }); // 이 탭에 맡겨 둔 대조 결과의 "저장했어요"도 거둔다
              // replace라 폰 뒤로가기로 지운 결과 화면에 돌아오지 않는다
              router.replace("/my");
              return null;
            }}
          />
        }
      />
    </div>
  );
}
