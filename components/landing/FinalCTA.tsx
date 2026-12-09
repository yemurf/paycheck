import { CtaButtons } from "./CtaButtons";
import { Mascot } from "./Mascot";
import { Reveal } from "./Reveal";

// 마지막 행동 유도: 손 흔드는 강아지(wave) + 제목 + 히어로와 같은 버튼 묶음. 모바일은 버튼이 너비를 꽉 채운다.
// 강아지는 화면에 들어오면 발끝을 축으로 두 번 흔든다(한 번만).
export function FinalCTA() {
  return (
    <section className="mx-auto max-w-5xl px-5 py-16 text-center md:py-24">
      <Reveal className="mx-auto w-[170px] md:w-[200px]">
        <Mascot name="wave" sizes="(min-width: 768px) 200px, 170px" className="w-full origin-bottom group-data-[reveal=play]/reveal:animate-wave" />
      </Reveal>
      <h2 className="mt-6 text-title1 lg:text-title1-lg">
        사인하기 전에,
        <br />
        30초만 확인해 보세요
      </h2>
      <div className="mt-8">
        <CtaButtons layout="column" />
      </div>
    </section>
  );
}
