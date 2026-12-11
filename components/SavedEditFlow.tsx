"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, checkContract } from "@/lib/api-client";
import type { CheckResult } from "@/rules";
import { LoginButtons, useAuth } from "./AuthArea";
import { ConfirmScreen, type ConfirmState, type ConfirmText } from "./ConfirmScreen";
import { startFresh } from "./progress-store";
import { ResultScreen } from "./ResultScreen";
import { toConfirmState } from "./saved-edit";
import { getSavedDetail, updateResult, type SavedDetail, type SaveInput } from "./saved-results-api";
import { ScreenHeader } from "./ui";

const TITLE = "계약 내용 고치기";

// 확인 화면(ConfirmScreen)을 그대로 쓰되, AI가 방금 읽은 것이 아니라 저장해 둔 내용이라 문구만 바꾼다
const EDIT_TEXT: ConfirmText = {
  title: TITLE,
  lead: "저장한 계약 내용이에요",
  body: "계약서와 다른 곳을 고쳐 주세요. 고친 값으로 다시 점검해서 저장해요.",
  submit: "저장하고 다시 점검하기",
  working: "고친 내용으로 다시 점검하고 있어요",
};

type Loaded = { status: "loading" } | { status: "ok"; item: SavedDetail } | { status: "error"; message: string };

// /my/:id/edit: 저장한 계약 내용을 고친다. 내 계약서 화면(/my/:id)의 "수정"으로 들어오고, 돌아갈 곳도 그 화면이다.
// 점검 결과를 직접 고치는 화면이 아니다. 계약 내용을 고치면 규칙 코드가 다시 판정하고, 서버가 내용과 결과를 함께 바꾼다.
// 급여명세서 대조가 저장한 계약 내용을 기준으로 하니, 잘못 저장된 값을 사진부터 다시 올리지 않고 바로잡게 한다.
export function SavedEditFlow({ contractId }: { contractId: string }) {
  // 화면 상태가 페이지를 떠나도 남는다(cacheComponents). '계약 내용 고치기'를 다시 누르고 들어오면
  // 지난번에 고치던 값이나 결과 화면이 아니라 저장된 내용부터 다시 보여 주게, 새로 들어올 때마다 새로 만든다.
  // 폰 뒤로가기로 돌아온 경우에는 보던 화면이 그대로 남는다.
  const { bfcacheId } = useRouter();
  return <Loader key={bfcacheId} contractId={contractId} />;
}

function Loader({ contractId }: { contractId: string }) {
  const auth = useAuth();
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });

  const userId = auth.status === "ready" ? auth.user?.id : undefined;
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    getSavedDetail(contractId).then((res) => {
      if (!alive) return;
      setLoaded(res.ok ? { status: "ok", item: res.data.item } : { status: "error", message: res.message });
    });
    return () => {
      alive = false;
    };
  }, [userId, contractId]);

  if (auth.status === "loading" || (userId && loaded.status === "loading")) {
    return (
      <>
        <ScreenHeader title={TITLE} backHref={`/my/${contractId}`} />
        <p role="status" className="py-12 text-center text-body-sm text-zinc-500">
          불러오고 있어요…
        </p>
      </>
    );
  }

  if (!userId) {
    return (
      <>
        <ScreenHeader title={TITLE} backHref={`/my/${contractId}`} />
        <section className="squircle-3xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
          <p className="text-body text-zinc-700">로그인하면 저장한 계약 내용을 고칠 수 있어요.</p>
          <div className="mt-4">
            <LoginButtons next={`/my/${contractId}/edit`} />
          </div>
        </section>
      </>
    );
  }

  if (loaded.status !== "ok") {
    return (
      <>
        {/* 계약서를 못 찾았으면 그 계약서 화면(/my/:id)도 열리지 않으니 마이로 돌아간다 */}
        <ScreenHeader title={TITLE} backHref="/my" />
        <div className="flex flex-col items-center py-12 text-center">
          <p role="alert" className="text-body text-red-700">
            {loaded.status === "error" ? loaded.message : "저장한 계약서를 찾지 못했어요."}
          </p>
          <Link
            href="/my"
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl border border-zinc-200 px-4 text-body-sm font-semibold text-zinc-800 active:bg-zinc-50"
          >
            마이로 돌아가기
          </Link>
        </div>
      </>
    );
  }

  return <Steps contractId={contractId} item={loaded.item} />;
}

// 계약 내용 고치기 → 다시 점검한 결과. 계약서 점검과 같은 화면(ConfirmScreen, ResultScreen)을 쓴다.
function Steps({ contractId, item }: { contractId: string; item: SavedDetail }) {
  const router = useRouter();
  const [step, setStep] = useState<"confirm" | "result">("confirm");
  const [confirm, setConfirm] = useState<ConfirmState>(() => toConfirmState(item));
  const [result, setResult] = useState<CheckResult | null>(null);

  function go(next: "confirm" | "result") {
    setStep(next);
    window.scrollTo(0, 0);
  }

  // 점검한 뒤에 저장한다. 점검에서 막히면(잘못된 값, 요청 제한) 저장해 둔 내용은 바뀌지 않는다.
  // 화면에 보여 주는 결과는 점검 응답이다(쉬운 설명이 붙어 있다). 저장되는 결과는 서버가 같은 규칙으로 다시 판정한 것이라
  // 판정은 같고, 쉬운 설명만 저장하지 않는다(lib/saved-results.ts).
  async function checkAndSave(input: SaveInput): Promise<CheckResult> {
    const checked = await checkContract(input.contract, input.weeklyHours, input.minor, false);
    const saved = await updateResult(contractId, input);
    if (!saved.ok) throw new ApiError("SAVE_FAILED", `고친 내용을 저장하지 못했어요. ${saved.message}`);
    return checked;
  }

  return (
    <div key={step} className="flex flex-1 animate-screen-in flex-col">
      {step === "confirm" && (
        <ConfirmScreen
          state={confirm}
          onChange={setConfirm}
          isSample={false}
          check={checkAndSave}
          text={EDIT_TEXT}
          onChecked={(r) => {
            setResult(r);
            go("result");
          }}
          onBack={() => router.push(`/my/${contractId}`)}
        />
      )}
      {step === "result" && result && (
        <ResultScreen
          result={result}
          banner={<SavedBanner contractId={contractId} />}
          saveInput={null /* 이미 저장했으니 저장 카드는 띄우지 않는다 */}
          // 사진 없이 저장한 값만 고치는 화면이라 '사진 더 넣기'는 없다
          canAddPhoto={false}
          onAddPhoto={() => {}}
          onEdit={() => go("confirm")}
          // 다른 계약서를 점검하려는 것이 분명하니 점검 탭의 고르기를 건너뛰고 동의 화면부터 연다(NewCheckLink와 같다)
          onRestart={() => {
            startFresh("contract");
            router.push("/check");
          }}
        />
      )}
    </div>
  );
}

// 결과 화면 제목 아래: 고친 내용이 저장됐다는 것과 돌아갈 곳. 내 계약서의 저장 안내(파란 상자)와 같은 모양이다.
function SavedBanner({ contractId }: { contractId: string }) {
  return (
    <div role="status" className="mb-4 squircle-2xl bg-blue-50 px-4 pt-3 pb-1 text-body text-blue-800">
      <p className="flex gap-2">
        {/* 아이콘을 첫 줄 가운데에 맞춘다 (1lh = 한 줄 높이) */}
        <span className="flex h-[1lh] shrink-0 items-center">
          <Check aria-hidden className="size-5 animate-pop" />
        </span>
        고친 내용으로 다시 점검하고 저장했어요. 급여명세서도 이제 고친 내용을 기준으로 확인해요.
      </p>
      <Link
        href={`/my/${contractId}`}
        className="ml-7 inline-flex min-h-11 items-center text-body-sm font-semibold text-blue-700 underline underline-offset-2"
      >
        내 계약서로 돌아가기
      </Link>
    </div>
  );
}
