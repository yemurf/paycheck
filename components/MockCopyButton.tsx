"use client";

import { Check, Copy } from "lucide-react";
import { COPY_DONE_COLOR, COPY_SOFT_COLOR, useCopy } from "./ui";

// 랜딩 "사장님께 보낼 문장까지 써 드려요" 카드의 "문장 복사하기". 예시 카드지만 눌러 보는 사람이 있어서,
// 실제 결과 카드의 복사 버튼과 똑같이 움직인다: 누르면 카드의 문장을 복사하고 2초 동안 회색 "복사했어요"가 된다(useCopy, DESIGN.md 5장).
// 크기는 카드 안 연한 파랑 버튼(44px, text-body-sm). 모서리는 작은 요소라 rounded-xl(3장).
export function MockCopyButton({ message }: { message: string }) {
  const { copied, done, copy } = useCopy(message);
  return (
    <>
      {/* disabled 대신 aria-disabled: 초점이 사라지지 않고, 바뀐 글자를 화면 낭독기가 읽는다 */}
      <button
        type="button"
        data-press
        onClick={copy}
        aria-disabled={done}
        className={`mt-3 flex min-h-11 w-full items-center justify-center rounded-xl px-4 text-body-sm font-semibold transition duration-200 ease-out ${
          done ? COPY_DONE_COLOR : COPY_SOFT_COLOR
        }`}
      >
        <span aria-live="polite" className="flex items-center justify-center gap-2">
          {done ? (
            <>
              <Check aria-hidden className="size-5 shrink-0 animate-pop" strokeWidth={2.5} />
              복사했어요
            </>
          ) : (
            <>
              <Copy aria-hidden className="size-4 shrink-0" />
              문장 복사하기
            </>
          )}
        </span>
      </button>
      {copied === false && (
        <p className="mt-2 text-center text-body-sm text-zinc-500">복사가 안 됐어요. 문장을 길게 눌러 복사해 주세요.</p>
      )}
    </>
  );
}
