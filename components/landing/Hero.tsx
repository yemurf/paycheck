import { Check } from "lucide-react";
import { CtaButtons } from "./CtaButtons";
import { Mascot } from "./Mascot";
import { HERO_DOC } from "./styles";

// 첫 화면. 모바일은 그림 → 제목 → 버튼 순서로 가운데 정렬(390×844에서 보조 링크까지 첫 화면에 보이게),
// md부터는 글이 왼쪽, 그림이 오른쪽.
// 글을 먼저 적고 그림에 order-first를 줘서, 화면 낭독기는 제목부터 읽는다.
export function Hero() {
  return (
    <section>
      <div className="mx-auto grid max-w-5xl justify-items-center gap-6 px-5 pt-8 pb-16 text-center md:grid-cols-[1.15fr_1fr] md:items-center md:justify-items-start md:gap-12 md:py-24 md:text-left">
        <div className="w-full animate-screen-in">
          <h1 className="text-display lg:text-display-lg">
            사인하기 전에
            <br />
            30초만 확인하세요
          </h1>
          <div className="mt-8">
            <CtaButtons layout="row" />
          </div>
        </div>
        <HeroArt
          className="order-first mt-3 mb-2 w-[min(210px,56vw)] md:order-none md:m-0 md:w-[260px] md:justify-self-center lg:w-[290px]"
          sizes="(min-width: 1024px) 186px, (min-width: 768px) 167px, 135px"
        />
      </div>
    </section>
  );
}

// 기울어진 문서 카드 속 강아지(wave) + 체크 배지. 장식이라 통째로 화면 낭독기에서 가린다.
// 첫 화면이라 항상 보이므로 화면 관찰 없이 CSS로 한 번만: 글이 올라온 뒤 강아지가 손을 흔들고(0.3초 뒤),
// 흔들기가 끝날 즈음 체크 배지가 톡 튀어나와 "확인 완료"를 보여 준다(1.1초 뒤). 동작 줄이기를 켜면 처음부터 최종 모습.
// 파란 오프셋 그림자는 랜딩과 홈 첫 방문 화면에서만 쓰는 예외(styles.ts).
// 홈 첫 방문 화면(components/home/HomeScreen.tsx)도 같은 그림을 쓴다. className: 폭과 놓는 자리, sizes: 강아지가 보이는 폭(카드 폭의 64%).
export function HeroArt({ className, sizes }: { className: string; sizes: string }) {
  return (
    <div aria-hidden className={`relative aspect-[4/5] ${className}`}>
      <div className={`absolute inset-0 -rotate-[8deg] overflow-hidden squircle-3xl ${HERO_DOC}`}>
        <div className="absolute top-[9%] left-1/2 w-[64%] -translate-x-1/2">
          <Mascot name="wave" eager sizes={sizes} className="w-full origin-bottom motion-safe:animate-wave motion-safe:[animation-delay:300ms]" />
        </div>
        <div className="absolute inset-x-[14%] bottom-[17%] flex flex-col gap-2">
          <span className="h-2 rounded-full bg-blue-200" />
          <span className="h-2 w-[82%] rounded-full bg-blue-200" />
          <span className="h-2 w-[64%] rounded-full bg-blue-200" />
        </div>
      </div>
      <div className="absolute -right-[8%] bottom-[8%] grid size-13 motion-safe:animate-pop motion-safe:[animation-delay:1100ms] motion-safe:[animation-fill-mode:both] place-items-center rounded-full border-4 border-white bg-blue-600 text-white shadow-md shadow-blue-600/30">
        <Check className="size-[22px]" strokeWidth={3} />
      </div>
    </div>
  );
}
