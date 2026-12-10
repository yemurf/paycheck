import type { Metadata } from "next";
import { BackLink } from "@/components/news/BackLink";
import { NewsList } from "@/components/news/NewsList";
import { NEWS } from "@/lib/news";

export const metadata: Metadata = {
  title: "알바 소식 | 페이체크",
  description: "알바생에게 바뀌는 법, 챙길 날짜, 받을 수 있는 돈을 공식 출처와 함께 모았어요.",
};

// /news — 알바 소식 전체 (피그마 "15 알바 소식 전체"). 하단 탭 없이 ‹로 홈에 돌아간다.
export default function NewsPage() {
  return (
    <main className="mx-auto w-full max-w-md px-5 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <BackLink href="/home" />
      <h1 className="mt-2 text-title1 text-zinc-900">알바 소식</h1>
      <p className="mt-2 text-body-sm text-zinc-600">바뀌는 법, 챙길 날짜, 받을 수 있는 돈을 모았어요.</p>

      <NewsList items={NEWS} />

      <p className="mt-8 text-center text-body-sm text-zinc-600">
        <span className="block text-balance">신청 기간과 조건은 바뀔 수 있어요.</span>
        <span className="block text-balance">신청하기 전에 공식 안내를 꼭 확인하세요.</span>
      </p>
    </main>
  );
}
