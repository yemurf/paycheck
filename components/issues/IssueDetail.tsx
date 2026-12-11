"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LoginNotice, useAuth } from "@/components/AuthArea";
import { BackHeader } from "@/components/BackHeader";
import { CallConsult } from "@/components/CallConsult";
import { STATUS_STYLE } from "@/components/ResultScreen";
import { getSavedDetail, type SavedDetail } from "@/components/saved-results-api";
import { CopyMessage } from "@/components/ui";
import { refreshRequests } from "@/rules";
import { formatWon } from "@/rules/helpers";
import { contractSource, findIssue, issueHref, parseIssueKey, splitBasis } from "./collect";
import { IssuesDisclaimer, IssuesLogin, IssuesNote } from "./IssueNotes";

type DetailState =
  | { status: "loading" }
  | { status: "ok"; item: SavedDetail }
  | { status: "missing" }
  | { status: "error"; message: string };

async function fetchDetail(contractId: string): Promise<DetailState> {
  const res = await getSavedDetail(contractId);
  if (res.ok) return { status: "ok", item: res.data.item };
  // 404: 계약서를 지웠거나 내 것이 아니다. 그 밖(인터넷, DB)은 서버가 준 안내를 그대로 보여 준다
  return res.status === 404 ? { status: "missing" } : { status: "error", message: res.message };
}

// 사장님께 말할 것 상세(/issues/[id]): 항목 하나의 무엇이 다른가요, 기준, 사장님께 보낼 문장.
// 홈의 미리보기와 전체 목록(/issues)의 항목을 누르면 온다. 시안: 피그마 "14 항목 상세".
// id는 "{계약서 id}-{규칙 id}" (collect.ts의 parseIssueKey). 저장한 계약서 하나를 불러와 그 판정 결과에서 항목을 꺼낸다.
// 글은 모두 판정 결과(RuleResult)의 것 그대로다. 결과 화면과 같은 말이어야 한다(docs/plan-home.md 0절 3번).
// "해결됐어요"는 해결한 항목을 저장하기 시작하면(docs/plan-home.md 6단계) 붙인다.
export function IssueDetail({ id }: { id: string }) {
  const auth = useAuth();
  const key = parseIssueKey(id);
  const contractId = key?.contractId;
  const [state, setState] = useState<DetailState>({ status: "loading" });

  const userId = auth.status === "ready" ? auth.user?.id : undefined;
  useEffect(() => {
    if (!userId || !contractId) return;
    let alive = true;
    fetchDetail(contractId).then((next) => {
      if (alive) setState(next);
    });
    return () => {
      alive = false;
    };
  }, [userId, contractId]);

  const item = state.status === "ok" ? state.item : null;
  // 문장이 생기기 전에 저장한 계약서에도 지금 규칙의 사장님께 보낼 문장을 채운다. 판정은 저장한 그대로다 (rules/index.ts)
  const results = item
    ? refreshRequests(
        item.result,
        {
          contract: { ...item.contract, evidence: [], low_confidence_fields: [] },
          weeklyHours: item.weeklyHours,
          minor: item.minor,
        },
        new Date(item.createdAt),
      ).results
    : null;
  const issue = results && key ? findIssue(results, key.ruleId) : null;

  return (
    <div className="flex flex-1 flex-col">
      <LoginNotice />
      {/* 홈과 전체 목록 두 곳에서 들어오므로 ‹ 는 들어온 화면으로. 주소를 직접 열었으면 전체 목록으로 */}
      <BackHeader title={issue?.title ?? "사장님께 말할 것"} fallback="/issues">
        {item && issue && (
          <p className="flex flex-wrap gap-1">
            <span className={`rounded-full px-2 py-0.5 text-caption font-semibold ${STATUS_STYLE[issue.status].badge}`}>
              {STATUS_STYLE[issue.status].label}
            </span>
            {/* 가게 이름이 길어도 칩은 한 줄로 두고 말줄임한다 (목록의 출처 칩과 같다) */}
            <span className="max-w-full truncate rounded-full bg-zinc-100 px-2 py-0.5 text-caption text-zinc-700">
              {contractSource(item)}
            </span>
          </p>
        )}
      </BackHeader>
      <div className="flex-1">
        {auth.status === "loading" ? (
          <IssuesNote text="불러오고 있어요…" status />
        ) : !auth.user ? (
          <IssuesLogin
            next={key ? issueHref(id) : "/issues"}
            text="로그인하면 저장한 계약서에서 사장님께 말할 것을 볼 수 있어요."
          />
        ) : !key || state.status === "missing" || (item && !issue) ? (
          <Missing />
        ) : state.status === "loading" ? (
          <IssuesNote text="불러오고 있어요…" status />
        ) : state.status === "error" ? (
          <IssuesNote text={state.message} />
        ) : (
          issue && <Detail issue={issue} />
        )}
      </div>
      <IssuesDisclaimer />
    </div>
  );
}

type Found = NonNullable<ReturnType<typeof findIssue>>;

function Detail({ issue }: { issue: Found }) {
  const { law, text } = splitBasis(issue.basis);
  return (
    <>
      <section>
        {/* "확인이 필요해요"는 기준과 다르다고 판정한 것이 아니라서 "다른가요"라고 묻지 않는다 */}
        <h2 className="text-title3">{issue.status === "problem" ? "무엇이 다른가요" : "무엇을 확인해야 하나요"}</h2>
        <p className="mt-2 text-body font-semibold text-zinc-900">{issue.summary}</p>
        {issue.amount && (
          <p className="mt-2 text-body">
            <span className="text-zinc-500">{issue.amount.label}</span>{" "}
            <strong className="text-zinc-900">{formatWon(issue.amount.value)}</strong>
          </p>
        )}
        {/* AI 쉬운 설명은 저장하지 않아서, 판정 결과의 기본 설명을 보여 준다 */}
        <p className="mt-2 text-body text-zinc-700">{issue.detail}</p>
      </section>

      <section className="mt-8">
        <h2 className="text-title3">기준</h2>
        {/* 시안처럼 설명을 먼저, 조문은 작게. 랜딩 예시 카드처럼 "근거:" 라벨은 붙이지 않는다 */}
        <div className="mt-2 rounded-xl bg-zinc-100 p-4">
          <p className="text-body text-zinc-800">{text}</p>
          <p className="mt-2 text-caption text-zinc-600">
            {law && <>{law} </>}
            <a href={`/legal#${issue.id}`} target="_blank" className="whitespace-nowrap text-blue-700 underline underline-offset-2">
              조문 원문 보기
            </a>
          </p>
        </div>
      </section>

      {issue.request && (
        <section className="mt-8">
          <h2 className="text-title3">사장님께 보낼 문장</h2>
          {/* 이 화면의 주된 행동이라 큰 파란 복사 버튼(56px)이다. 화면에 파란 주 버튼은 이것 하나 */}
          <div className="mt-2">
            <CopyMessage message={issue.request} />
          </div>
        </section>
      )}

      {/* 결과 화면과 같은 규칙: 확인이 필요한 항목에는 물어볼 곳을 알린다 (DESIGN.md 5장 1350 상담 카드) */}
      {issue.status === "check" && <CallConsult title="확인이 필요한 항목은 물어볼 수 있어요" className="mt-8" />}
    </>
  );
}

// 계약서를 지웠거나, 계약 내용을 고쳐 다시 판정했더니 문제가 없어졌거나, 주소가 잘못됐을 때
function Missing() {
  return (
    <div className="flex flex-col items-center py-12 text-center">
      <p role="alert" className="text-body text-zinc-700">
        이 항목을 찾지 못했어요
      </p>
      <p className="mt-2 text-body-sm text-zinc-500">
        <span className="block">계약서를 지웠거나 계약 내용을 고쳐서</span>
        <span className="block">지금은 말할 것이 아닐 수 있어요.</span>
      </p>
      <Link
        href="/issues"
        className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-zinc-100 px-6 text-body-sm font-semibold text-zinc-700 transition active:scale-[0.98] active:bg-zinc-200"
      >
        전체 보기
      </Link>
    </div>
  );
}
