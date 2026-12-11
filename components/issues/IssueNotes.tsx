"use client";

import { LoginButtons } from "@/components/AuthArea";

// 사장님께 말할 것 전체(/issues)와 항목 상세(/issues/[id])가 같이 쓰는 안내 조각.

// 불러오는 중(status)이나 불러오지 못했을 때(alert)의 한 줄
export function IssuesNote({ text, status = false }: { text: string; status?: boolean }) {
  return (
    <p role={status ? "status" : "alert"} className="py-12 text-center text-body-sm text-zinc-500">
      {text}
    </p>
  );
}

// 로그인 전. 로그인을 마치면 next(지금 보던 주소)로 돌아온다.
export function IssuesLogin({ next, text }: { next: string; text: string }) {
  return (
    <section className="squircle-3xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
      <p className="text-body text-zinc-700">
        <span className="block text-balance">{text}</span>
      </p>
      <div className="mt-4">
        <LoginButtons next={next} />
      </div>
    </section>
  );
}

// 화면 맨 아래 면책 두 줄
export function IssuesDisclaimer() {
  return (
    <p className="mt-8 pb-4 text-center text-caption text-zinc-500">
      <span className="block">페이체크의 결과는 참고용이에요.</span>
      <span className="block">정확한 확인은 고용노동부 고객상담센터에 물어보세요.</span>
    </p>
  );
}
