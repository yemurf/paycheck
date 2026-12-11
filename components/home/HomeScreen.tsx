"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LoginNotice, useAuth } from "@/components/AuthArea";
import { fetchIssueSources, type IssueSources } from "@/components/issues/load";
import { FirstVisit } from "./FirstVisit";
import { HomeHeader } from "./HomeHeader";
import { WithRecords } from "./WithRecords";

type ListState = { status: "loading" } | IssueSources;

// 저장한 계약서와 급여명세서 대조 결과를 함께 불러온다(components/issues/load.ts).
// 계약서 목록이 503이면 저장 기능이 아직 준비되지 않은 것이라, 다시 시도해도 달라지지 않으니 오류로 알리지 않는다
const fetchList = (): Promise<ListState> => fetchIssueSources();

// 홈(/home). 세 가지 상태가 있다 (시안: docs/design/home/).
// - 로그인 전: 계약서 점검을 권하고, 저장은 로그인하면 된다고 알린다 (FirstVisit guest)
// - 로그인했지만 저장한 계약서가 없음: 이름을 붙여 인사하고 첫 점검을 권한다 (FirstVisit)
// - 저장한 계약서가 있음: 급여명세서 확인과 사장님께 말할 것(계약서와 급여명세서 대조 결과의 항목) (WithRecords)
// 로그인 전에도 막지 않는다(점검은 로그인 없이 된다). 로그인을 마치면 여기로 돌아오고, 실패·취소 안내도 여기서 띄운다(LoginNotice).
// news: "알바 소식" 섹션. 서버에서 그린 것을 app/home/page.tsx가 넘긴다. 로그인한 사람에게만 보인다(12/11 사용자 결정):
// 로그인 전 화면과 불러오는 중에는 넘기지 않는다. 소식은 공개된 글이라 HTML에 들어 있어도 괜찮지만,
// 로그인한 사람만 봐야 하는 내용을 이 방식으로 넣으면 안 된다(그릴지만 여기서 고르고, 내용은 누구에게나 간다).
export function HomeScreen({ news }: { news: ReactNode }) {
  const auth = useAuth();
  const [list, setList] = useState<ListState>({ status: "loading" });

  const user = auth.status === "ready" ? auth.user : null;
  const userId = user?.id;
  // 다른 화면에 다녀와도 이 화면의 상태는 그대로 남는다(cacheComponents). 그사이 계약서를 저장하거나 지웠을 수 있으니
  // 다시 보일 때마다 목록을 새로 불러온다(effect는 화면이 다시 보일 때 다시 돈다). 보던 내용은 새 목록이 올 때까지 그대로 둔다.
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

  function retry() {
    setList({ status: "loading" });
    fetchList().then(setList);
  }

  // 로그인 여부와 목록을 다 알기 전에는 로고만 둔다. 다른 상태의 화면이 잠깐 비쳤다 바뀌지 않게 한다
  const loading = auth.status === "loading" || (user != null && list.status === "loading");

  return (
    <div className="flex flex-1 flex-col">
      <LoginNotice />
      {loading ? (
        <>
          <HomeHeader />
          <p role="status" className="sr-only">
            불러오고 있어요
          </p>
        </>
      ) : !user ? (
        <FirstVisit guest />
      ) : list.status === "ok" && list.contracts.length > 0 ? (
        <WithRecords
          name={user.name}
          items={list.contracts}
          payslips={list.payslips}
          payslipsFailed={list.payslipsFailed}
          news={news}
        />
      ) : (
        <FirstVisit
          guest={false}
          name={user.name}
          news={news}
          note={
            list.status === "error" &&
            !list.preparing && (
              <div role="alert" className="mt-6 squircle-2xl bg-zinc-100 px-4 py-3 text-body-sm text-zinc-700">
                <p>저장한 계약서를 불러오지 못했어요.</p>
                <button
                  type="button"
                  onClick={retry}
                  className="mt-1 inline-flex min-h-11 items-center font-semibold text-blue-700 underline underline-offset-2"
                >
                  다시 불러오기
                </button>
              </div>
            )
          }
        />
      )}
    </div>
  );
}
