"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { NEWS_CATEGORIES, newsMeta, type NewsCategory, type NewsItem } from "@/lib/news";

type Filter = "전체" | NewsCategory;
const FILTERS: Filter[] = ["전체", ...NEWS_CATEGORIES];

// 상세에서 ‹로 돌아왔을 때 고른 칩이 그대로 있게, 이 탭에만 잠깐 둔다.
const FILTER_KEY = "pc_news_filter";

function readFilter(): Filter {
  try {
    const saved = sessionStorage.getItem(FILTER_KEY);
    return FILTERS.find((f) => f === saved) ?? "전체";
  } catch {
    return "전체";
  }
}

export function NewsList({ items }: { items: NewsItem[] }) {
  const [filter, setFilter] = useState<Filter>("전체");

  // 서버 HTML은 항상 "전체"로 만들고, 브라우저에서 저장해 둔 칩으로 바꾼다(첫 화면이 서버와 달라 깨지지 않게).
  useEffect(() => {
    const saved = readFilter();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage는 브라우저에서만 읽을 수 있다
    if (saved !== "전체") setFilter(saved);
  }, []);

  const choose = (next: Filter) => {
    setFilter(next);
    try {
      sessionStorage.setItem(FILTER_KEY, next);
    } catch {
      // 저장이 막힌 브라우저에서는 돌아올 때 "전체"로 보인다
    }
  };

  const shown = filter === "전체" ? items : items.filter((item) => item.category === filter);

  return (
    <>
      {/* 360px 폰에서는 칩 넷이 한 줄에 안 들어가서, 화면 대신 칩 줄만 옆으로 민다 */}
      <div role="group" aria-label="소식 종류" className="-mx-5 mt-6 flex gap-2 overflow-x-auto px-5 pb-1">
        {FILTERS.map((f) => {
          const on = f === filter;
          return (
            <button
              key={f}
              type="button"
              aria-pressed={on}
              onClick={() => choose(f)}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-full px-4 text-body-sm font-semibold transition active:scale-[0.98] ${
                on ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-700 active:bg-zinc-200"
              }`}
            >
              {f}
            </button>
          );
        })}
      </div>

      <ul className="mt-4 space-y-4">
        {shown.map((item) => (
          <li key={item.slug}>
            <Link
              href={`/news/${item.slug}`}
              className="block squircle-3xl bg-zinc-100 p-4 transition active:scale-[0.98] active:bg-zinc-200"
            >
              <h2 className="text-title3 text-zinc-900">
                {item.isNew ? <TitleWithNewBadge title={item.title} /> : item.title}
              </h2>
              <p className="mt-2 text-body-sm text-zinc-700">{item.summary}</p>
              <p className="mt-3 text-caption text-zinc-600">{newsMeta(item)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

// 제목 끝 "N" 배지. 마지막 낱말과 배지를 한 덩어리로 묶어, 제목이 두 줄로 넘어가도 배지만 다음 줄로 떨어지지 않는다.
// 빨강은 #DC2626: 더 밝은 빨강은 16px 원 안 흰 10px 글자가 4.5:1이 안 된다(이 색은 4.8:1).
function TitleWithNewBadge({ title }: { title: string }) {
  const cut = title.lastIndexOf(" ") + 1;
  return (
    <>
      {title.slice(0, cut)}
      <span className="whitespace-nowrap">
        {title.slice(cut)}
        <span className="ml-1 inline-flex size-4 items-center justify-center rounded-full bg-[#DC2626] align-middle text-[10px] leading-none font-bold text-white">
          <span aria-hidden="true">N</span>
          <span className="sr-only">새 소식</span>
        </span>
      </span>
    </>
  );
}
