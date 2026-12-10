"use client";

import Link from "next/link";
import { useState } from "react";
import { PrimaryButton } from "./ui";

const STEPS = [
  { title: "가린 사진 올리기", body: "주민등록번호, 계좌번호, 주소, 연락처, 서명, 사업주 정보를 가린 계약서 사진을 골라요" },
  { title: "읽은 내용 확인", body: "AI가 읽은 급여와 근무시간을 확인하고 고쳐요" },
  { title: "점검 결과 보기", body: "확인이 필요한 조항과 사장님께 보낼 문장까지 알려드려요" },
];

const BADGES = ["로그인 없이 바로", "사진 저장 안 함", "30초 안에 결과"];

// /check 첫 화면은 "내 계약서" 전용이다. 샘플 체험은 랜딩 버튼과 /check/sample로만 들어간다.
type Props = {
  onStart: () => void;
  onNoContract: () => void;
};

export function StartScreen({ onStart, onNoContract }: Props) {
  // 해외 전송·직접 가리기 안내에 체크해야 '내 계약서 확인하기'가 켜진다
  const [agreed, setAgreed] = useState(false);

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 pt-4">
        {/* 로고를 누르면 랜딩(/)으로 간다 (랜딩 헤더의 로고와 같은 동작). 이 화면에는 아직 입력한 것이 없어서 떠나도 잃는 것이 없다.
            로고 크기(32px)는 그대로 두고 누르는 영역만 44px로 넓힌다. 음수 여백으로 아래 제목과의 간격은 그대로 둔다 */}
        <Link href="/" aria-label="페이체크 첫 화면으로" className="-my-1.5 flex min-h-11 w-fit items-center gap-2 active:opacity-70">
          {/* eslint-disable-next-line @next/next/no-img-element -- 정적 아이콘 */}
          <img src="/brand/paycheck-symbol.svg" alt="" width={32} height={32} className="squircle-mask" />
          <span className="text-headline font-bold text-blue-600">페이체크</span>
        </Link>

        <h1 className="mt-6 text-title1">
          알바 근로계약서,
          <br />
          사인하기 전에 확인해 보세요
        </h1>
        <p className="mt-3 text-body text-zinc-600">
          최저임금, 수습 기간 급여, 주휴수당, 휴게시간, 필수 항목이 근로기준법·최저임금법에 맞는지 확인해 드려요.
        </p>

        <p className="mt-4 text-body-sm text-zinc-500">{BADGES.join(" · ")}</p>

        <ol className="mt-8 space-y-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span className="w-4 shrink-0 text-headline font-bold text-blue-600">{i + 1}</span>
              <div>
                <p className="text-headline">{s.title}</p>
                <p className="mt-1 text-body-sm text-zinc-500">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <label className="mt-8 flex gap-3 squircle-2xl bg-zinc-50 p-4 text-body-sm text-zinc-700 ring-1 ring-zinc-200">
          {/* 체크박스를 첫 줄 가운데에 맞춘다 (1lh = 한 줄 높이라 행간이 바뀌어도 맞는다) */}
          <span className="flex h-[1lh] shrink-0 items-center">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="size-5 accent-blue-600"
            />
          </span>
          <span>
            사진은 분석을 위해 해외 AI 서비스(OpenRouter를 거쳐 Claude AI)로 전송돼요. 페이체크는 사진을 저장하지
            않아요. 주민등록번호, 계좌번호, 주소, 연락처, 서명, 사업주 정보는 <strong className="rounded bg-red-200 box-decoration-clone px-1 text-zinc-900">올리기 전에 직접 가려</strong>{" "}
            주세요.{" "}
            <Link href="/privacy" className="underline underline-offset-2">
              자세히 보기
            </Link>
          </span>
        </label>
      </div>

      <div className="space-y-3 pt-6 pb-4">
        <PrimaryButton arrow disabled={!agreed} onClick={onStart}>
          내 계약서 확인하기
        </PrimaryButton>
        <button onClick={onNoContract} className="min-h-11 w-full text-body-sm text-zinc-500 underline underline-offset-2">
          계약서를 아직 못 받았어요
        </button>
      </div>
    </div>
  );
}
