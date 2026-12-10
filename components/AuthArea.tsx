"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

// 로그인 영역(카카오, 구글). 로그인은 선택 기능이라, 이 영역이 없어도 점검 흐름은 그대로 돌아간다.
// 서버: GET /api/auth/me(로그인 여부), GET /api/auth/kakao/login?next=(카카오로 이동),
// GET /api/auth/google/login?next=(구글로 이동), POST /api/auth/logout

export type User = { id: string; name: string | null };
export type AuthState = { status: "loading" } | { status: "ready"; user: User | null };

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: { user?: User | null } } | null) => {
        if (alive) setState({ status: "ready", user: json?.data?.user ?? null });
      })
      // 로그인 여부를 못 불러와도 점검은 써야 하니, 로그인 전 화면으로 둔다
      .catch(() => {
        if (alive) setState({ status: "ready", user: null });
      });
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

// 카카오 로그인 디자인 가이드: 배경 #FEE500, 심볼 #000000, 레이블 #000000 85%, 모서리 12px,
// 레이블 높이는 버튼 높이의 1/3 이하(44px 버튼에 15px 글씨), OS 기본 서체, 심볼 모양·비율·색 변경 금지.
// 카카오 화면으로 이동해야 하므로 fetch가 아니라 일반 링크로 연다.
// onBeforeLeave: 카카오로 떠나기 직전에 할 일 (예: 저장할 결과를 잠시 맡겨 두기)
export function KakaoLoginButton({ next, onBeforeLeave }: { next: string; onBeforeLeave?: () => void }) {
  return (
    <a
      href={`/api/auth/kakao/login?next=${encodeURIComponent(next)}`}
      onClick={onBeforeLeave}
      className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[12px] bg-[#FEE500] px-4 font-[system-ui,-apple-system,BlinkMacSystemFont,Roboto,sans-serif] text-[15px] leading-none font-semibold text-black/85 transition active:brightness-95"
    >
      <KakaoSymbol />
      카카오 로그인
    </a>
  );
}

// 카카오 말풍선 심볼 (카카오 로그인 버튼 리소스의 모양 그대로)
function KakaoSymbol() {
  return (
    <svg aria-hidden viewBox="0 0 18 18" className="size-[18px] shrink-0">
      <path
        fill="#000000"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M9 0.6C4.029 0.6 0 3.713 0 7.552c0 2.388 1.558 4.493 3.932 5.745l-0.999 3.648c-0.088 0.322 0.28 0.579 0.563 0.392l4.377-2.888c0.37 0.035 0.745 0.055 1.127 0.055 4.97 0 9-3.113 9-6.952C18 3.713 13.97 0.6 9 0.6"
      />
    </svg>
  );
}

// 구글 로그인 브랜드 가이드(Sign in with Google, 밝은 테마): 배경 #FFFFFF, 테두리 #747775 1px, 글자 #1F1F1F,
// 4색 G 로고는 모양·색을 바꾸지 않는다, 로고와 글자 사이 10px. 문구는 가이드의 한국어 "Google 계정으로 로그인".
// 높이·모서리·글자 크기는 바로 옆 카카오 버튼에 맞춘다(44px, 12px, 15px).
export function GoogleLoginButton({ next, onBeforeLeave }: { next: string; onBeforeLeave?: () => void }) {
  return (
    <a
      href={`/api/auth/google/login?next=${encodeURIComponent(next)}`}
      onClick={onBeforeLeave}
      className="inline-flex h-11 shrink-0 items-center justify-center gap-2.5 rounded-[12px] border border-[#747775] bg-white px-4 font-[Roboto,system-ui,-apple-system,BlinkMacSystemFont,sans-serif] text-[15px] leading-none font-medium text-[#1F1F1F] transition active:bg-[#F2F2F2]"
    >
      <GoogleLogo />
      Google 계정으로 로그인
    </a>
  );
}

// 구글 4색 G 로고 (Google Identity 버튼 리소스의 모양 그대로)
function GoogleLogo() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-[18px] shrink-0">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

// 로그인 버튼 두 개(카카오, 구글)를 위아래로 같은 폭으로 둔다. 로그인이 필요한 카드·화면에서는 이것을 쓴다.
// 나란히 두면 휴대폰 폭에서 줄이 바뀌어 버튼 폭이 들쭉날쭉해진다. 카카오를 위에 둔다(지금까지 쓰던 사람이 많다).
// onBeforeLeave: 로그인하러 떠나기 직전에 할 일 (예: 저장할 결과를 잠시 맡겨 두기)
export function LoginButtons({ next, onBeforeLeave }: { next: string; onBeforeLeave?: () => void }) {
  return (
    <div className="grid gap-2 [&>a]:w-full">
      <KakaoLoginButton next={next} onBeforeLeave={onBeforeLeave} />
      <GoogleLoginButton next={next} onBeforeLeave={onBeforeLeave} />
    </div>
  );
}

// 로그아웃은 GET이 막혀 있어서 form POST로 보낸다. 서버가 쿠키를 지우고 첫 화면(/)으로 보낸다.
function LogoutButton() {
  return (
    <form method="post" action="/api/auth/logout" className="shrink-0">
      <button
        type="submit"
        className="inline-flex min-h-11 items-center px-2 text-body-sm text-zinc-500 underline underline-offset-2 active:text-zinc-700"
      >
        로그아웃
      </button>
    </form>
  );
}

// 랜딩 헤더와 홈 헤더(로그인 전)에서 쓰는 로그인 버튼 (DESIGN.md 7장의 예외). 카카오·구글 공식 버튼 대신 연파랑 "로그인"으로 둔다.
// 누르면 카카오·구글 중 고르는 로그인 화면(/login)으로 간다. 로그인 뒤 이 자리에 오는 "홈" 버튼과
// 같은 모양(44px, 12px 모서리)이다. 로그인을 마치면 홈(/home)으로 간다(app/login/page.tsx).
export function LandingLoginButton() {
  return (
    <Link
      href="/login"
      data-press
      className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-blue-50 [--press-color:rgb(36_87_197/0.16)] px-4 text-body-sm font-semibold text-blue-700 transition hover:bg-blue-100 active:bg-blue-100 motion-safe:active:scale-[0.98]"
    >
      로그인
    </Link>
  );
}

// header: 헤더 오른쪽. inline: /my 아래쪽(눈에 덜 띄게, 가운데 정렬). 로그인 전에는 둘 다 LoginButtons(카카오, 구글)
// landing: 랜딩 헤더 오른쪽. 로그인 전에는 연파랑 "로그인"(LandingLoginButton), 로그인 뒤에는 header와 같다.
// showMyLink: 로그인 후 '홈'(/home) 링크. /my 화면 안에서는 끈다(하단 탭이 있다).
export function AuthArea({
  next,
  variant,
  showMyLink = true,
}: {
  next: string;
  variant: "header" | "inline" | "landing";
  showMyLink?: boolean;
}) {
  const auth = useAuth();
  const align = variant === "inline" ? "justify-center" : "justify-end";

  // inline에서는 로그인이 필수처럼 보이지 않게 버튼 위에 안내를 붙인다.
  // 로그인이 필요한 기능(결과 저장, 급여명세서 대조)이 있으니 "안 해도 다 된다"고 쓰지 않는다
  const hint = variant === "inline" && (
    <p className="mb-2 text-center text-caption text-zinc-500">
      계약서 점검은 로그인 없이 돼요. 결과 저장과 급여명세서 대조에만 로그인이 필요해요.
    </p>
  );

  // 불러오는 동안은 로그인 전 화면과 같은 크기로 자리만 잡아 둔다 (화면이 덜컥 움직이지 않게)
  if (auth.status === "loading") {
    return (
      <div aria-hidden className="invisible">
        {hint}
        {variant === "landing" ? (
          <div className={`flex h-11 ${align}`}>
            <span className="w-[72px]" />
          </div>
        ) : (
          // LoginButtons 높이: 버튼 44px 두 개 + 사이 8px
          <div className="h-24" />
        )}
      </div>
    );
  }

  if (!auth.user) {
    return (
      <div>
        {hint}
        {variant === "landing" ? (
          <div className={`flex h-11 ${align}`}>
            <LandingLoginButton />
          </div>
        ) : (
          <LoginButtons next={next} />
        )}
      </div>
    );
  }

  const name = auth.user.name;
  return (
    <div className={`flex min-h-11 min-w-0 items-center gap-1 ${align}`}>
      {/* 닉네임이 길면 닉네임만 말줄임하고 '님'은 남긴다 */}
      <span className="flex min-w-0 text-body-sm font-semibold text-zinc-700">
        {name ? (
          <>
            <span className="truncate">{name}</span>
            <span className="shrink-0">님</span>
            {variant === "inline" && <span className="shrink-0 font-normal text-zinc-500">으로 로그인했어요</span>}
          </>
        ) : (
          "로그인됨"
        )}
      </span>
      {showMyLink && (
        // 파란 글자만 있으면 버튼으로 안 보여서 연한 파랑 버튼으로 둔다(결과 카드의 "문장 복사하기"와 같은 색).
        // 높이와 모서리는 로그인 전에 이 자리에 있는 카카오 로그인 버튼과 같다(44px, 12px). 이름과는 4px 더 띄운다(ml-1).
        <Link
          href="/home"
          data-press
          className="ml-1 inline-flex min-h-11 shrink-0 items-center rounded-xl bg-blue-50 [--press-color:rgb(36_87_197/0.16)] px-3 text-body-sm font-semibold text-blue-700 transition hover:bg-blue-100 active:scale-[0.98] active:bg-blue-100"
        >
          홈
        </Link>
      )}
      <LogoutButton />
    </div>
  );
}

const LOGIN_MESSAGE: Record<string, string> = {
  failed: "로그인을 하지 못했어요. 잠시 후 다시 시도해 주세요.",
  cancelled: "로그인을 취소했어요.",
  // 탈퇴한 뒤 첫 화면으로 올 때 (MyContracts). still-linked: 결과는 지웠지만 카카오 연결은 끊지 못했을 때.
  // google: 구글은 우리가 연결을 끊을 수 없어서(app/api/auth/withdraw) 직접 끊는 곳을 알린다
  withdrawn: "탈퇴했어요. 저장한 결과를 모두 지웠어요.",
  "withdrawn-still-linked":
    "탈퇴했어요. 저장한 결과를 모두 지웠어요. 카카오 연결은 끊지 못했어요. 카카오톡 설정 → 카카오계정 → 연결된 서비스 관리에서 끊어 주세요.",
  "withdrawn-google":
    "탈퇴했어요. 저장한 결과를 모두 지웠어요. 구글 계정과의 연결은 Google 계정 → 보안 → 서드 파티 앱 및 서비스에서 끊을 수 있어요.",
};

// 카카오·구글에서 돌아올 때 붙는 ?login=failed|cancelled 안내, 탈퇴 뒤의 ?login=withdrawn 안내. 4초 동안 보여주고 사라지며
// (읽을 것이 많은 긴 안내는 10초), 새로고침해도 다시 뜨지 않게 주소에서 login만 지운다(다른 파라미터와 #은 그대로).
// onFailed: 로그인이 실패·취소됐을 때 할 일 (예: 맡겨 둔 저장 내용 지우기). 주소를 지우기 전에 부른다.
export function LoginNotice({ onFailed }: { onFailed?: () => void } = {}) {
  const [message, setMessage] = useState<string | null>(null);

  // 주소를 읽고 바로 지운다. 개발 모드에서 effect가 두 번 돌면 두 번째에는 login이 없으니,
  // 안내를 띄우는 타이머는 취소하지 않는다(취소하면 안내가 영영 안 뜬다).
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("login")) return;
    const value = url.searchParams.get("login") ?? "";
    const text = LOGIN_MESSAGE[value];
    if (value === "failed" || value === "cancelled") onFailed?.();
    url.searchParams.delete("login");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    if (text) setTimeout(() => setMessage(text), 0);
    // 처음 한 번만 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!message) return;
    const hide = setTimeout(() => setMessage(null), message.length > 40 ? 10_000 : 4000);
    return () => clearTimeout(hide);
  }, [message]);

  if (!message) return null;
  return (
    <p
      role="status"
      className="fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-50 mx-auto max-w-sm animate-screen-in squircle-xl bg-zinc-900 px-4 py-3 text-center text-body-sm text-white shadow-lg"
    >
      {message}
    </p>
  );
}
