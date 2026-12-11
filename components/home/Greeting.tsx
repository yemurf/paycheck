"use client";

import { useAuth } from "@/components/AuthArea";

// 홈 첫 방문 화면의 제목. 로그인했으면 이름을 붙여 인사한다("지수님, 반가워요.").
// 로그인 전이거나 이름을 못 받았으면 이름 없이 "반가워요."로 시작한다(홈은 로그인 없이도 열린다).
export function Greeting() {
  const auth = useAuth();
  const name = auth.status === "ready" ? auth.user?.name : null;
  return (
    <h1 className="mt-6 text-display">
      {name && <>{name}님, </>}
      반가워요.
      <br />
      첫 계약서를
      <br />
      확인해 볼까요?
    </h1>
  );
}
