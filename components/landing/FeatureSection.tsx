import type { ReactNode } from "react";

// 기능 구역의 틀: 글(제목·설명)과 그림을 두 칸으로 놓는다. 그림 쪽 내용은 구역마다 따로 만든다(*Art.tsx).
// 글을 항상 먼저 적어서, 한 칸으로 쌓이는 모바일(md 미만)에서는 늘 "제목·설명 → 그림" 순서다.
// reverse: md부터 그림을 왼쪽에 놓는다(2·4번째 구역). 모바일 순서에는 영향이 없다.
export function FeatureSection({
  title,
  children,
  art,
  reverse = false,
}: {
  title: ReactNode;
  children: ReactNode;
  art: ReactNode;
  reverse?: boolean;
}) {
  return (
    <section className="mx-auto grid w-full max-w-5xl gap-8 px-5 md:grid-cols-2 md:items-center md:gap-12">
      <div className={reverse ? "md:order-2" : undefined}>
        <h2 className="text-title1 lg:text-title1-lg">{title}</h2>
        {children}
      </div>
      <div>{art}</div>
    </section>
  );
}

// 설명 문단. lines는 시안의 줄 나눔이다.
// md 이상에서는 줄마다 끊되(block), 768~1023px처럼 글 칸이 좁아 한 줄이 넘치면 그 줄 안에서 길이를 고르게 나눈다(text-balance).
// 그냥 <br>로 끊으면 넘친 줄 끝의 낱말 하나만 다음 줄로 떨어진다("판정해요."). 모바일은 줄을 이어 keep-all로 자연스럽게 흐른다.
export function FeatureText({ lines }: { lines: string[] }) {
  return (
    <p className="mt-4 text-body text-zinc-600">
      {lines.map((line, i) => (
        <span key={i} className="md:block md:text-balance">
          {i > 0 && " "}
          {line}
        </span>
      ))}
    </p>
  );
}

// 제목의 줄바꿈 중 md 이상에서만 끊을 곳. 줄바꿈이 감춰진 모바일에서 앞뒤 글자가 붙지 않게 앞에 띄어쓰기를 둔다
export function Br() {
  return (
    <>
      {" "}
      <br className="hidden md:inline" />
    </>
  );
}
