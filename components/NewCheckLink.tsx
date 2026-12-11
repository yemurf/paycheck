"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { startFresh } from "./progress-store";

// 랜딩과 홈의 "내 계약서" 버튼, 내 계약서 빈 화면의 "계약서 점검하기". 새 점검을 시작하는 버튼이라, 이전 점검을 버리고 근로계약서 점검 첫 화면부터 연다(startFresh).
// 점검 탭의 고르기 화면(근로계약서 점검 / 급여명세서 확인)은 건너뛴다. 누르는 사람이 계약서를 확인하려는 것이 분명하다.
// 버리지 않으면 /check가 이전 점검의 확인·결과 화면부터 이어 보여 준다.
// 새 탭으로 열 때(Cmd+클릭)는 지금 탭의 내용을 건드리지 않도록, 이 탭에서 이동할 때만 불리는 onNavigate에서 지운다.
export function NewCheckLink(props: Omit<ComponentProps<typeof Link>, "href" | "onNavigate">) {
  return <Link {...props} href="/check" onNavigate={() => startFresh("contract")} />;
}
