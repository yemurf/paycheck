"use client";

import { useRouter } from "next/navigation";
import { ScreenHeader } from "./ui";

// ‹ 를 누르면 들어온 화면으로 돌아가는 머리줄. 여러 화면에서 들어오는 화면(로그인: 랜딩 헤더, 홈)에 쓴다.
// 주소를 직접 열어서 돌아갈 화면이 없으면 fallback으로 간다.
export function BackHeader({ title, fallback }: { title: string; fallback: string }) {
  const router = useRouter();
  return <ScreenHeader title={title} onBack={() => (window.history.length > 1 ? router.back() : router.push(fallback))} />;
}
