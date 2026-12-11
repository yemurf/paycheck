import type { Metadata } from "next";
import { NewsList } from "@/components/news/NewsList";
import { ScreenHeader } from "@/components/ui";
import { NEWS } from "@/lib/news";

export const metadata: Metadata = {
  title: "알바 소식 | 페이체크",
  description: "알바생에게 바뀌는 법, 챙길 날짜, 받을 수 있는 돈을 공식 출처와 함께 모았어요.",
};

// /news — 알바 소식 전체 (피그마 "15 알바 소식 전체", 12/11에 고친 시안: ‹ 와 제목이 한 줄, 부제 없음).
// 하단 탭 없이 ‹로 홈에 돌아간다. 검색·공유 링크로 밖에서 바로 들어오는 공개 화면이라
// "들어온 화면으로 돌아가기"(BackHeader) 대신 가는 곳이 정해진 링크를 쓴다(밖에서 온 사람이 페이체크 밖으로 나가지 않게).
export default function NewsPage() {
  return (
    <main className="mx-auto w-full max-w-md px-5 pt-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <ScreenHeader title="알바 소식" backHref="/home" />

      <NewsList items={NEWS} />

      <p className="mt-8 text-center text-body-sm text-zinc-600">
        <span className="block text-balance">신청 기간과 조건은 바뀔 수 있어요.</span>
        <span className="block text-balance">신청하기 전에 공식 안내를 꼭 확인하세요.</span>
      </p>
    </main>
  );
}
