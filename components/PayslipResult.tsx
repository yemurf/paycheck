"use client";

import type { ReactNode } from "react";
import { formatWon } from "@/rules/helpers";
import type { PayslipCheckResult } from "@/rules/payslip";
import type { Status } from "@/rules";
import { CallConsult } from "./CallConsult";
import { CountUp } from "./CountUp";
import type { FlowStep } from "./flow-steps";
import { ResultCard, STATUS_STYLE } from "./ResultScreen";
import { PAYSLIP_ICON } from "./rule-icons";
import { Disclaimer, ScreenHeader } from "./ui";

type Props = {
  result: PayslipCheckResult;
  contractLine: ReactNode; // 어떤 계약서와 견줬는지
  onBack: () => void; // 머리줄 ‹
  note?: ReactNode; // 요약 카드 바로 아래: 저장 표시(대조 직후) 또는 언제 대조한 결과인지(저장한 결과 보기)
  actions: ReactNode; // 카드 목록 아래의 버튼들
  bottom?: ReactNode; // 맨 아래 밑줄 회색 글씨(지우기). 되돌릴 수 없는 행동이라 버튼들보다 아래에 둔다
  step?: FlowStep; // 대조 직후(PayslipFlow)만 준다. 저장한 결과 보기는 흐름의 한 단계가 아니라 주지 않는다
};

// 급여명세서 대조 결과. 계약서 점검 결과와 같은 틀이고, 맨 위에 덜 받은 금액을 먼저 보여준다.
// 대조 직후(PayslipFlow)와 저장한 결과 다시 보기(/my/:id/payslip/:pid, SavedPayslip)가 같이 쓴다.
// 버튼은 둘이 다르다: 대조 직후에는 "입력한 내용 고치기"가 있고, 저장한 결과에는 명세서 값을 저장하지 않아 고칠 값이 없다.
export function PayslipResult({ result, contractLine, onBack, note, actions, bottom, step }: Props) {
  const count = (s: Status) => result.results.filter((r) => r.status === s).length;
  const problems = count("problem");
  const checks = count("check");

  const headline =
    result.shortfall > 0
      ? "덜 받은 금액이 있어요"
      : problems > 0
        ? "계약서나 기준과 다른 항목이 있어요"
        : checks > 0
          ? "확인해 볼 항목이 있어요"
          : "모든 항목이 계약서와 맞아요";

  return (
    <div>
      <ScreenHeader title="대조 결과" onBack={onBack} step={step} />
      {contractLine}

      <section className="mb-6 squircle-3xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
        <p className="text-body-sm text-zinc-500">항목 {result.results.length}개를 대조했어요</p>
        <p className="mt-1 text-title2">{headline}</p>
        {result.shortfall > 0 && (
          <p className="mt-2 text-body text-zinc-700">
            계산으로 확인된 금액 <strong className="text-title2 text-red-600 tabular-nums">{formatWon(result.shortfall)}</strong>
          </p>
        )}
        <dl className="mt-4 grid grid-cols-3 divide-x divide-zinc-200 border-t border-zinc-200 pt-4">
          {(["problem", "check", "ok"] as const).map((s, i) => (
            <div key={s} className="flex flex-col-reverse items-center">
              <dt className="mt-1 text-caption text-zinc-500">{STATUS_STYLE[s].label}</dt>
              <dd className={`text-title1 tabular-nums ${count(s) > 0 ? STATUS_STYLE[s].count : "text-zinc-500"}`}>
                <CountUp value={count(s)} delay={i * 120} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {note}

      {result.notice && <p className="mb-4 squircle-2xl bg-zinc-100 px-4 py-3 text-body text-zinc-700">{result.notice}</p>}

      <ul className="space-y-4">
        {result.results.map((r, i) => (
          <li key={r.id} className="animate-screen-in" style={{ animationDelay: `${i * 60}ms`, animationFillMode: "both" }}>
            {/* 조문 원문은 /legal의 급여명세서 대조 구역에 있다 (rules/payslip/legal-sources.ts) */}
            <ResultCard result={r} icon={PAYSLIP_ICON[r.id]} legalHref={`/legal#${r.id}`} />
          </li>
        ))}
      </ul>

      {/* 덜 받은 금액을 본 사람이 다음에 할 일. 받는 방법(임금체불 신고 등)은 1350에서 안내한다 */}
      {result.shortfall > 0 && <CallConsult title="덜 받은 돈, 어떻게 받는지 물어볼 수 있어요" className="mt-8" />}

      <div className="mt-8 space-y-3">{actions}</div>

      {bottom && <div className="mt-8 border-t border-zinc-100 pt-4">{bottom}</div>}

      <Disclaimer note="명세서에 적힌 값과 저장한 계약 내용으로 계산했어요. 실제로 일한 시간과 연장·야간·휴일 수당은 대조하지 않았어요." />
    </div>
  );
}
