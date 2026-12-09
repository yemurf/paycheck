"use client";

import { CountUp } from "@/components/CountUp";
import { useRevealState } from "./Reveal";

// 통계 카드의 숫자. 감싼 Reveal이 재생되면 0부터 센다(CountUp). 그 전과 동작 줄이기에서는 처음부터 최종값.
export function StatFigure({ value, decimals, delay }: { value: number; decimals: number; delay: number }) {
  const state = useRevealState();
  return (
    <>
      {state === "play" ? <CountUp value={value} decimals={decimals} delay={delay} /> : value.toFixed(decimals)}%
    </>
  );
}
