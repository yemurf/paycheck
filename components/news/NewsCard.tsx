import Link from "next/link";
import { newsMeta, type NewsItem } from "@/lib/news";

// 알바 소식 카드 하나. 누르면 상세(/news/:slug)로 간다. 알바 소식 목록(/news)과 홈의 "알바 소식" 섹션이 같이 쓴다.
// "use client"를 붙이지 않는다: 홈에서는 서버 컴포넌트(HomeNews)가 그려서 넘기므로, 클라이언트 파일이 되면 소식 본문까지 홈 번들에 들어간다.
// heading: 제목 태그. 목록은 화면 제목(h1) 바로 아래라 h2, 홈은 섹션 제목(h2) 아래라 h3
// meta: 맨 아래 "카테고리 · 언제" 줄. 목록에는 두고, 홈에는 두지 않는다(시안 "12 홈")
export function NewsCard({
  item,
  heading,
  meta,
}: {
  item: Pick<NewsItem, "slug" | "title" | "summary" | "category" | "when">;
  heading: "h2" | "h3";
  meta: boolean;
}) {
  const Heading = heading;
  return (
    <Link
      href={`/news/${item.slug}`}
      className="block squircle-3xl bg-zinc-100 p-4 transition active:scale-[0.98] active:bg-zinc-200"
    >
      <Heading className="text-title3 text-zinc-900">{item.title}</Heading>
      <p className="mt-2 text-body-sm text-zinc-700">{item.summary}</p>
      {meta && <p className="mt-3 text-caption text-zinc-600">{newsMeta(item)}</p>}
    </Link>
  );
}
