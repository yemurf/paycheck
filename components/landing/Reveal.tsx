"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

// 화면에 들어올 때 안쪽 움직임을 한 번만 재생한다 (랜딩 통계·판정·마지막 CTA의 강아지, 통계 카드).
// data-reveal 값:
//   rest: 서버 HTML과 동작 줄이기를 켠 기기. 움직이지 않고 처음부터 최종 모습.
//   wait: 아직 화면 밖. 차례로 나타날 것(통계 카드)만 숨겨 둔다.
//   play: 화면에 들어옴. 한 번 재생하고 끝(다시 나갔다 들어와도 반복하지 않는다).
// 안쪽에서는 group-data-[reveal=play]/reveal:animate-* 로 재생하고, 숫자처럼 JS로 움직이는 것은 useRevealState()를 쓴다.
type RevealState = "rest" | "wait" | "play";

const RevealContext = createContext<RevealState>("rest");

export function useRevealState() {
  return useContext(RevealContext);
}

export function Reveal({ className = "", children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<RevealState>("rest");

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // 그림의 60%가 보이거나, 보이는 부분이 화면 높이의 절반을 채우면 재생한다
    // (첫 화면 끝에 살짝 걸친 채 재생되어 놓치지 않게, 가로로 눕힌 폰처럼 낮은 화면에서도 언젠가는 재생되게).
    // isIntersecting은 조금만 걸쳐도 참이라 비율을 직접 본다. 첫 콜백은 바로 오므로, 처음부터 충분히 보이면 곧장 재생한다.
    const observer = new IntersectionObserver(
      ([entry]) => {
        const seen = entry.intersectionRect.height;
        const screen = entry.rootBounds?.height ?? window.innerHeight;
        if (entry.intersectionRatio >= 0.6 || seen >= screen * 0.5) {
          setState("play");
          observer.disconnect();
        } else {
          setState("wait");
        }
      },
      { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <RevealContext value={state}>
      <div ref={ref} data-reveal={state} className={`group/reveal ${className}`}>
        {children}
      </div>
    </RevealContext>
  );
}
