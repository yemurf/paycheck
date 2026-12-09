import { LoginNotice } from "@/components/AuthArea";
import { Features } from "@/components/landing/Features";
import { FinalCTA } from "@/components/landing/FinalCTA";
import { Footer } from "@/components/landing/Footer";
import { Header } from "@/components/landing/Header";
import { Hero } from "@/components/landing/Hero";
import { StepsBand } from "@/components/landing/StepsBand";

// 랜딩 페이지. 앱은 /check, 샘플 체험은 /check/sample
// 시안: docs/design/landing/ (landing.html, landing-desktop.png 1280px, landing-mobile.png 390px). 기준은 DESIGN.md.
// 숫자와 법 기준은 rules/standards.ts에서 가져온다(지어낸 통계는 쓰지 않는다).
export default function LandingPage() {
  return (
    // 기울어진 히어로 카드의 그림자와 대조표 강아지가 화면 밖으로 삐져나와도 가로 스크롤이 생기지 않게 자른다
    <div className="overflow-x-clip bg-white text-zinc-900">
      <LoginNotice />
      <Header />
      <main>
        <Hero />
        <div className="mx-auto max-w-5xl px-5">
          <div className="h-px bg-zinc-200" />
        </div>
        <Features />
        <StepsBand />
        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
