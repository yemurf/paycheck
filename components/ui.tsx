"use client";

import { ArrowRight, Check, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  size?: "md" | "sm"; // md: 화면 하단 큰 버튼(56px), sm: 카드 안 버튼(44px)
};

const BUTTON_SIZE = {
  md: "min-h-14 squircle-2xl px-4 py-3 text-headline",
  sm: "min-h-11 squircle-xl px-4 py-2 text-body-sm font-semibold",
};

// arrow: 다음 단계로 넘어가는 버튼. 마우스를 올리면 살짝 떠오르고 화살표가 앞으로 나간다(터치 기기에서는 hover가 없다)
// lift: 화살표 없이 떠오르기만 한다(글자 앞에 아이콘을 둔 버튼)
export function PrimaryButton({
  className = "",
  size = "md",
  arrow = false,
  lift = false,
  children,
  ...props
}: ButtonProps & { arrow?: boolean; lift?: boolean }) {
  return (
    <button
      data-press
      className={`group flex w-full items-center justify-center gap-1 bg-blue-600 text-center text-white shadow-sm shadow-blue-600/20 transition duration-200 ease-out active:scale-[0.98] active:bg-blue-700 disabled:bg-zinc-200 disabled:text-zinc-400 disabled:shadow-none disabled:active:scale-100 ${BUTTON_SIZE[size]} ${
        arrow || lift ? "enabled:hover:-translate-y-0.5 enabled:hover:bg-blue-700 enabled:hover:shadow-lg enabled:hover:shadow-blue-600/30" : ""
      } ${className}`}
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

// 복사 버튼의 동작. 모든 복사 버튼이 같이 쓴다: 결과 카드, 계약서를 못 받았을 때의 요청 문장, 랜딩 문장 카드(MockCopyButton).
// copied: 아직 안 눌렀으면 null, 복사했으면 true(2초 뒤 null로 돌아온다), 복사가 안 됐으면 false.
export function useCopy(message: string) {
  const [copied, setCopied] = useState<boolean | null>(null);

  useEffect(() => {
    if (copied !== true) return;
    const timer = setTimeout(() => setCopied(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const done = copied === true;

  async function copy() {
    if (done) return;
    try {
      // https가 아니면 clipboard가 없다
      await navigator.clipboard.writeText(message);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return { copied, done, copy };
}

// 복사한 뒤 2초 동안의 색. 회색은 "지금은 누를 수 없음"을 뜻하지만 "복사했어요"는 읽혀야 하는 글자라, 꺼진 버튼의 zinc-400이 아니라 zinc-600을 쓴다(zinc-200 위에서 6:1).
// 바탕은 꺼진 주 버튼과 같은 zinc-200. 바로 위 문장 상자가 zinc-100이라 같은 색이면 상자가 하나 더 있는 것처럼 보인다
export const COPY_DONE_COLOR = "cursor-default bg-zinc-200 text-zinc-600";
// 카드 안 복사 버튼의 평소 색(연한 파랑)
export const COPY_SOFT_COLOR = "bg-blue-50 text-blue-700 [--press-color:rgb(36_87_197/0.16)] active:scale-[0.98] active:bg-blue-100";

export function CopyMessage({ message, compact = false }: { message: string; compact?: boolean }) {
  const { copied, done, copy } = useCopy(message);

  const size = compact ? "mt-2 min-h-11 squircle-xl px-4 py-2 text-body-sm font-semibold" : `mt-3 ${BUTTON_SIZE.md}`;
  const color = done
    ? COPY_DONE_COLOR
    : compact
      ? COPY_SOFT_COLOR
      : "bg-blue-600 text-white shadow-sm shadow-blue-600/20 active:scale-[0.98] active:bg-blue-700";

  return (
    <div>
      <blockquote className={`squircle-xl bg-zinc-100 text-body text-zinc-800 ${compact ? "p-3" : "p-4"}`}>
        {message}
      </blockquote>
      {/* disabled 대신 aria-disabled: 버튼에 둔 초점이 사라지지 않고, 바뀐 글자를 화면 낭독기가 읽는다. 누름 빛(PressGlow)도 aria-disabled면 꺼진다 */}
      <button
        data-press
        onClick={copy}
        aria-disabled={done}
        className={`flex w-full items-center justify-center text-center transition duration-200 ease-out ${size} ${color}`}
      >
        <span aria-live="polite" className="flex items-center justify-center gap-2">
          {done ? (
            <>
              {/* 체크 표시가 톡 튀어나온다. 저장 카드의 "저장했어요"와 같은 20px */}
              <Check aria-hidden className="size-5 shrink-0 animate-pop" strokeWidth={2.5} />
              복사했어요
            </>
          ) : (
            "문장 복사하기"
          )}
        </span>
      </button>
      {copied === false && (
        <p className="mt-2 text-center text-body-sm text-zinc-500">복사가 안 됐어요. 문장을 길게 눌러 복사해 주세요.</p>
      )}
    </div>
  );
}

// WorkingScreen이 떠 있는 동안에는 그 아래 화면을 감춘다(바깥 요소에 className={working ? "hidden" : …}).
// 덮기만 하면 아래 화면이 그대로 스크롤되고, 덮개가 못 덮는 틈(아이폰 Safari의 아래 막대 자리, 끝에서 튕길 때)으로
// 꺼진 회색 버튼이 비쳤다. 감추면 스크롤이 맨 위로 가므로, 일을 시작할 때 자리를 기억해 두었다가(돌려준 함수를 부른다)
// 실패해서 아래 화면이 다시 보이면 보던 자리로 돌려놓는다. 성공하면 다음 화면으로 넘어가서 돌려놓지 않는다.
export function useHideWhileWorking(working: boolean) {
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
      <div className="relative animate-float drop-shadow-[0_12px_20px_rgba(36,87,197,0.25)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- 정적 아이콘 */}
        <img src="/brand/paycheck-symbol.svg" alt="" width={96} height={96} className="squircle-mask" />
        <div className="absolute inset-x-3 h-1 animate-scan rounded-full bg-white/80 shadow-[0_0_12px_4px_rgba(255,255,255,0.7)]" />
      </div>
      <p className="mt-12 text-title2 text-zinc-900">{title}</p>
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
// children: 제목 바로 아래(8px)에 붙일 것. 예: 사장님께 말할 것 상세의 상태 배지와 출처 칩
export function ScreenHeader({
  title,
  onBack,
  backHref,
  children,
}: {
  title: string;
  onBack?: () => void;
  backHref?: string;
  children?: ReactNode;
}) {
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
        <h1 className="text-title2">{title}</h1>
      </div>
      {children && <div className="mt-2">{children}</div>}
    </header>
  );
}
