import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PRIMARY_FILL } from "@/components/button-styles";
import { ScreenHeader } from "@/components/ui";
import { koreanDate } from "@/lib/format";
import { NEWS, findNews } from "@/lib/news";

// 소식은 코드 파일(lib/news.ts)에 있어서 빌드할 때 모두 만들어 둔다. 목록에 없는 주소는 404.
export function generateStaticParams() {
  return NEWS.map((item) => ({ slug: item.slug }));
}

// 주소의 slug를 Suspense 밖에서 읽는다(cacheComponents의 "instant" 검사를 끈다). 소식은 모두 미리 만들어 둬서 기다릴 일이 없고,
// Suspense 안에서 읽으면 없는 소식도 응답 코드가 404가 아니라 200으로 나간다.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/news/[slug]">): Promise<Metadata> {
  const item = findNews((await params).slug);
  if (!item) return { title: "알바 소식 | 페이체크" };
  return { title: `${item.title} | 페이체크`, description: item.summary };
}

// /news/:slug — 소식 상세 (피그마 "16 소식 상세", 12/11에 고친 시안: ‹ 옆에 카테고리, 날짜 알약 없음).
// 날짜(when)는 상세에 따로 보이지 않는다. 언제 일인지는 본문에 적는다(lib/news.ts 맨 위 규칙).
// 머리줄의 카테고리는 화면 제목이 아니라서 p로 두고, 화면 제목(h1)은 소식 제목이다.
// 카테고리가 없는 안내 글(입사 서류 등)은 머리줄에 "알바 소식"을 적는다.
// ‹ 는 늘 목록으로 간다(공개 화면이라 밖에서 바로 들어와도 페이체크 안에 남게. app/news/page.tsx 참고).
export default async function NewsDetailPage({ params }: PageProps<"/news/[slug]">) {
  const item = findNews((await params).slug);
  if (!item) notFound();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <ScreenHeader title={item.category ?? "알바 소식"} titleAs="p" backHref="/news" />

      <article>
        <h1 className="text-balance text-title1 text-zinc-900">{item.title}</h1>

        <section className="mt-6 squircle-3xl bg-blue-50 p-4">
          <h2 className="text-headline text-blue-700">한 줄 요약</h2>
          <p className="mt-1 text-body-sm text-zinc-700">{item.summary}</p>
        </section>

        <div className="mt-6 space-y-3 text-body text-zinc-700">
          {item.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>

        <p className="mt-6 text-caption text-zinc-500">
          출처: {item.source.name} 「{item.source.title}」{item.source.date && `(${item.source.date})`} ·{" "}
          {koreanDate(item.checkedOn)} 확인
        </p>
      </article>

      <div className="mt-auto space-y-3 pt-8">
        <a
          href={item.source.url}
          target="_blank"
          rel="noopener noreferrer"
          data-press
          className={`flex min-h-14 w-full items-center justify-center gap-1 squircle-2xl px-4 py-3 text-center text-headline ${PRIMARY_FILL}`}
        >
          {item.source.name} 안내 보기
          <ExternalLink aria-hidden className="size-5 shrink-0" />
          <span className="sr-only">(새 창)</span>
        </a>
        {item.action && (
          <Link
            href={item.action.href}
            data-press
            className="flex min-h-14 w-full items-center justify-center squircle-2xl border border-zinc-200 bg-white [--press-color:rgb(36_87_197/0.16)] px-4 py-3 text-center text-headline text-zinc-800 transition active:scale-[0.98] active:bg-zinc-50"
          >
            {item.action.label}
          </Link>
        )}
      </div>
    </main>
  );
}
