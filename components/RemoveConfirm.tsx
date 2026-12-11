"use client";

import { useState } from "react";

// 되돌릴 수 없는 지우기. 화면 맨 아래에 밑줄 회색 글씨로 두고, 누르면 그 자리에서 확인 상자(취소, 빨간 지우기)를 연다
// (DESIGN.md 5장의 무게 규칙). 내 계약서 지우기, 저장한 급여명세서 대조 결과 지우기가 같이 쓴다. 회원 탈퇴도 같은 모양이다.
// question: 확인 상자의 문장들(문장마다 한 줄). remove: 지운다. 실패하면 화면에 보여 줄 안내를, 성공하면 null을 돌려준다.
// 성공한 뒤의 일(다른 화면으로 가기, 표시 바꾸기)은 remove 안에서 한다.
export function RemoveConfirm({
  label,
  question,
  remove,
  className = "",
}: {
  label: string;
  question: string[];
  remove: () => Promise<string | null>;
  className?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setDeleting(true);
    setError(null);
    const message = await remove();
    if (message == null) return; // 지웠다. 다음 일은 remove가 한다
    setError(message);
    setDeleting(false);
    setConfirming(false);
  }

  return (
    <div className={`text-center ${className}`}>
      {confirming ? (
        <div className="rounded-xl bg-zinc-50 p-3 text-left">
          <p className="text-body-sm text-zinc-700">
            {question.map((sentence) => (
              <span key={sentence} className="block text-balance">
                {sentence}
              </span>
            ))}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={deleting}
              className="min-h-11 rounded-xl border border-zinc-200 bg-white text-body-sm font-semibold text-zinc-800 active:bg-zinc-50"
            >
              취소
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={deleting}
              className="min-h-11 rounded-xl bg-red-600 text-body-sm font-semibold text-white active:bg-red-700 disabled:bg-red-300"
            >
              {deleting ? "지우고 있어요…" : "지우기"}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex min-h-11 items-center px-2 text-body-sm text-zinc-500 underline underline-offset-2 active:text-zinc-700"
        >
          {label}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
