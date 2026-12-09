import { ArrowRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { NewCheckLink } from "@/components/NewCheckLink";
import { CTA_EDGE } from "./styles";

// 히어로와 마지막 CTA의 버튼 묶음: 파란 "내 계약서 →"(/check) + 보조 링크 "샘플 계약서로 먼저 해볼게요 ›"(/check/sample).
// 모바일에서는 파란 버튼이 너비를 꽉 채우고 보조 링크가 그 아래 가운데에 온다.
// layout="row": 히어로. md부터 버튼과 보조 링크를 가로로 놓는다. layout="column": 마지막 CTA. md부터 가운데에 세로로.
// 새 점검을 시작하는 버튼이라 이전 점검을 이어 보여 주지 않는다(NewCheckLink).
// 파란 버튼은 아래 두께가 있어 누르면 내려앉는다(CTA_EDGE). 마우스를 올리면 조금 밝아지고 화살표가 앞으로 나간다(PC에서만).
// 두께 4px가 보조 링크에 붙지 않게 둘 사이를 8px(gap-2) 띄운다.
export function CtaButtons({ layout }: { layout: "row" | "column" }) {
  const wrap =
    layout === "row" ? "flex flex-col gap-2 md:flex-row md:items-center md:gap-3" : "flex flex-col gap-2 md:items-center";
  return (
    <div className={wrap}>
      <NewCheckLink
        data-press
        className={`group inline-flex min-h-14 w-full items-center justify-center gap-2 squircle-2xl bg-blue-600 px-6 text-headline text-white hover:bg-blue-500 active:bg-blue-600 md:w-auto ${CTA_EDGE}`}
      >
        내 계약서
        <ArrowRight
          aria-hidden
          className="size-5 transition-transform duration-200 ease-out motion-safe:group-hover:translate-x-1 motion-safe:group-focus-visible:translate-x-1"
        />
      </NewCheckLink>
      <Link
        href="/check/sample"
        className="inline-flex min-h-11 items-center justify-center gap-1 px-2 text-body-sm text-zinc-600 transition-colors hover:text-zinc-900"
      >
        샘플 계약서로 먼저 해볼게요
        <ChevronRight aria-hidden className="size-4 shrink-0" />
      </Link>
    </div>
  );
}
