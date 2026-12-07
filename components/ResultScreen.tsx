"use client";

import { BookmarkPlus, ChevronDown, FileSearch, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { CheckResult, RuleResult, Status } from "@/rules";
import { formatWon } from "@/rules/helpers";
import { useAuth } from "./AuthArea";
import { RULE_ICON } from "./rule-icons";
import type { ReactNode } from "react";
import { CountUp } from "./CountUp";
import { SaveCard } from "./SaveCard";
import type { SaveInput } from "./saved-results-api";
import { CopyMessage, Disclaimer, PrimaryButton, ScreenHeader, SecondaryButton } from "./ui";

export const STATUS_STYLE: Record<Status, { label: string; badge: string; card: string; count: string }> = {
  problem: {
    label: "기준과 달라요",
    badge: "bg-red-100 text-red-700",
    card: "border-red-200",
    count: "text-red-600",
  },
  check: {
    label: "확인이 필요해요",
    badge: "bg-amber-100 text-amber-800",
    card: "border-amber-200",
    count: "text-amber-700",
  },
  ok: {
    label: "문제 없어요",
    badge: "bg-green-100 text-green-700",
    card: "border-zinc-200",
    count: "text-green-700",
  },
};

// "2026-11-03" → "2026년 11월 3일". 형식이 다르면 받은 그대로 보여준다
function koreanDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일` : iso;
}

type Props = {
  result: CheckResult;
  banner?: ReactNode; // 제목 바로 아래 안내. 저장한 계약서를 고친 뒤 "저장했어요"를 알릴 때 쓴다 (SavedEditFlow)
  saveInput: SaveInput | null; // 이 결과를 낸 입력값. 저장할 때 보낸다
  canAddPhoto: boolean;
  onAddPhoto: () => void;
  onEdit: () => void;
  onRestart: () => void; // 다른 계약서 확인하기. 샘플 체험이면 내 계약서 점검을 시작한다
  // 샘플 체험 결과일 때만 준다(다른 샘플 고르러 가기). 주면 저장 카드 자리에 내 계약서 안내 카드를 띄우고,
  // 아래에는 "다른 샘플 보기" 하나만 둔다. 샘플은 내 계약서가 아니라 고치거나 저장할 이유가 없다
  onOtherSample?: () => void;
};

export function ResultScreen({
  result,
  banner,
  saveInput,
  canAddPhoto,
  onAddPhoto,
  onEdit,
  onRestart,
  onOtherSample,
}: Props) {
  const count = (s: Status) => result.results.filter((r) => r.status === s).length;
  const problems = count("problem");
  const checks = count("check");

  const headline =
    problems > 0
      ? "기준과 다른 조항이 있어요"
      : checks > 0
        ? "확인해 볼 조항이 있어요"
        : "모든 항목이 기준에 맞아요";

  return (
    <div>
      <ScreenHeader title="점검 결과" onBack={onEdit} />
      {banner}

      <section className="mb-6 squircle-3xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
        <p className="text-body-sm text-zinc-500">항목 {result.results.length}개를 점검했어요</p>
        <p className="mt-1 text-title2">{headline}</p>
        <dl className="mt-4 grid grid-cols-3 divide-x divide-zinc-200 border-t border-zinc-200 pt-4">
          {(["problem", "check", "ok"] as const).map((s, i) => (
            <div key={s} className="flex flex-col-reverse items-center">
              <dt className="mt-1 text-caption text-zinc-500">{STATUS_STYLE[s].label}</dt>
              <dd className={`text-title1 tabular-nums ${count(s) > 0 ? STATUS_STYLE[s].count : "text-zinc-500"}`}>
                {/* 0부터 세어 올라가며 나타난다. 칸마다 조금씩 늦게 시작한다 */}
                <CountUp value={count(s)} delay={i * 120} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {result.notice && (
        <p className="mb-4 squircle-2xl bg-zinc-100 px-4 py-3 text-body text-zinc-700">{result.notice}</p>
      )}

      <ul className="space-y-4">
        {result.results.map((r, i) => (
          <li key={r.id} className="animate-screen-in" style={{ animationDelay: `${i * 60}ms`, animationFillMode: "both" }}>
            <ResultCard result={r} icon={RULE_ICON[r.id]} legalHref={`/legal#${r.id}`} canAddPhoto={canAddPhoto} onAddPhoto={onAddPhoto} />
          </li>
        ))}
      </ul>

      {onOtherSample ? (
        <div className="mt-8">
          <OwnContractCard onStart={onRestart} />
        </div>
      ) : (
        saveInput && (
          <div className="mt-8">
            <SaveCard input={saveInput} />
          </div>
        )
      )}

      <div className="mt-8 space-y-3">
        {onOtherSample ? (
          <SecondaryButton onClick={onOtherSample}>다른 샘플 보기</SecondaryButton>
        ) : (
          <>
            {/* 이 화면의 주된 행동은 카드 안의 '문장 복사하기'라서, 아래 두 버튼은 같은 무게로 둔다 */}
            <SecondaryButton onClick={onEdit}>입력한 내용 고치기</SecondaryButton>
            <SecondaryButton onClick={onRestart}>다른 계약서 확인하기</SecondaryButton>
          </>
        )}
      </div>

      {/* 이 결과를 판정한 기준 (점검 응답의 ruleset, rules/version.ts). 줄은 · 에서만 바뀌게 항목마다 묶는다.
          규칙 버전 번호(ruleset.version)는 사용자에게 의미가 없어 보여주지 않는다. 응답과 저장 결과에는 남아 있다 */}
      <Disclaimer
        note={[
          `${result.ruleset.minWageYears.to}년 최저시급까지 반영`,
          `법령 ${koreanDate(result.ruleset.lawsCheckedOn)} 확인`,
        ].map((part, i) => (
          <span key={part}>
            {i > 0 && " · "}
            <span className="whitespace-nowrap">{part}</span>
          </span>
        ))}
      />
    </div>
  );
}

// 샘플 체험 결과 아래의 안내 카드. 샘플에서는 저장·급여명세서 대조(로그인 뒤 기능)가 보이지 않아서,
// 로그인하면 무엇을 더 쓸 수 있는지(저장, 급여명세서 대조) 알리고 내 계약서 점검으로 보낸다.
// 여기서 바로 로그인시키지 않는다: 저장한 계약서가 없으면 로그인해도 대조할 것이 없고, 점검은 로그인 없이 된다.
// 흰 바탕에 테두리 색만 넣으면 위의 결과 카드(빨강·노랑 테두리)와 같은 종류로 읽혀서, 안내 상자처럼 연한 파랑으로 채운다.
function OwnContractCard({ onStart }: { onStart: () => void }) {
  const auth = useAuth();
  const loggedIn = auth.status === "ready" && auth.user != null;
  // 로그인해야 쓸 수 있는 기능. 아이콘은 저장 카드(SaveCard)·대조 버튼(MyContracts)과 같은 것을 쓴다
  const features = [
    { icon: BookmarkPlus, text: "내 계약서 점검 결과를 저장해 두고 언제든 다시 봐요" },
    { icon: FileSearch, text: "급여명세서를 받을 때마다 시급·주휴수당·뗀 돈(세금·보험료)이 계약서대로인지 대조해요" },
  ];

  return (
    <section className="squircle-3xl bg-blue-50 p-4">
      <h2 className="text-headline">
        {loggedIn ? "내 계약서는 급여명세서까지 확인해요" : "로그인하면 급여명세서까지 확인해요"}
      </h2>
      <ul className="mt-3 space-y-2 text-body text-zinc-700">
        {features.map(({ icon: Icon, text }) => (
          <li key={text} className="flex gap-2">
            {/* 아이콘을 첫 줄 가운데에 맞춘다 (1lh = 한 줄 높이) */}
            <span className="flex h-[1lh] shrink-0 items-center">
              <Icon aria-hidden className="size-5 text-blue-600" />
            </span>
            {text}
          </li>
        ))}
      </ul>
      {/* 연한 파랑 위에서는 zinc-500이 4.3:1이라 zinc-600을 쓴다 */}
      <p className="mt-3 text-body-sm text-zinc-600">
        {loggedIn
          ? "먼저 내 계약서를 점검하고 결과를 저장해 주세요."
          : "먼저 내 계약서를 점검해 주세요. 점검은 로그인 없이 되고, 결과를 저장할 때 카카오로 로그인해요."}
      </p>
      <div className="mt-4">
        <PrimaryButton size="sm" arrow onClick={onStart}>
          내 계약서 확인하기
        </PrimaryButton>
      </div>
    </section>
  );
}

// 점검 항목 하나의 카드. 계약서 점검과 급여명세서 대조(PayslipResult)가 같이 쓴다.
// legalHref: 조문 원문 페이지의 위치. 없으면 근거 문장만 보여준다.
export function ResultCard({
  result: r,
  icon: Icon,
  legalHref,
  canAddPhoto = false,
  onAddPhoto,
}: {
  result: Omit<RuleResult, "id">;
  icon: LucideIcon;
  legalHref?: string;
  canAddPhoto?: boolean;
  onAddPhoto?: () => void;
}) {
  const [open, setOpen] = useState(r.status !== "ok");
  const style = STATUS_STYLE[r.status];

  return (
    <div className={`overflow-hidden squircle-2xl border bg-white shadow-sm ${style.card}`}>
      <button className="w-full p-4 text-left transition active:bg-zinc-50" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-headline">
            <Icon aria-hidden className="size-5 text-zinc-500" />
            {r.title}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <span className={`rounded-full px-2 py-0.5 text-caption font-semibold ${style.badge}`}>{style.label}</span>
            <ChevronDown aria-hidden className={`size-5 text-zinc-400 transition-transform ${open ? "rotate-180" : ""}`} />
          </span>
        </div>
        <p className="mt-2 text-body text-zinc-700">{r.summary}</p>
        {r.amount && (
          <p className="mt-2 text-body">
            <span className="text-zinc-500">{r.amount.label}</span>{" "}
            <strong className="text-zinc-900">{formatWon(r.amount.value)}</strong>
          </p>
        )}
      </button>

      {open && (
        <div className="animate-screen-in border-t border-zinc-100 p-4">
          <p className="text-body text-zinc-700">{r.explanation ?? r.detail}</p>
          <p className="mt-3 text-caption text-zinc-500">
            근거: {r.basis}
            {legalHref && (
              <>
                {" "}
                <a href={legalHref} target="_blank" className="whitespace-nowrap text-blue-700 underline underline-offset-2">
                  조문 원문 보기
                </a>
              </>
            )}
          </p>
          {r.request && (
            <div className="mt-4">
              <h3 className="mb-2 text-body-sm font-semibold text-zinc-700">사장님께 이렇게 말해 보세요</h3>
              <CopyMessage message={r.request} compact />
            </div>
          )}
          {r.missing && r.missing.length > 0 && canAddPhoto && onAddPhoto && (
            <SecondaryButton size="sm" className="mt-3" onClick={onAddPhoto}>
              다른 장에 있나요? 사진 추가
            </SecondaryButton>
          )}
        </div>
      )}
    </div>
  );
}
