"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { setResolved } from "@/components/payslip-results-api";
import { SecondaryButton } from "@/components/ui";

// 사장님께 말할 것 상세 맨 아래의 "해결됐어요" (docs/plan-home.md 6-11).
// 누르면 그 자리에서 "해결한 항목이에요"와 "되돌리기"로 바뀐다. 해결한 항목은 홈과 전체 목록에서 빠진다. 되돌리기는 이 자리에서만 할 수 있다.
// 이 화면의 파란 주 버튼은 "문장 복사하기" 하나라서 흰 보조 버튼이다(DESIGN.md 5장).
// 요청이 실패하면 서버가 준 안내를 버튼 아래에 보여 주고 상태는 바꾸지 않는다.
export function ResolveButton({ issueKey, initial }: { issueKey: string; initial: boolean }) {
  const [resolved, setState] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: boolean) {
    setBusy(true);
    setError(null);
    const res = await setResolved(issueKey, next);
    if (res.ok) setState(next);
    else setError(res.message);
    setBusy(false);
  }

  return (
    <section className="mt-8">
      {resolved ? (
        <div role="status" className="flex items-center justify-between gap-3 rounded-xl bg-zinc-100 py-2 pr-2 pl-4">
          <p className="flex min-w-0 items-center gap-2 text-body font-semibold text-zinc-800">
            <Check aria-hidden className="size-5 shrink-0 animate-pop text-zinc-700" />
            해결한 항목이에요
          </p>
          {/* 작은 보조 버튼(44px). SecondaryButton은 폭을 꽉 채워서 글자 옆에 둘 수 없다 */}
          <button
            type="button"
            data-press
            disabled={busy}
            onClick={() => change(false)}
            className="min-h-11 shrink-0 squircle-xl border border-zinc-200 bg-white px-4 text-body-sm font-semibold text-zinc-800 [--press-color:rgb(36_87_197/0.16)] transition active:scale-[0.98] active:bg-zinc-50 disabled:text-zinc-400"
          >
            되돌리기
          </button>
        </div>
      ) : (
        <>
          <SecondaryButton disabled={busy} onClick={() => change(true)} className="gap-2">
            <Check aria-hidden className="size-5" />
            해결됐어요
          </SecondaryButton>
          <p className="mt-2 text-center text-body-sm text-zinc-500">
            <span className="block text-balance">사장님이 고쳐 줬다면 눌러 주세요. 목록에서 빠져요.</span>
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="mt-2 text-center text-body-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
