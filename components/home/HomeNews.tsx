import Link from "next/link";
import { NewsCard } from "@/components/news/NewsCard";
import { latestNews } from "@/lib/news";

const HOME_NEWS_COUNT = 3; // 홈에는 최근에 올린 세 개만. 나머지는 전체 보기(/news)에서

// 홈의 "알바 소식" 섹션 (시안: docs/design/home/home-mobile-with-records.png 맨 아래).
// 서버 컴포넌트다("use client"를 붙이지 않는다). app/home/page.tsx가 그려서 HomeScreen의 news prop으로 넘긴다.
// 홈 화면 파일들은 클라이언트 컴포넌트라, 거기서 lib/news.ts를 직접 가져오면 소식 일곱 개의 본문까지 브라우저로 간다.
// 그릴지는 HomeScreen이 정한다(로그인한 사람에게만).
export function HomeNews() {
  const items = latestNews(HOME_NEWS_COUNT);
  if (items.length === 0) return null; // 제목만 남지 않게 섹션째 뺀다

  return (
    <section className="mt-12">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-title2">알바 소식</h2>
        {/* 같은 화면에 "사장님께 말할 것"의 전체 보기도 있어서, 화면 읽기 프로그램에서는 어느 쪽인지 붙여 읽는다 */}
        <Link
          href="/news"
          aria-label="알바 소식 전체 보기"
          className="-mr-2 inline-flex min-h-11 shrink-0 items-center rounded-xl px-2 text-body-sm text-zinc-600 transition-colors hover:text-zinc-900 active:bg-zinc-100"
        >
          전체 보기
        </Link>
      </div>
      <ul className="mt-4 space-y-4">
        {items.map((item) => (
          <li key={item.slug}>
            <NewsCard item={item} heading="h3" meta={false} newBadge={!!item.isNew} />
          </li>
        ))}
      </ul>
    </section>
  );
}
