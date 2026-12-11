"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { collectIssues, payMonth, storeNames } from "@/components/issues/collect";
import { IssueBanner, IssueItems } from "@/components/issues/IssueList";
import { Mascot } from "@/components/landing/Mascot";
import { NewCheckLink } from "@/components/NewCheckLink";
import type { SavedSummary } from "@/components/saved-results-api";
import { HomeDisclaimer } from "./FirstVisit";
import { HomeHeader } from "./HomeHeader";
import { StorePicker } from "./StorePicker";

const PREVIEW = 3; // 홈에는 세 개까지만 보여 주고, 나머지는 전체 보기(/issues)에서

// 홈: 저장한 계약서가 있을 때. 이 화면에 오는 이유는 급여명세서 확인이라 그것이 파란 주 버튼이다.
// 시안: docs/design/home/home-mobile-with-records.png (오른쪽 위는 리디자인 시안 "12 홈"의 가게 고르기).
// items: 최근에 저장한 것부터. 하나 이상 있어야 한다.
export function WithRecords({ name, items }: { name: string | null; items: SavedSummary[] }) {
  const names = storeNames(items);
  const [pickedId, setPickedId] = useState(items[0].id);
  // 다른 화면에서 고른 계약서를 지우고 돌아왔으면 가장 최근 것으로
  const picked = items.find((item) => item.id === pickedId) ?? items[0];
  // 이 화면을 처음 그릴 때의 달 (한국 시간). 그리는 중에 시계를 읽지 않게 한 번만 구해 둔다
  const [month] = useState(() => payMonth(new Date()));

  const issues = collectIssues(items);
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
        className="group mt-8 flex min-h-14 w-full items-center justify-center gap-1 squircle-2xl bg-blue-600 px-4 py-3 text-center text-headline text-white shadow-sm shadow-blue-600/20 transition duration-200 ease-out hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-lg hover:shadow-blue-600/30 active:scale-[0.98] active:bg-blue-700"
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
          {issues.length === 0 ? (
            <>
              <p className="text-headline">지금은 사장님께 말할 것이 없어요</p>
              <p className="mt-1 text-body-sm text-zinc-600">저장한 계약서의 점검 항목이 모두 기준에 맞아요.</p>
            </>
          ) : (
            <>
              <IssueBanner issues={issues} />
              <div className="mt-4">
                <IssueItems issues={issues.slice(0, PREVIEW)} />
              </div>
              {rest > 0 && <p className="mt-4 text-body-sm text-zinc-500">이 밖에 {rest}개가 더 있어요.</p>}
              <Link
                href="/issues"
                className="mt-4 flex min-h-11 items-center justify-center squircle-xl bg-zinc-100 px-4 text-body-sm font-semibold text-zinc-700 transition active:scale-[0.98] active:bg-zinc-200"
              >
                전체 보기
              </Link>
            </>
          )}
        </div>
      </section>

      <div className="mt-8">
        <HomeDisclaimer />
      </div>
    </>
  );
}
