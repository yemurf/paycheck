"use client";

import { Check } from "lucide-react";
import { COPY_DONE_COLOR, COPY_SOFT_COLOR, useCopy } from "./ui";

// 랜딩 휴대폰 목업 안의 "문장 복사하기". 목업은 그림(aria-hidden)이지만 이 버튼은 눌러 보는 사람이 있어서,
// 실제 결과 카드의 복사 버튼과 똑같이 움직이게 한다: 누르면 목업의 문장을 복사하고 2초 동안 회색 "복사했어요"가 된다(useCopy).
// 크기는 목업 비율(약 0.75배)에 맞춘다: 글자 14→11px, 체크 20→15px, 아이콘과 글자 사이 8→6px (DESIGN.md 9장).
// 목업 전체가 화면 낭독기에서 가려져 있으니 키보드 초점도 받지 않게 한다(tabIndex -1). 복사가 안 되는 환경에서는 아무 일도 일어나지 않는다.
export function MockCopyButton({ message }: { message: string }) {
  const { done, copy } = useCopy(message);
  return (
    <button
      type="button"
      tabIndex={-1}
      data-press
      onClick={copy}
      aria-disabled={done}
      className={`mt-1.5 flex w-full items-center justify-center gap-1.5 squircle-xl py-2 text-[11px] font-semibold transition duration-200 ease-out ${
        done ? COPY_DONE_COLOR : COPY_SOFT_COLOR
      }`}
    >
      {done ? (
        <>
          <Check className="size-[15px] shrink-0 animate-pop" strokeWidth={2.5} />
          복사했어요
        </>
      ) : (
        "문장 복사하기"
      )}
    </button>
  );
}
