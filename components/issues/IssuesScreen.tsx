"use client";

import { useEffect, useState } from "react";
import { LoginButtons, LoginNotice, useAuth } from "@/components/AuthArea";
import { NewCheckLink } from "@/components/NewCheckLink";
import { listResults, type SavedSummary } from "@/components/saved-results-api";
import { ScreenHeader } from "@/components/ui";
import { collectIssues } from "./collect";
import { IssueBanner, IssueItems } from "./IssueList";

type ListState = { status: "loading" } | { status: "ok"; items: SavedSummary[] } | { status: "error"; message: string };

async function fetchList(): Promise<ListState> {
  const res = await listResults();
  return res.ok ? { status: "ok", items: res.data.items } : { status: "error", message: res.message };
}

// 사장님께 말할 것 전체(/issues): 저장한 계약서들의 "기준과 달라요"·"확인이 필요해요" 항목을 모두 보여 준다.
// 홈의 "전체 보기"로 온다. 시안: docs/design/issues.png.
// 시안의 거르기 칩(전체 / 근로계약서 / 급여명세서)은 급여명세서 결과를 저장하기 시작할 때 넣는다(docs/plan-home.md 6단계).
// 지금은 근로계약서 항목뿐이라 칩을 눌러도 달라지는 것이 없다. 항목 상세와 요청 문장은 5단계.
export function IssuesScreen() {
  const auth = useAuth();
  const [list, setList] = useState<ListState>({ status: "loading" });

  const userId = auth.status === "ready" ? auth.user?.id : undefined;
  // 다시 보일 때마다 목록을 새로 불러온다 (홈과 같은 이유: 그사이 계약서를 저장하거나 지웠을 수 있다)
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    fetchList().then((next) => {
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
      <p className="mt-8 pb-4 text-center text-caption text-zinc-500">
        <span className="block">페이체크의 결과는 참고용이에요.</span>
        <span className="block">정확한 확인은 고용노동부 고객상담센터에 물어보세요.</span>
      </p>
    </div>
  );
}

function Body({ auth, list }: { auth: ReturnType<typeof useAuth>; list: ListState }) {
  if (auth.status === "loading") return <Note text="불러오고 있어요…" status />;
  if (!auth.user) {
    return (
      <section className="squircle-3xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
        <p className="text-body text-zinc-700">
          <span className="block text-balance">로그인하면 저장한 계약서에서 사장님께 말할 것을 모아 볼 수 있어요.</span>
        </p>
        <div className="mt-4">
          <LoginButtons next="/issues" />
        </div>
      </section>
    );
  }
  if (list.status === "loading") return <Note text="불러오고 있어요…" status />;
  if (list.status === "error") return <Note text={list.message} />;

  if (list.items.length === 0) {
    return (
      <div className="flex flex-col items-center py-12 text-center">
        <p className="text-body text-zinc-600">저장한 계약서가 없어요</p>
        <p className="mt-2 text-body-sm text-zinc-500">
          <span className="block">계약서를 점검하고 저장해 두면,</span>
          <span className="block">사장님께 말할 것을 여기에 모아 드려요.</span>
        </p>
        <NewCheckLink
          data-press
          className="mt-6 inline-flex min-h-14 items-center justify-center squircle-2xl bg-blue-600 px-6 text-headline text-white shadow-sm shadow-blue-600/20 transition active:scale-[0.98] active:bg-blue-700"
        >
          계약서 점검하기
        </NewCheckLink>
      </div>
    );
  }

  const issues = collectIssues(list.items);
  if (issues.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-body text-zinc-700">지금은 사장님께 말할 것이 없어요</p>
        <p className="mt-2 text-body-sm text-zinc-500">저장한 계약서의 점검 항목이 모두 기준에 맞아요.</p>
      </div>
    );
  }
  return (
    <>
      <IssueBanner issues={issues} />
      <div className="mt-4 squircle-3xl bg-white p-4 ring-1 ring-zinc-200">
        <IssueItems issues={issues} />
      </div>
    </>
  );
}

function Note({ text, status = false }: { text: string; status?: boolean }) {
  return (
    <p role={status ? "status" : "alert"} className="py-12 text-center text-body-sm text-zinc-500">
      {text}
    </p>
  );
}
