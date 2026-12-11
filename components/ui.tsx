"use client";

import { ArrowRight, Check, ChevronLeft, CircleAlert, Copy } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PRIMARY_DISABLED, PRIMARY_FILL } from "./button-styles";
import { stepCaption, stepSpoken, type FlowStep } from "./flow-steps";
import { Mascot, preloadMascot } from "./landing/Mascot";

// AI를 기다리는 화면(WorkingScreen)의 문서 든 강아지 폭(w-36). 미리 받는 것(useHideWhileWorking)과 그리는 것이 같은 파일이어야 한다
const WORKING_ART_SIZES = "144px";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  size?: "md" | "sm"; // md: 화면 하단 큰 버튼(56px), sm: 카드 안 버튼(44px)
};

const BUTTON_SIZE = {
  md: "min-h-14 squircle-2xl px-4 py-3 text-headline",
  sm: "min-h-11 squircle-xl px-4 py-2 text-body-sm font-semibold",
};

// 파란 주 버튼. 아래 두께가 있어 누르면 내려앉는다(PRIMARY_FILL, 랜딩 "내 계약서"와 같은 모양). 꺼지면 두께 없는 회색.
// arrow: 다음 단계로 넘어가는 버튼. 마우스를 올리면 화살표가 앞으로 나간다(터치 기기에서는 hover가 없다)
export function PrimaryButton({
  className = "",
  size = "md",
  arrow = false,
  children,
  ...props
}: ButtonProps & { arrow?: boolean }) {
  return (
    <button
      data-press
      className={`group flex w-full items-center justify-center gap-1 text-center ${PRIMARY_FILL} ${PRIMARY_DISABLED} ${BUTTON_SIZE[size]} ${className}`}
      {...props}
    >
      {children}
      {arrow && (
        <ArrowRight
          aria-hidden
          className="size-5 shrink-0 transition-transform duration-200 ease-out group-enabled:group-hover:translate-x-1"
        />
      )}
    </button>
  );
}

export function SecondaryButton({ className = "", size = "md", ...props }: ButtonProps) {
  return (
    <button
      data-press
      className={`flex w-full items-center justify-center border border-zinc-200 bg-white [--press-color:rgb(36_87_197/0.16)] text-center text-zinc-800 transition active:scale-[0.98] active:bg-zinc-50 disabled:text-zinc-400 disabled:active:scale-100 ${BUTTON_SIZE[size]} ${className}`}
      {...props}
    />
  );
}

// 개인정보 가리기 경고 상자 (피그마 "05 계약서 1 사진 올리기"의 경고 줄). 근로계약서 점검 첫 화면과 사진 올리기 화면이 쓴다.
// 빨강은 "기준과 달라요"와 이 가리기 경고에만 쓴다(DESIGN.md 4장). 빨간 채운 원에 흰 느낌표, 빨간 굵은 글씨.
// lines: 문장(의미 묶음)마다 한 줄. 한 줄이 넘치면 그 줄 안에서 길이를 고르게 나눈다(text-balance)
export function MaskWarning({ lines, className = "" }: { lines: string[]; className?: string }) {
  return (
    <p className={`flex gap-2 rounded-xl bg-red-50 px-4 py-3 text-body-sm font-semibold text-red-700 ${className}`}>
      {/* 아이콘을 첫 줄 가운데에 맞춘다 (1lh = 한 줄 높이) */}
      <span className="flex h-[1lh] shrink-0 items-center">
        <CircleAlert aria-hidden className="size-5 fill-red-600 text-white" strokeWidth={2.25} />
      </span>
      <span>
        {lines.map((line) => (
          <span key={line} className="block text-balance">
            {line}
          </span>
        ))}
      </span>
    </p>
  );
}

// 가렸는지 확인받는 체크(사진을 붙인 뒤, 분석하기 바로 위). MaskWarning과 같은 빨간 상자에서 느낌표 자리에 체크박스를 둔다.
// 체크해야 분석하기가 켜진다. 상자 전체가 label이라 글자를 눌러도 체크된다(누르는 영역 44px 넘음).
export function MaskCheck({ lines, checked, onChange }: { lines: string[]; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer gap-2 rounded-xl bg-red-50 px-4 py-3 text-body-sm font-semibold text-red-700">
      <span className="flex h-[1lh] shrink-0 items-center">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-red-600" />
      </span>
      <span>
        {lines.map((line) => (
          <span key={line} className="block text-balance">
            {line}
          </span>
        ))}
      </span>
    </label>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="squircle-xl bg-red-50 px-4 py-3 text-body-sm text-red-700">
      {children}
    </p>
  );
}

// 사장님께 보낼 문장 + 복사 버튼 (F8, F10)
// compact: 결과 카드 안. 카드마다 파란 큰 버튼이 생기면 서로 경쟁해서, 연한 파란색 버튼으로 쓴다.
// 복사하면 버튼이 2초 동안 회색 "복사했어요"로 바뀌고 눌리지 않는다. 그 뒤에는 다시 복사할 수 있게 원래 버튼으로 돌아온다.
// 작은 체크 표시만으로는 복사된 것이 눈에 안 띄어서, 버튼 색과 글자를 함께 바꾼다.
const COPIED_MS = 2000;

// 복사 버튼의 동작. 모든 복사 버튼이 같이 쓴다(CopyMessage): 결과 카드, 상세, 계약서를 못 받았을 때의 요청 문장, 랜딩 문장 카드.
// copied: 아직 안 눌렀으면 null, 복사했으면 true(2초 뒤 null로 돌아온다), 복사가 안 됐으면 false.
// 무엇을 복사했는지도 같이 둔다: 복사한 뒤 글이 바뀌면(사장님께 말할 것의 거르기 칩을 누름) 바뀐 글은 아직 복사하지 않은 것이라 원래 버튼으로 돌아온다.
export function useCopy(message: string) {
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (result?.ok !== true) return;
    const timer = setTimeout(() => setResult(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [result]);

  const copied = result && result.message === message ? result.ok : null;
  const done = copied === true;

  async function copy() {
    if (done) return;
    try {
      // https가 아니면 clipboard가 없다
      await navigator.clipboard.writeText(message);
      setResult({ ok: true, message });
    } catch {
      setResult({ ok: false, message });
    }
  }

  return { copied, done, copy };
}

// 복사한 뒤 2초 동안의 색. 회색은 "지금은 누를 수 없음"을 뜻하지만 "복사했어요"는 읽혀야 하는 글자라, 꺼진 버튼의 zinc-400이 아니라 zinc-600을 쓴다(zinc-200 위에서 6:1).
// 바탕은 꺼진 주 버튼과 같은 zinc-200. 바로 위 문장 상자가 zinc-100이라 같은 색이면 상자가 하나 더 있는 것처럼 보인다
export const COPY_DONE_COLOR = "cursor-default bg-zinc-200 text-zinc-600";
// 카드 안 복사 버튼의 평소 색(연한 파랑)
export const COPY_SOFT_COLOR = "bg-blue-50 text-blue-700 [--press-color:rgb(36_87_197/0.16)] active:scale-[0.98] active:bg-blue-100";

// label: 버튼 이름(기본 "문장 복사하기"). collapsed: 문장 상자를 접어 두고 버튼만 보인다(사장님께 말할 것의 전체 문장 복사).
// 접어 둔 것은 복사가 안 되면 안내와 함께 글 상자를 펼쳐, 길게 눌러 직접 고를 수 있게 한다.
export function CopyMessage({
  message,
  compact = false,
  label = "문장 복사하기",
  collapsed = false,
}: {
  message: string;
  compact?: boolean;
  label?: string;
  collapsed?: boolean;
}) {
  const { copied, done, copy } = useCopy(message);

  // 버튼 위 간격은 문장 상자가 위에 있을 때만 둔다
  const gap = collapsed ? "" : compact ? "mt-2" : "mt-3";
  const size = compact ? `${gap} min-h-11 squircle-xl px-4 py-2 text-body-sm font-semibold` : `${gap} ${BUTTON_SIZE.md}`;
  // 기본형(카드 밖)은 화면의 주된 행동이라 파란 주 버튼과 같은 모양이다. 복사하면 두께가 사라진 회색이 된다
  const color = done
    ? `${COPY_DONE_COLOR} transition duration-200 ease-out`
    : compact
      ? `${COPY_SOFT_COLOR} transition duration-200 ease-out`
      : PRIMARY_FILL;
  // 이어 붙인 글은 줄바꿈이 있다(pre-line). 한 줄짜리 문장은 달라지지 않는다
  const box = `squircle-xl bg-zinc-100 text-body whitespace-pre-line text-zinc-800 ${compact ? "p-3" : "p-4"}`;

  return (
    <div>
      {!collapsed && <blockquote className={box}>{message}</blockquote>}
      {/* disabled 대신 aria-disabled: 버튼에 둔 초점이 사라지지 않고, 바뀐 글자를 화면 낭독기가 읽는다. 누름 빛(PressGlow)도 aria-disabled면 꺼진다 */}
      <button
        data-press
        onClick={copy}
        aria-disabled={done}
        className={`flex w-full items-center justify-center text-center ${size} ${color}`}
      >
        <span aria-live="polite" className="flex items-center justify-center gap-2">
          {done ? (
            <>
              {/* 체크 표시가 톡 튀어나온다. 저장 카드의 "저장했어요"와 같은 20px */}
              <Check aria-hidden className="size-5 shrink-0 animate-pop" strokeWidth={2.5} />
              복사했어요
            </>
          ) : (
            <>
              {/* 무엇을 하는 버튼인지 글자보다 먼저 보이게 복사 아이콘(16px)을 둔다. 모든 복사 버튼이 같다 (DESIGN.md 5장) */}
              <Copy aria-hidden className="size-4 shrink-0" />
              {label}
            </>
          )}
        </span>
      </button>
      {copied === false &&
        (collapsed ? (
          <>
            <p role="alert" className="mt-2 text-center text-body-sm text-zinc-500">
              복사가 안 됐어요. 아래 글을 길게 눌러 복사해 주세요.
            </p>
            {/* 한 번 눌러 글 전체가 골라지게 한다(select-all) */}
            <blockquote className={`mt-2 select-all ${box}`}>{message}</blockquote>
          </>
        ) : (
          <p className="mt-2 text-center text-body-sm text-zinc-500">복사가 안 됐어요. 문장을 길게 눌러 복사해 주세요.</p>
        ))}
    </div>
  );
}

// WorkingScreen이 떠 있는 동안에는 그 아래 화면을 감춘다(바깥 요소에 className={working ? "hidden" : …}).
// 덮기만 하면 아래 화면이 그대로 스크롤되고, 덮개가 못 덮는 틈(아이폰 Safari의 아래 막대 자리, 끝에서 튕길 때)으로
// 꺼진 회색 버튼이 비쳤다. 감추면 스크롤이 맨 위로 가므로, 일을 시작할 때 자리를 기억해 두었다가(돌려준 함수를 부른다)
// 실패해서 아래 화면이 다시 보이면 보던 자리로 돌려놓는다. 성공하면 다음 화면으로 넘어가서 돌려놓지 않는다.
// WorkingScreen을 띄우는 화면은 모두 이 훅을 쓰므로, 덮개의 강아지 그림도 여기서 미리 받아 둔다(누른 순간 빈 화면이 보이지 않게).
export function useHideWhileWorking(working: boolean) {
  preloadMascot("document", WORKING_ART_SIZES);
  const saved = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (working || saved.current == null) return;
    window.scrollTo(0, saved.current);
    saved.current = null;
  }, [working]);
  return () => {
    saved.current = window.scrollY;
  };
}

// AI가 일하는 동안 보여주는 전체 화면. 경과 시간에 따라 문구가 넘어가고, 진행 막대는 90%까지 천천히 찬다.
// 실제 진행률이 아니라 기다림을 덜 지루하게 하는 장치라서 100%는 응답이 왔을 때만 된다(화면이 바뀜).
export function WorkingScreen({
  title,
  steps,
  expectedSeconds,
  note,
}: {
  title: string;
  steps: { at: number; text: string }[]; // at: 이 문구가 나오는 시각(초)
  expectedSeconds: number;
  note?: string; // 진행 막대 아래 고정 안내 (예: 최대 걸리는 시간)
}) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setElapsed((Date.now() - started) / 1000), 200);
    return () => clearInterval(timer);
  }, []);

  const current = [...steps].reverse().find((s) => elapsed >= s.at) ?? steps[0];
  const progress = 90 * (1 - Math.exp((-2.2 * elapsed) / expectedSeconds));

  // body에 바로 띄운다: 이 덮개를 부른 화면은 덮개가 떠 있는 동안 자기를 감추므로(useHideWhileWorking), 그 안에 두면 덮개도 같이 감춰진다.
  // 일하는 중에만 그려지고(처음 그릴 때는 없다) 서버에서는 그리지 않아서 document를 바로 써도 된다.
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex animate-screen-in flex-col items-center justify-center bg-white px-8"
    >
      {/* 문서를 든 강아지가 문서를 읽는다: 고개가 줄을 따라 왼쪽에서 오른쪽으로 기울고(animate-read),
          파란 표시가 문서의 첫째 줄, 둘째 줄을 차례로 따라간다(animate-read-line-*). 둘 다 3초에 한 번 돈다.
          표시의 자리는 그림(406×427) 속 줄의 자리다: 왼쪽 28%, 폭 37%, 높이 77.5%·86%.
          동작 줄이기를 켜면 강아지는 가만히 있고 표시는 그리지 않는다 */}
      <div className="relative w-36 origin-bottom motion-safe:animate-read">
        <Mascot name="document" eager sizes={WORKING_ART_SIZES} className="w-36" />
        {[
          ["top-[77.5%]", "motion-safe:animate-read-line-1"],
          ["top-[86%]", "motion-safe:animate-read-line-2"],
        ].map(([top, animation]) => (
          <span
            key={top}
            aria-hidden
            className={`absolute left-[28.3%] h-[2.4%] w-[37.4%] origin-left scale-x-0 rounded-full bg-blue-700 motion-reduce:hidden ${top} ${animation}`}
          />
        ))}
      </div>
      <p className="mt-10 text-title2 text-zinc-900">{title}</p>
      {/* 문구가 바뀌어도 높이가 흔들리지 않게 한 줄 높이를 잡아 둔다. 고정 높이가 아니라 행간을 늘리면 같이 커진다 */}
      <p key={current.text} className="mt-2 min-h-[1lh] animate-screen-in text-center text-body text-zinc-500">
        {current.text}
      </p>
      <div className="mt-8 h-1.5 w-full max-w-60 overflow-hidden rounded-full bg-zinc-100">
        <div className="h-full rounded-full bg-blue-600 transition-[width] duration-200" style={{ width: `${progress}%` }} />
      </div>
      {note && <p className="mt-4 text-center text-body-sm text-zinc-500">{note}</p>}
    </div>,
    document.body,
  );
}

// F9: 모든 결과 화면 하단에 항상 노출. note: 점검 기준이 언제 것인지 같은 한 줄 (결과 화면만)
export function Disclaimer({ note }: { note?: ReactNode }) {
  return (
    <div className="mt-8 border-t border-zinc-200 pt-4 text-caption text-zinc-500">
      {note && <p className="mb-1">{note}</p>}
      <p>
        참고용 점검이며 법률 판단이 아니에요. 정확한 확인은 고용노동부 고객상담센터(국번 없이{" "}
        {/* 휴대폰에서 누르면 전화 앱이 열린다 */}
        <a href="tel:1350" className="underline underline-offset-2">
          1350
        </a>
        )에 문의해 주세요.{" "}
        <a href="/privacy" target="_blank" className="underline underline-offset-2">
          개인정보처리방침
        </a>
      </p>
    </div>
  );
}

// 뒤로 버튼은 아이콘(24px)은 그대로 두고 누르는 영역만 44px. 음수 여백으로 제목 줄 높이(28px)를 넘지 않게 한다.
// backHref: 앱 밖 페이지(/my 등)에서 버튼 대신 링크로 돌아갈 곳
// step: 점검 흐름의 몇 단계인지. 주면 제목 줄 아래에 단계 막대를 그린다(StepBar). 흐름이 넘긴다(flow-steps.ts)
// children: 제목 바로 아래(8px)에 붙일 것. 예: 사장님께 말할 것 상세의 상태 배지와 출처 칩
// titleAs: 머리줄 글자의 태그. 보통은 화면 제목(h1). 소식 상세처럼 머리줄에 카테고리를 적고 화면 제목(h1)이 아래에 따로 있으면 "p"
export function ScreenHeader({
  title,
  onBack,
  backHref,
  step,
  children,
  titleAs = "h1",
}: {
  title: string;
  onBack?: () => void;
  backHref?: string;
  step?: FlowStep;
  children?: ReactNode;
  titleAs?: "h1" | "p";
}) {
  const Title = titleAs;
  const backClass =
    "-my-2 -ml-3 flex size-11 shrink-0 items-center justify-center rounded-xl text-zinc-600 active:bg-zinc-100";
  return (
    <header className="mb-6">
      <div className="flex items-center gap-1">
        {onBack && (
          <button onClick={onBack} aria-label="뒤로" className={backClass}>
            <ChevronLeft aria-hidden className="size-6" />
          </button>
        )}
        {!onBack && backHref && (
          <Link href={backHref} aria-label="뒤로" className={backClass}>
            <ChevronLeft aria-hidden className="size-6" />
          </Link>
        )}
        <Title className="text-title2">{title}</Title>
      </div>
      {step && <StepBar step={step} />}
      {children && <div className="mt-2">{children}</div>}
    </header>
  );
}

// 단계 막대(시안 05~07, 09~11): 칸 셋, 지금 단계까지 파랑, 남은 칸 회색. 그 밑에 "2 / 3".
// 시안은 막대가 제목 위에 있지만, 이 앱의 머리줄은 ‹ 와 제목이 한 줄이라 그 아래에 둔다(제목 위에 작은 라벨을 달지 않는다, DESIGN.md 6장).
// 누를 수 없다(4px라 누르는 영역이 안 되고, 앞 단계로는 ‹ 로 간다). 단계가 바뀌면 화면 전체가 올라오므로 따로 움직이지 않는다.
// 낭독기는 막대 대신 "3단계 중 2단계"를 읽는다.
function StepBar({ step }: { step: FlowStep }) {
  return (
    <div className="mt-4">
      <div aria-hidden className="flex gap-1">
        {Array.from({ length: step.of }, (_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i < step.at ? "bg-blue-600" : "bg-zinc-200"}`} />
        ))}
      </div>
      <p className="mt-2 text-caption font-semibold text-zinc-500 tabular-nums">
        <span aria-hidden>{stepCaption(step)}</span>
        <span className="sr-only">{stepSpoken(step)}</span>
      </p>
    </div>
  );
}
