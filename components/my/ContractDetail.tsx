"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LoginButtons, useAuth } from "@/components/AuthArea";
import { savedOn, storeNames } from "@/components/issues/collect";
import { matchTerms } from "@/components/match-terms";
import { deleteResult, getResult, type SavedSummary } from "@/components/saved-results-api";
import { ScreenHeader } from "@/components/ui";
import { ResultCounts } from "./ResultCounts";
import { periodText } from "./summary";

type Loaded = { status: "loading" } | { status: "ok"; item: SavedSummary } | { status: "error"; message: string };

const TITLE = "내 계약서";

// /my/:id: 저장한 계약서 하나. 마이(/my)의 계약서 줄을 누르면 온다. 하단 탭은 두지 않는다(‹ 로 마이에 돌아간다).
// 급여명세서를 무엇과 대조하는지 보여 주고, 여기서 계약 내용을 고치거나(/my/:id/edit) 대조를 시작하거나(/my/:id/payslip) 지운다.
// 12/10까지는 이 내용이 마이의 카드 안에 있었다. 마이를 한 줄 목록으로 바꾸면서 이 화면으로 옮겼다(docs/plan-home.md 4단계).
export function ContractDetail({ contractId }: { contractId: string }) {
  const auth = useAuth();
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });

  const userId = auth.status === "ready" ? auth.user?.id : undefined;
  // 다른 화면에 다녀와도 이 화면의 상태는 그대로 남는다(cacheComponents). 그사이 계약 내용을 고쳤을 수 있으니
  // 다시 보일 때마다 새로 불러온다. 불러오는 동안에는 보던 내용을 그대로 둔다(화면이 깜빡이지 않게).
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    getResult(contractId).then((res) => {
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
        <ScreenHeader title={TITLE} backHref="/my" />
        <p role="status" className="py-12 text-center text-body-sm text-zinc-500">
          불러오고 있어요…
        </p>
      </>
    );
  }

  if (!userId) {
    return (
      <>
        <ScreenHeader title={TITLE} backHref="/my" />
        <section className="squircle-3xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
          <p className="text-body text-zinc-700">로그인하면 저장한 계약서를 볼 수 있어요.</p>
          <div className="mt-4">
            <LoginButtons next={`/my/${contractId}`} />
          </div>
        </section>
      </>
    );
  }

  if (loaded.status !== "ok") {
    return (
      <>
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

  return <Detail item={loaded.item} />;
}

function Detail({ item }: { item: SavedSummary }) {
  const terms = matchTerms(item);
  // 가게 이름이 없으면 "11월 6일 저장한 계약서" (마이의 목록, 홈의 가게 고르기와 같은 이름)
  const name = storeNames([item]).get(item.id) ?? "저장한 계약서";

  return (
    <div className="flex flex-1 flex-col">
      <ScreenHeader title={TITLE} backHref="/my" />

      {/* 가게 이름은 화면 제목(20px)보다 한 단계 작은 18px. 계약서가 여러 장일 때 어느 계약서인지 알리는 이름이다 */}
      <h2 className="text-title3">{name}</h2>
      {/* 줄이 바뀌더라도 · 에서만 */}
      <p className="mt-1 text-caption text-zinc-500">
        <span className="whitespace-nowrap">{savedOn(item.createdAt)} 점검</span>
        {" · "}
        <span className="whitespace-nowrap tabular-nums">{periodText(item.period)}</span>
      </p>

      {/* 급여명세서를 무엇과 대조하는지(components/match-terms.ts) */}
      <section className="mt-4 squircle-3xl bg-zinc-50 p-4">
        {/* 저장한 값이 계약서와 다르면 사진부터 다시 올리지 않고 여기서 고친다 (/my/:id/edit). 고치면 다시 점검해서 저장한다.
            고치는 값(이 상자) 바로 옆에 두고, 확인 화면의 "수정"과 같은 알약 모양을 쓴다. 회색 상자(zinc-50) 위라 알약은 한 단계 진한 회색(zinc-200/70)으로 채우고 테두리는 두지 않는다.
            보이는 알약은 30px, 누르는 영역은 바깥 8px씩 더해 46px. 제목 첫 줄이 알약 가운데에 오게 제목을 4px 내린다(제목이 두 줄이어도 첫 줄에 맞게) */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 pt-1 text-body-sm font-semibold text-zinc-700">{terms.title}</h3>
          <Link href={`/my/${item.id}/edit`} aria-label="계약 내용 고치기" className="group -mt-2 -mr-2 -mb-3 shrink-0 p-2">
            <span className="block rounded-full bg-zinc-200/70 px-3 py-1 text-body-sm font-semibold text-zinc-700 transition group-active:scale-95">
              수정
            </span>
          </Link>
        </div>
        <dl className="mt-2 space-y-1 text-body-sm">
          {terms.rows.map((row) => (
            <div key={row.label} className="flex gap-2">
              <dt className="w-20 shrink-0 text-zinc-500">{row.label}</dt>
              <dd className="font-semibold text-zinc-900 tabular-nums">{row.value}</dd>
            </div>
          ))}
        </dl>
        {terms.notes.length > 0 && (
          <p className="mt-2 text-body-sm text-zinc-700">
            {terms.notes.map((sentence) => (
              <span key={sentence} className="block text-balance">
                {sentence}
              </span>
            ))}
          </p>
        )}
      </section>

      {/* 이 계약서를 기준으로 급여명세서를 대조한다 (/my/:id/payslip). 이 화면의 주된 행동이라 파란 주 버튼(56px) 하나다.
          다음 단계로 넘어가는 버튼이라 홈의 같은 버튼처럼 화살표를 붙인다 */}
      <Link
        href={`/my/${item.id}/payslip`}
        data-press
        className="group mt-6 flex min-h-14 w-full items-center justify-center gap-1 squircle-2xl bg-blue-600 px-4 py-3 text-center text-headline text-white shadow-sm shadow-blue-600/20 transition duration-200 ease-out hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-lg hover:shadow-blue-600/30 active:scale-[0.98] active:bg-blue-700"
      >
        급여명세서 확인하기
        <ArrowRight aria-hidden className="size-5 shrink-0 transition-transform duration-200 ease-out group-hover:translate-x-1" />
      </Link>

      {/* 계약서 점검 결과. 이름(라벨)은 위 상자의 '시급' 같은 라벨처럼 개수와 같은 14px에 색(zinc-500)으로만 구분한다.
          이름을 윗줄에 따로 두어 개수 세 개가 좁은 화면에서도 한 줄에 들어가게 한다 */}
      <section className="mt-8">
        <h3 className="text-body-sm font-normal text-zinc-500">계약서 점검 결과</h3>
        <p className="mt-1 text-body-sm text-zinc-600">
          <ResultCounts counts={item.counts} />
        </p>
      </section>

      <div className="flex-1" />
      <Remove id={item.id} />
    </div>
  );
}

// 지우기. 되돌릴 수 없는 행동이라 맨 아래에 밑줄 회색 글씨로 두고, 누르면 그 자리에서 확인 상자를 연다(회원 탈퇴와 같은 모양).
// 지우면 마이로 돌아간다. replace라 폰 뒤로가기로 지운 계약서 화면에 돌아오지 않는다.
function Remove({ id }: { id: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setDeleting(true);
    setError(null);
    const res = await deleteResult(id);
    if (res.ok) {
      router.replace("/my");
      return;
    }
    setError(res.message);
    setDeleting(false);
    setConfirming(false);
  }

  return (
    <div className="mt-8 border-t border-zinc-100 pt-4 text-center">
      {confirming ? (
        <div className="rounded-xl bg-zinc-50 p-3 text-left">
          <p className="text-body-sm text-zinc-700">
            <span className="block text-balance">이 계약서와 점검 결과를 지울까요?</span>
            <span className="block text-balance">지우면 되돌릴 수 없어요.</span>
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={deleting}
              className="min-h-11 rounded-xl border border-zinc-200 bg-white text-body-sm font-semibold text-zinc-800 active:bg-zinc-50"
            >
              취소
            </button>
            <button
              type="button"
              onClick={remove}
              disabled={deleting}
              className="min-h-11 rounded-xl bg-red-600 text-body-sm font-semibold text-white active:bg-red-700 disabled:bg-red-300"
            >
              {deleting ? "지우고 있어요…" : "지우기"}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex min-h-11 items-center px-2 text-body-sm text-zinc-500 underline underline-offset-2 active:text-zinc-700"
        >
          이 계약서 지우기
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
