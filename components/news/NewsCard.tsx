import Link from "next/link";
import { newsMeta, type NewsItem } from "@/lib/news";

// 알바 소식 카드 하나. 누르면 상세(/news/:slug)로 간다. 알바 소식 목록(/news)과 홈의 "알바 소식" 섹션이 같이 쓴다.
// "use client"를 붙이지 않는다: 홈에서는 서버 컴포넌트(HomeNews)가 그려서 넘기므로, 클라이언트 파일이 되면 소식 본문까지 홈 번들에 들어간다.
// heading: 제목 태그. 목록은 화면 제목(h1) 바로 아래라 h2, 홈은 섹션 제목(h2) 아래라 h3
// meta: 맨 아래 "카테고리 · 언제" 줄. 목록에는 두고, 홈에는 두지 않는다(시안 "12 홈")
// newBadge: 제목 끝 빨간 "N" 배지. 목록과 홈 섹션이 소식의 isNew를 넘긴다(상세에는 두지 않는다)
export function NewsCard({
  item,
  heading,
  meta,
  newBadge = false,
}: {
  item: Pick<NewsItem, "slug" | "title" | "summary" | "category" | "when">;
  heading: "h2" | "h3";
  meta: boolean;
  newBadge?: boolean;
}) {
  const Heading = heading;
  return (
    <Link
      href={`/news/${item.slug}`}
      className="block squircle-3xl bg-zinc-100 p-4 transition active:scale-[0.98] active:bg-zinc-200"
    >
      <Heading className="text-title3 text-zinc-900">
        {newBadge ? <TitleWithNewBadge title={item.title} /> : item.title}
      </Heading>
      <p className="mt-2 text-body-sm text-zinc-700">{item.summary}</p>
      {meta && <p className="mt-3 text-caption text-zinc-600">{newsMeta(item)}</p>}
    </Link>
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
