"use client";

import { useEffect, useState } from "react";
import { LoginNotice, useAuth } from "@/components/AuthArea";
import { PRIMARY_FILL } from "@/components/button-styles";
import { NewCheckLink } from "@/components/NewCheckLink";
import { ScreenHeader } from "@/components/ui";
import { collectIssues, openIssues, storeNames, type Issue } from "./collect";
import { CopyAll } from "./CopyAll";
import { IssueBanner, IssueItems } from "./IssueList";
import { IssuesDisclaimer, IssuesLogin, IssuesNote } from "./IssueNotes";
import { fetchIssueSources, type IssueSources } from "./load";

type ListState = { status: "loading" } | IssueSources;

type Filter = "all" | Issue["kind"];

// 거르기 칩 (시안 "13"). 서류 종류로 거른다.
const FILTERS: { id: Filter; label: string; empty?: string }[] = [
  { id: "all", label: "전체" },
  { id: "contract", label: "근로계약서", empty: "근로계약서에서 찾은 항목이 없어요" },
  { id: "payslip", label: "급여명세서", empty: "급여명세서에서 찾은 항목이 없어요" },
];

// 사장님께 말할 것 전체(/issues): 저장한 계약서와 급여명세서 대조 결과의 "기준과 달라요"·"확인이 필요해요" 항목을 모두 보여 준다.
// 홈의 "전체 보기"로 온다. 시안: docs/design/issues.png, 거르기 칩은 리디자인 시안 "13".
// "해결됐어요"를 누른 항목은 보여 주지 않는다(12/11: 해결한 것을 이 화면에서 다시 볼 필요가 없다. 되돌리기는 누른 직후 상세에서).
// 항목을 누르면 상세(/issues/[id], IssueDetail)로 간다. 목록 아래 "전체 문장 복사하기"는 보이는 항목의 문장을 한 번에 복사한다(CopyAll).
export function IssuesScreen() {
  const auth = useAuth();
  const [list, setList] = useState<ListState>({ status: "loading" });

  const userId = auth.status === "ready" ? auth.user?.id : undefined;
  // 다시 보일 때마다 목록을 새로 불러온다 (홈과 같은 이유: 그사이 저장하거나 지우거나 해결했을 수 있다)
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    fetchIssueSources().then((next) => {
      if (alive) setList(next);
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  return (
    <div className="flex flex-1 flex-col">
      <LoginNotice />
      <ScreenHeader title="사장님께 말할 것" backHref="/home" />
      <div className="flex-1">
        <Body auth={auth} list={list} />
      </div>
      <IssuesDisclaimer />
    </div>
  );
}

function Body({ auth, list }: { auth: ReturnType<typeof useAuth>; list: ListState }) {
  const [filter, setFilter] = useState<Filter>("all");

  if (auth.status === "loading") return <IssuesNote text="불러오고 있어요…" status />;
  if (!auth.user) {
    return <IssuesLogin next="/issues" text="로그인하면 저장한 계약서와 급여명세서에서 사장님께 말할 것을 모아 볼 수 있어요." />;
  }
  if (list.status === "loading") return <IssuesNote text="불러오고 있어요…" status />;
  if (list.status === "error") return <IssuesNote text={list.message} />;

  if (list.contracts.length === 0) {
    return (
      <div className="flex flex-col items-center py-12 text-center">
        <p className="text-body text-zinc-600">저장한 계약서가 없어요</p>
        <p className="mt-2 text-body-sm text-zinc-500">
          <span className="block">계약서를 점검하고 저장해 두면,</span>
          <span className="block">사장님께 말할 것을 여기에 모아 드려요.</span>
        </p>
        <NewCheckLink
          data-press
          className={`mt-6 inline-flex min-h-14 items-center justify-center squircle-2xl px-6 text-headline ${PRIMARY_FILL}`}
        >
          계약서 점검하기
        </NewCheckLink>
      </div>
    );
  }

  const failed = list.payslipsFailed && (
    <p className="mt-4 text-body-sm text-zinc-500">급여명세서 대조 결과를 불러오지 못했어요.</p>
  );

  const all = collectIssues(list.contracts, list.payslips);
  if (all.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-body text-zinc-700">지금은 사장님께 말할 것이 없어요</p>
        <p className="mt-2 text-body-sm text-zinc-500">
          {list.payslips.length > 0
            ? "저장한 계약서와 급여명세서 대조 결과가 모두 기준에 맞아요."
            : "저장한 계약서의 점검 항목이 모두 기준에 맞아요."}
        </p>
        {failed}
      </div>
    );
  }

  const shown = filter === "all" ? all : all.filter((i) => i.kind === filter);
  const open = openIssues(shown);

  return (
    <>
      <FilterChips value={filter} onChange={setFilter} />
      {failed}
      {open.length > 0 ? (
        <div className="mt-4">
          <IssueBanner issues={open} />
          <div className="mt-4 squircle-3xl bg-white p-4 ring-1 ring-zinc-200">
            <IssueItems issues={open} />
          </div>
          {/* 보이는 항목의 사장님께 보낼 문장을 가게마다 한 글로 복사한다 (요약-목록 간격 24px) */}
          <div className="mt-6">
            <CopyAll issues={open} names={storeNames(list.contracts)} />
          </div>
        </div>
      ) : shown.length === 0 ? (
        <p className="py-12 text-center text-body text-zinc-600">{FILTERS.find((f) => f.id === filter)?.empty}</p>
      ) : (
        <p className="py-12 text-center text-body text-zinc-700">모두 해결했어요</p>
      )}
    </>
  );
}

// 거르기 칩. 고른 칩은 진한 회색으로 채운다(파랑은 다음 행동에만 쓴다, DESIGN.md 4장).
// 보이는 알약은 36px, 누르는 영역은 위아래 4px씩 더해 44px.
function FilterChips({ value, onChange }: { value: Filter; onChange: (next: Filter) => void }) {
  return (
    <div role="group" aria-label="서류 종류로 거르기" className="-my-1 flex gap-2">
      {FILTERS.map((f) => {
        const on = f.id === value;
        return (
          <button key={f.id} type="button" aria-pressed={on} onClick={() => onChange(f.id)} className="group py-1">
            <span
              className={`flex min-h-9 items-center rounded-full px-3.5 text-body-sm font-semibold transition group-active:scale-95 ${
                on ? "bg-zinc-800 text-white" : "bg-zinc-100 text-zinc-700"
              }`}
            >
              {f.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
