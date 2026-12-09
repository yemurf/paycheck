"use client";

import { ExternalLink, Phone } from "lucide-react";
import { useSyncExternalStore } from "react";
import { CONSULT_ONLINE_URL, CONSULT_PHONE, consultStatus } from "@/lib/consult-hours";
import { COPY_DONE_COLOR, COPY_SOFT_COLOR } from "./ui";

// 1350 전화 상담 카드. 쓰는 곳: 법적 근거 페이지, 급여명세서 대조 결과(덜 받은 금액이 있을 때),
// 계약서 점검 결과("확인이 필요해요"가 있을 때), 계약서를 못 받았을 때의 화면.
// 상담시간(평일 9~18시, 한국 시간)에는 전화 버튼을, 그 밖에는 꺼진 버튼 + 다음 상담 시각 + 빠른인터넷상담 버튼을 보여 준다.
// 시각은 브라우저에서 계산한다(법적 근거는 미리 만들어 두는 정적 페이지다). 그 전에는 버튼 자리만 비워 두어,
// 밤에 열었을 때 켜진 버튼이 잠깐 보였다가 꺼지는 일이 없게 한다.

const OPEN = "open";
const BUTTON = "mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-body-sm font-semibold";

// 30초마다 다시 보고, 다른 탭에 있다 돌아왔을 때도 바로 다시 본다 (켜 둔 채로 18시를 넘기는 경우)
function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 30_000);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

// 문자열을 돌려줘야 같은 상태일 때 다시 그리지 않는다
function snapshot() {
  const status = consultStatus(new Date());
  return status.open ? OPEN : status.next;
}

type Props = {
  title: string; // 화면마다 무엇을 물어볼 수 있는지 (예: "덜 받은 돈, 어떻게 받는지 물어볼 수 있어요")
  // primary: 채운 파랑. 이 화면에 다른 파란 주 버튼이 없을 때만(법적 근거)
  // soft: 연한 파랑. 결과 화면처럼 주된 행동(문장 복사하기, 저장하기)이 따로 있는 곳 (DESIGN.md 5장)
  tone?: "primary" | "soft";
  heading?: "h2" | "h3"; // 화면의 제목 단계에 맞춘다
  className?: string;
};

export function CallConsult({ title, tone = "soft", heading: Heading = "h2", className = "" }: Props) {
  const state = useSyncExternalStore(subscribe, snapshot, () => null);

  return (
    <section className={`squircle-3xl bg-white p-4 ring-1 ring-zinc-200 ${className}`}>
      <Heading className="text-headline text-balance text-zinc-900">{title}</Heading>
      <p className="mt-1 text-body-sm text-zinc-600">
        <span className="block">고용노동부 고객상담센터</span>
        <span className="block">평일 오전 9시~오후 6시 (공휴일 제외)</span>
      </p>

      {state === null ? (
        // 시각을 계산하기 전: 버튼 높이만큼 자리만 잡아 둔다
        <div aria-hidden className="mt-3 min-h-11" />
      ) : state === OPEN ? (
        <a
          href={`tel:${CONSULT_PHONE}`}
          data-press
          className={`${BUTTON} transition ${
            tone === "primary" ? "bg-blue-600 text-white shadow-sm shadow-blue-600/20 active:scale-[0.98] active:bg-blue-700" : COPY_SOFT_COLOR
          }`}
        >
          <Phone aria-hidden className="size-4 shrink-0" />
          {CONSULT_PHONE} 전화 상담
        </a>
      ) : (
        <>
          {/* 꺼진 버튼. "복사했어요"와 같은 색: 읽혀야 하는 글자라 zinc-400 대신 zinc-600 (DESIGN.md 5장) */}
          <button type="button" aria-disabled className={`${BUTTON} ${COPY_DONE_COLOR}`}>
            <Phone aria-hidden className="size-4 shrink-0" />
            지금은 상담시간이 아니에요
          </button>
          <p className="mt-2 text-center text-body-sm text-zinc-700">{state}</p>

          <a
            href={CONSULT_ONLINE_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-press
            className={`${BUTTON} transition ${COPY_SOFT_COLOR}`}
          >
            인터넷 상담 남기기
            <ExternalLink aria-hidden className="size-4 shrink-0" />
            <span className="sr-only">(고용노동부 누리집, 새 창)</span>
          </a>
          <p className="mt-2 text-caption text-zinc-500">
            <span className="block text-balance">고용노동부 빠른인터넷상담으로 가요.</span>
            <span className="block text-balance">100자 안의 짧은 질문을 남기면 1~2일 안에 답해 줘요.</span>
          </p>
        </>
      )}
    </section>
  );
}
