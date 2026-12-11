"use client";

import { Check } from "lucide-react";
import type { PayslipSaveState } from "@/lib/payslip-results";
import { monthLabel } from "./issues/collect";

// 급여명세서 대조 결과 화면의 저장 표시 (docs/plan-home.md 6-8). 요약 카드 바로 아래에 둔다.
// 로그인해서 대조하면 서버가 결과를 자동으로 저장한다(확인 화면의 대조 버튼 아래에 미리 알린다).
// - 저장됨: 연한 파랑 상자에 체크(내 계약서의 "저장했어요"와 같은 모양). 지우기는 화면 맨 아래 밑줄 글씨(PayslipFlow)
// - 일한 달 모름: 회색. 확인 화면으로 가서 달을 넣으면 다시 대조할 때 저장된다
// - 저장 실패: 회색. 대조 결과는 정상이라 빨강으로 겁주지 않는다
// - 지웠어요: 이 화면에서 지운 뒤. 맡겨 둔 이어 보기 값에서는 saved를 거두므로, 새로고침하면 표시 없이 결과만 남는다
// saved가 없으면(6b 배포 전에 대조해 맡긴 결과) 아무것도 그리지 않는다.
export function PayslipSaveNote({
  saved,
  deleted,
  onEditMonth,
}: {
  saved: PayslipSaveState | undefined;
  deleted: boolean;
  onEditMonth: () => void;
}) {
  if (deleted) {
    return <Gray lines={["저장한 결과를 지웠어요.", "아래 계산 결과는 이 화면에서만 볼 수 있어요."]} />;
  }
  if (!saved) return null;
  if (saved.status === "saved") {
    return (
      <div role="status" className="mb-4 squircle-2xl bg-blue-50 px-4 py-3 text-body text-blue-800">
        <p className="flex gap-2">
          {/* 아이콘을 첫 줄 가운데에 맞춘다 (1lh = 한 줄 높이) */}
          <span className="flex h-[1lh] shrink-0 items-center">
            <Check aria-hidden className="size-5 animate-pop" />
          </span>
          <span>
            <span className="block text-balance">{monthLabel(saved.payMonth)} 결과를 저장했어요.</span>
            <span className="block text-balance">언제든 다시 볼 수 있어요.</span>
          </span>
        </p>
      </div>
    );
  }
  if (saved.status === "no-month") {
    return (
      <div className="mb-4 squircle-2xl bg-zinc-100 px-4 pt-3 pb-1 text-body text-zinc-700">
        <p className="text-balance">일한 연도와 달을 입력하면 결과가 저장돼요.</p>
        <button
          type="button"
          onClick={onEditMonth}
          className="inline-flex min-h-11 items-center text-body-sm font-semibold text-blue-700 underline underline-offset-2"
        >
          입력하러 가기
        </button>
      </div>
    );
  }
  return <Gray lines={["결과를 저장하지 못했어요.", "계산 결과는 아래에서 그대로 볼 수 있어요."]} />;
}

function Gray({ lines }: { lines: string[] }) {
  return (
    <p role="status" className="mb-4 squircle-2xl bg-zinc-100 px-4 py-3 text-body text-zinc-700">
      {lines.map((line) => (
        <span key={line} className="block text-balance">
          {line}
        </span>
      ))}
    </p>
  );
}
