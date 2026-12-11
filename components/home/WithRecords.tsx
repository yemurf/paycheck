"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { PRIMARY_FILL } from "@/components/button-styles";
import { collectIssues, openIssues, payMonth, storeNames } from "@/components/issues/collect";
import { IssueBanner, IssueItems } from "@/components/issues/IssueList";
import { Mascot } from "@/components/landing/Mascot";
import { NewCheckLink } from "@/components/NewCheckLink";
import type { SavedPayslipSummary } from "@/components/payslip-results-api";
import type { SavedSummary } from "@/components/saved-results-api";
import { HomeDisclaimer } from "./FirstVisit";
import { HomeHeader } from "./HomeHeader";
import { StorePicker } from "./StorePicker";

const PREVIEW = 3; // 홈에는 세 개까지만 보여 주고, 나머지는 전체 보기(/issues)에서

// 홈: 저장한 계약서가 있을 때. 이 화면에 오는 이유는 급여명세서 확인이라 그것이 파란 주 버튼이다.
// 시안: docs/design/home/home-mobile-with-records.png (오른쪽 위는 리디자인 시안 "12 홈"의 가게 고르기).
// items: 최근에 저장한 것부터. 하나 이상 있어야 한다. payslips: 급여명세서 대조 결과(불러오지 못했으면 빈 목록과 payslipsFailed)
// news: "알바 소식" 섹션(HomeNews). 서버에서 그린 것을 받아 "사장님께 말할 것" 아래에 둔다
export function WithRecords({
  name,
  items,
  payslips,
  payslipsFailed,
  news,
}: {
  name: string | null;
  items: SavedSummary[];
  payslips: SavedPayslipSummary[];
  payslipsFailed: boolean;
  news: ReactNode;
}) {
  const names = storeNames(items);
  const [pickedId, setPickedId] = useState(items[0].id);
  // 다른 화면에서 고른 계약서를 지우고 돌아왔으면 가장 최근 것으로
  const picked = items.find((item) => item.id === pickedId) ?? items[0];
  // 이 화면을 처음 그릴 때의 달 (한국 시간). 그리는 중에 시계를 읽지 않게 한 번만 구해 둔다
  const [month] = useState(() => payMonth(new Date()));

  // 해결한 항목은 홈에도 전체 목록에도 보여 주지 않는다. 다 해결했는지만 세어 "모두 해결했어요"로 알린다
  const all = collectIssues(items, payslips);
  const issues = openIssues(all);
  const solved = all.length - issues.length;
  const rest = issues.length - PREVIEW;

  return (
    <>
      <HomeHeader
        right={
          <StorePicker
            options={items.map((item) => ({ id: item.id, name: names.get(item.id) ?? "저장한 계약서" }))}
            value={picked.id}
            onChange={setPickedId}
          />
        }
      />

      <h1 className="mt-6 text-display">
        {name && (
          <>
            {name}님,
            <br />
          </>
        )}
        {month}월 급여명세서
        <br />
        받았나요?
      </h1>
      <p className="mt-3 text-body text-zinc-600">
        <span className="block">저장한 계약서와 비교해서</span>
        <span className="block">덜 받은 돈이 없는지 확인해요.</span>
      </p>

      {/* 손 흔드는 강아지. 글자를 가리지 않게 글 아래 오른쪽에 따로 둔다(DESIGN.md 9장) */}
      <div aria-hidden className="mt-4 mr-4 self-end">
        <Mascot name="wave" eager sizes="150px" className="w-[150px] rotate-[8deg]" />
      </div>

      <Link
        href={`/my/${picked.id}/payslip`}
        data-press
        className={`group mt-8 flex min-h-14 w-full items-center justify-center gap-1 squircle-2xl px-4 py-3 text-center text-headline ${PRIMARY_FILL}`}
      >
        급여명세서 확인하기
        <ArrowRight aria-hidden className="size-5 shrink-0 transition-transform duration-200 ease-out group-hover:translate-x-1" />
      </Link>
      <NewCheckLink className="mt-3 inline-flex min-h-11 items-center justify-center text-body-sm text-zinc-600 underline underline-offset-2 transition-colors hover:text-zinc-900">
        새 계약서 점검하기
      </NewCheckLink>

      <section className="mt-12">
        <h2 className="text-title2">사장님께 말할 것</h2>
        <div className="mt-4 squircle-3xl bg-white p-4 ring-1 ring-zinc-200">
          {issues.length === 0 && solved > 0 ? (
            <>
              <p className="text-headline">모두 해결했어요</p>
              <p className="mt-1 text-body-sm text-zinc-600">다음 급여명세서를 받으면 다시 확인해 보세요.</p>
            </>
          ) : issues.length === 0 ? (
            <>
              <p className="text-headline">지금은 사장님께 말할 것이 없어요</p>
              <p className="mt-1 text-body-sm text-zinc-600">
                {payslips.length > 0
                  ? "저장한 계약서와 급여명세서 계산 결과가 모두 기준에 맞아요."
                  : "저장한 계약서의 점검 항목이 모두 기준에 맞아요."}
              </p>
            </>
          ) : (
            <>
              <IssueBanner issues={issues} />
              <div className="mt-4">
                <IssueItems issues={issues.slice(0, PREVIEW)} />
              </div>
              {rest > 0 && <p className="mt-4 text-body-sm text-zinc-500">이 밖에 {rest}개가 더 있어요.</p>}
            </>
          )}
          {/* 대조 결과만 못 불러왔으면 계약서 항목은 그대로 두고 한 줄로 알린다("말할 것이 없어요"로 잘못 읽히지 않게) */}
          {payslipsFailed && <p className="mt-4 text-body-sm text-zinc-500">급여명세서 계산 결과를 불러오지 못했어요.</p>}
          {issues.length > 0 && (
            <Link
              href="/issues"
              className="mt-4 flex min-h-11 items-center justify-center squircle-xl bg-zinc-100 px-4 text-body-sm font-semibold text-zinc-700 transition active:scale-[0.98] active:bg-zinc-200"
            >
              전체 보기
            </Link>
          )}
        </div>
      </section>

      {news}

      <div className="mt-8">
        <HomeDisclaimer />
      </div>
    </>
  );
}
