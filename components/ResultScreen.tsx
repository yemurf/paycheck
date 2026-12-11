"use client";

import { ChevronDown, FileSearch, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { CheckResult, RuleResult, Status } from "@/rules";
import { formatWon } from "@/rules/helpers";
import { useAuth } from "./AuthArea";
import { RULE_ICON } from "./rule-icons";
import type { ReactNode } from "react";
import { CallConsult } from "./CallConsult";
import { CountUp } from "./CountUp";
import type { FlowStep } from "./flow-steps";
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
  step?: FlowStep; // 점검 흐름의 몇 단계인지. 흐름이 넘기고, 단계가 없는 흐름(계약 내용 고치기)은 주지 않는다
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
  step,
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
      <ScreenHeader title="점검 결과" onBack={onEdit} step={step} />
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
        (checks > 0 || saveInput) && (
          <div className="mt-8 space-y-4">
            {/* "확인이 필요해요"는 앱이 판정하지 못해 사용자가 직접 확인해야 하는 항목이라, 어디에 물어보는지 알려 준다.
                샘플 계약서의 결과에는 띄우지 않는다(내 계약서가 아니다) */}
            {checks > 0 && <CallConsult title="확인이 필요한 항목은 물어볼 수 있어요" />}
            {saveInput && <SaveCard input={saveInput} />}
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

// 샘플 체험 결과 아래의 안내 카드. 샘플을 다 본 사람에게 다음에 할 일 하나(내 계약서 점검)를 제목과 버튼으로 말한다.
// 저장·급여명세서 대조(로그인 뒤 기능)는 샘플에서 보이지 않아서, "점검 결과를 저장해 두면" 되는 일로 그 아래에 적는다.
// 제목을 "로그인하면 …"으로 쓰지 않는다: 버튼은 로그인이 아니라 점검을 시작하고, 로그인은 저장할 때 한 번 나온다.
// 여기서 바로 로그인시키지 않는다: 저장한 계약서가 없으면 로그인해도 대조할 것이 없고, 점검은 로그인 없이 된다.
// 흰 바탕에 테두리 색만 넣으면 위의 결과 카드(빨강·노랑 테두리)와 같은 종류로 읽혀서, 안내 상자처럼 연한 파랑으로 채운다.
function OwnContractCard({ onStart }: { onStart: () => void }) {
  const auth = useAuth();
  const loggedIn = auth.status === "ready" && auth.user != null;

  return (
    <section className="squircle-3xl bg-blue-50 p-4">
      <h2 className="text-headline">이제 내 계약서를 확인해 보세요</h2>
      <p className="mt-1 text-body text-zinc-700">
        지금 본 것은 샘플 계약서의 결과예요. 내 계약서 사진을 올리면 같은 항목을 점검해 드려요.
      </p>
      <p className="mt-4 text-body-sm font-semibold text-zinc-700">점검 결과를 저장해 두면</p>
      {/* 아이콘은 버튼에만 둔다. 목록은 점으로만 구분한다 */}
      <ul className="mt-2 list-disc space-y-1 pl-5 text-body-sm text-zinc-700 marker:text-zinc-400">
        <li>결과를 언제든 다시 봐요</li>
        <li>
          {/* 괄호 안에서 줄이 바뀌지 않게 묶는다 */}
          급여명세서를 받을 때마다 급여·주휴수당·<span className="whitespace-nowrap">뗀 돈(세금·보험료)이</span> 계약서대로인지
          대조해요
        </li>
      </ul>
      {/* 로그인은 저장할 때만 필요하다는 것. 이미 로그인했으면 할 말이 없다. 연한 파랑 위에서는 zinc-500이 4.3:1이라 zinc-600을 쓴다 */}
      {!loggedIn && (
        <p className="mt-3 text-body-sm text-zinc-600">점검은 로그인 없이 되고, 저장할 때만 카카오나 구글로 로그인해요.</p>
      )}
      <div className="mt-4">
        {/* 화살표 대신 문서 돋보기 아이콘을 글자 앞에 둔다(서류를 살펴본다는 뜻).
            버튼의 gap-1(4px)에 4px를 더해 아이콘과 글자 사이를 8px로 맞춘다 */}
        <PrimaryButton size="sm" onClick={onStart}>
          <FileSearch aria-hidden className="mr-1 size-4 shrink-0" />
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
