# 랜딩 재구성 계획

`app/page.tsx`를 새 시안(`landing.html`, `landing-desktop.png`, `landing-mobile.png`)대로 다시 짜는 계획이다. 이 문서는 계획만 담고, 코드는 아직 고치지 않았다.

- 작성: 2026-12-09
- 브랜치: `worktree-landing-mascot` (worktree `.claude/worktrees/landing-mascot`, `origin/main` `b701dc6`에서 시작. 로컬 main `4728cc7`을 포함한다)
- 기준: `DESIGN.md`가 먼저, 시안 HTML은 모양 참고. 시안 CSS는 옮기지 않고 `app/globals.css` 토큰으로 다시 짠다.
- 어제(12/8) 옛 시안으로 쓴 계획이 `worktree-landing-redesign`에 남아 있다. 그 계획은 쓰지 않는다(4절 끝).

## 0. 먼저 확인해 주세요

요청에서 "계획 단계에서 알려 달라"고 한 것부터 적는다.

| 항목 | 결과 |
|---|---|
| globals.css에 새 토큰이 필요한가 | **필요 없다.** 시안의 13px(`--text-footnote`)는 토큰에 없어서 12px(`text-caption`)나 14px(`text-body-sm`)로 나눠 쓴다(2절). 색·모서리·움직임도 있는 토큰으로 된다 |
| "조문 원문 보기" 링크 | **있다.** 실제 결과 카드(`components/ResultScreen.tsx`)가 수습 감액에 쓰는 주소 `/legal#R2`를 그대로 쓴다. 물어볼 것 없음 |
| `<AuthArea />`를 다른 페이지도 쓰는가 | `variant="header"`는 랜딩만, `variant="inline"`은 `/my`가 쓴다. 노란 `KakaoLoginButton`은 저장 카드·급여명세서·계약 고치기·`/my`·운영자 화면이 쓴다. 그래서 원본은 그대로 두고 **`variant="landing"`을 새로 더한다**(1절) |
| 푸터 GitHub 주소 | `git remote` 결과 `https://github.com/yemurf/paycheck` (지금 푸터와 같다) |

아래 여섯 가지는 시안·요청·실제 파일이 서로 달라서 정했다. 답이 없으면 **기본안**대로 한다.

| # | 무엇이 갈리나 | 기본안 | 다른 안 |
|---|---|---|---|
| 1 | **시안 파일 위치.** `docs/design/landing/`과 `public/images/mascot/`은 아직 없다. 시안과 마스코트는 저장소 맨 위에 추적되지 않은 채 있다(`landing.html`, `landing-desktop.png`, `landing-mobile.png`, `mascot/mascot-*.png`) | 작업 첫 단계에서 worktree의 `docs/design/landing/`(시안 3개)과 `public/images/mascot/`(6장, `mascot-wave.png` 등 지금 이름 그대로)로 **복사**한다. 원본은 그대로 둔다. 옛 시안 `landing-desktop.html`과 1.2MB 원본 `mascot.png`는 복사하지 않는다 | 예진 님이 직접 옮긴다 |
| 2 | **① 설명 문장의 사실 관계.** 시안은 "알바생 2명 중 1명은 **주휴수당을** 늦게 받거나 덜 받은 적이 있어요"인데, 조사의 48%는 급여 문제 전체다(주휴수당 등 수당은 그중 가장 많은 유형, 37.3%) | "알바생 2명 중 1명은 **급여를** 늦게 받거나 덜 받은 적이 있어요."로 쓴다(지금 랜딩의 말). 나머지 문장과 카드 문구는 시안 그대로 | 시안 문장 그대로 |
| 3 | **2단계 문구.** 시안은 "AI가 읽은 **시급**, 근무시간, 계약기간"인데 월급·일급 계약도 점검한다 | "AI가 읽은 **급여**, 근무시간, 계약기간을 보고 다른 곳만 고쳐요."(지금 랜딩의 말) | 시안 그대로 "시급" |
| 4 | **복사 버튼의 처음 모습.** PNG는 파란 "✓ 복사했어요"로 찍혀 있고, HTML은 "문장 복사하기"에서 누르면 회색 "복사했어요"다 | HTML·`DESIGN.md` 5장대로: 처음은 "문장 복사하기", 누르면 2초 동안 회색 "복사했어요" | 없음 |
| 5 | **가로 폭.** PNG는 내용 폭이 약 1120px인데, HTML은 `max-w-5xl + px-5`(1024px)라고 적혀 있다 | HTML과 지금 랜딩대로 `max-w-5xl px-5`. 1280px 캡처는 PNG보다 양옆 여백이 68px쯤 넓다 | `max-w-6xl`(1152px)로 PNG에 맞춘다 |
| 6 | **예시 숫자.** 10,320원·1,032원·30,960원은 2026년 최저시급 기준이다. 지금 랜딩의 최저시급 안내(해가 바뀌면 자동으로 바뀜)는 시안에서 빠진다 | 예시 숫자는 `rules/standards.ts`의 2026년 값에서 계산해 "2026년 예시"로 고정한다(10,320 × 10% = 1,032, 10,320 × 3시간 = 30,960). `lib/min-wage-notice.ts`는 쓰는 곳이 없어지지만 파일은 둔다 | 해마다 자동으로 바뀌게 한다(지금 안내처럼 하루 단위 캐시) |

## 1. 바꿀 파일과 새로 만들 컴포넌트

### 새로 만든다

| 파일 | 내용 | 종류 |
|---|---|---|
| `components/landing/Header.tsx` | 로고(`/`로 가는 링크) + `<AuthArea variant="landing" />` | 서버 |
| `components/landing/Hero.tsx` | 기울어진 문서 카드(강아지 wave, 줄 3개, 체크 배지), h1, 버튼 묶음 | 서버 |
| `components/landing/FeatureSection.tsx` | 글·그림 2단 틀과 좌우 반전(`reverse`)만. 제목·설명·그림을 받아서 놓는다 | 서버 |
| `components/landing/StatsArt.tsx` | ① thinking 강아지 + 통계 카드 3개. 조사 출처 기사 주소는 주석으로 옮긴다 | 서버 |
| `components/landing/IssueArt.tsx` | ② alert 강아지 + 수습 감액 결과 카드 | 서버 |
| `components/landing/MessageArt.tsx` | ③ hello 강아지 + 문장 카드 + `<MockCopyButton />` | 서버 |
| `components/landing/JudgeArt.tsx` | ④ document 강아지 + 칩 2개 | 서버 |
| `components/landing/CompareArt.tsx` | ⑤ smile 강아지 + 대조표 | 서버 |
| `components/landing/StepsBand.tsx` | 연파랑 띠: 3단계, "사진은 남기지 않아요", `/no-contract` 링크 | 서버 |
| `components/landing/FinalCTA.tsx` | wave 강아지, 제목, 버튼 묶음 | 서버 |
| `components/landing/Footer.tsx` | 짙은 회색 푸터: 3묶음 + 면책 문구 | 서버 |
| `components/landing/CtaButtons.tsx` | 공통: 파란 "내 계약서 →"(`NewCheckLink`, `/check`) + 보조 링크 "샘플 계약서로 먼저 해볼게요 ›"(`/check/sample`). 히어로는 가로(`md`부터), 마지막 CTA는 세로 | 서버 |
| `components/landing/Peek.tsx` | 공통: 카드 위로 고개 내민 강아지. 어느 쪽 모서리인지(`side`)만 받는다. 움직이지 않는다 | 서버 |
| `components/landing/Mascot.tsx` | 공통: `next/image`로 마스코트를 그리는 한 곳. 이름 → 파일·원본 크기, 항상 `alt=""` + `aria-hidden` | 서버 |
| `components/landing/styles.ts` | 랜딩 전용 예외인 단색 그림자 클래스 묶음(카드·칩·단계 카드·결과 카드·대조표·히어로 문서 카드). `globals.css`에 올리지 않는다 | - |
| `public/images/mascot/mascot-{wave,thinking,alert,hello,document,smile}.png` | 마스코트 6장(원본 406~435px, 투명 배경, 한 장 약 240KB) | - |
| `docs/design/landing/{landing.html,landing-desktop.png,landing-mobile.png}` | 시안 | - |

### 고친다

| 파일 | 무엇을 |
|---|---|
| `app/page.tsx` | `LoginNotice` + 위 컴포넌트를 순서대로 놓는 일만 남긴다. `CHECKS`·`PAINS`·`STEPS`·`MinWageNotice`·`PhoneMock`·`MiniCount`·`Trust`·`CtaPrimary`·`CtaSecondary`·`SectionTitle`을 지운다 |
| `components/AuthArea.tsx` | `variant`에 `"landing"`을 더한다. 로그인 전: 연파랑 "로그인" 버튼(주소는 지금과 같은 `/api/auth/kakao/login?next=/`). 로그인 뒤: 지금 헤더와 같다(이름 + 연파랑 "내 계약서" + 로그아웃). 불러오는 동안 잡아 두는 자리 폭도 이 버튼에 맞춘다. `"header"`·`"inline"`·`KakaoLoginButton`은 건드리지 않는다. `"header"`는 쓰는 곳이 없어지지만 원본으로 남긴다 |
| `components/MockCopyButton.tsx` | 휴대폰 목업(0.75배)이 없어지므로 실제 크기로 바꾼다: 44px, `text-body-sm`, 복사 아이콘. 색과 동작(`useCopy`, 2초 동안 회색 "복사했어요")은 그대로. 이제 가려진 그림 안이 아니라서 `tabIndex={-1}`을 빼고 키보드로도 누를 수 있게 한다 |
| `DESIGN.md` | 6절에 적은 대로 |
| `app/globals.css` | 주석 한 줄만("display-lg, title1-lg는 랜딩 데스크톱(md:)" → `lg:`). 토큰·규칙은 바꾸지 않는다 |
| `components/ui.tsx` | 주석 한 줄(복사 버튼을 쓰는 곳 목록의 "랜딩 휴대폰 목업" → "랜딩 문장 카드") |
| `README.md` | 조사 수치 주석 위치를 가리키는 말이 있으면 새 파일 이름으로 |

### 건드리지 않는다

- `/check`, `/check/sample`, `/no-contract`, `/legal`, `/privacy`, `/my`, 카카오 로그인 주소와 흐름.
- `rules/` 아래 파일. 문장 카드의 문장은 `rules/correction-requests.ts`의 R2(시급) 문장과 같은 글자로 옮겨 적고 "R2 문장과 같아야 한다"는 주석을 단다(내보내지 않은 상수라 가져다 쓸 수 없고, `rules/`를 고치면 규칙 버전을 올려야 한다).
- `app/layout.tsx`: `<PressGlow />`가 이미 화면 전체에 하나 있다. 랜딩에서는 요소에 `data-press`만 붙인다.
- `next.config.ts`, `.vercelignore`(main에 커밋 안 된 수정이 있어 겹치지 않게 둔다).

## 2. 섹션별 토큰·클래스

### 시안 변수 → 토큰

| 시안 | 바꿔 쓰는 토큰 | 비고 |
|---|---|---|
| `--color-primary` / `-hover` | `blue-600` / `blue-700` | |
| `--color-primary-weak`, `--color-tint`, 문서 카드 바탕 `#F1F5FD` | `blue-50` (눌렀을 때 `blue-100`) | 셋 다 `blue-50` 하나로 |
| 문서 카드 줄 `#B9CCF0` | `blue-200` | |
| `--color-text` / `-sub` / `-mute` | `zinc-900` / `zinc-600` / `zinc-500` | `zinc-400`은 글자에 안 쓴다(4장) |
| `--color-line` / `--color-surface` | `zinc-200` / `zinc-100` | |
| `--color-danger` / `-weak` / `-line` | `red-700`(글자) / `red-100` / `red-200` | 실제 결과 카드 배지와 같은 색 |
| `--color-success` / `-weak` / `-line` | `green-700`(글자) / `green-100` / `green-200` | |
| `--color-footer` `#353841`, 글자 `#C9CDD4`·`#A3A9B3` | `zinc-700`, `zinc-300` | 면책 문구도 `zinc-300`(7.1:1). `#A3A9B3`에 가까운 `zinc-400`은 12px 글자에 4.1:1이라 안 쓴다 |
| 단계 카드 테두리·그림자 `#DCE5F5`·`#E3EAF7` | `blue-100` | |
| 카드 그림자 `#EEF0F3` | `zinc-200` | `zinc-100`은 흰 바탕에서 거의 안 보인다 |
| `--text-display` 34/48 | `text-display lg:text-display-lg` | 행간·자간은 토큰 값(1.25·-0.03em) |
| `--text-title1` 24/36 | `text-title1 lg:text-title1-lg` | |
| `--text-lead` 18 굵게(로고, 단계 번호·제목) | `text-title3` | `text-lead`는 400짜리 본문 토큰이라 제목에 안 쓴다 |
| `--text-body` 16 / 버튼·링크 16 굵게 / 카드 제목 | `text-body` / `text-headline` / `text-headline` | 카드 제목 굵기는 토큰대로 600 |
| `--text-caption` 14 (가정) | `text-body-sm` (14) | 우리 `text-caption`은 12px이다 |
| `--text-footnote` 13 (가정) | 배지·근거 조문·표 칸 제목·면책·통계 설명(데스크톱) → `text-caption`(12) / 칩 → `text-body-sm font-semibold`(14) | 13px 토큰은 만들지 않는다 |
| 통계 숫자 22px | `text-title1` (24) | 1장: 랜딩 통계 숫자 |
| 행간 1.7(결과 카드 본문, 문장) | 토큰의 1.6 | |
| `--radius-card` 24 / `-button` 16 / `-sm` 12 | `squircle-3xl` / `squircle-2xl` / `rounded-xl` | 배지·칩은 `rounded-full`(3장) |
| `--container` 1024, `--gutter` 20 | `mx-auto max-w-5xl px-5` | |
| `--section-y` 64/96 | `py-16 md:py-24` | 2장의 랜딩 예외 |
| 간격 10·14·22·28·40·56px | `3`(12)·`4`(16)·`6`(24)·`8`(32)·`12`(48) | 2장에 있는 값만 |
| `float` 3초·6px | (12/9 변경) 반복 대신 화면에 들어올 때 한 번: `animate-wave`·`animate-tilt`·`animate-hop` | 아래 "12/9 움직임 변경" |
| `screen-in` .28s ease-out | `animate-screen-in` | |
| 동작 줄이기 | `globals.css`의 규칙이 애니메이션을 끈다. 버튼이 떠오르는 것은 `motion-safe:`로만 건다 | |

### 랜딩 전용 그림자 (`components/landing/styles.ts`)

| 대상 | 클래스 |
|---|---|
| 카드(통계, 문장) | `border border-zinc-200 bg-white shadow-[0_3px_0_var(--color-zinc-200),0_8px_20px_rgb(24_24_27/0.05)]` |
| 결과 카드 | `border border-red-200 bg-white shadow-[0_4px_0_var(--color-red-100)]` |
| 대조표 카드 | `border border-green-200 bg-white shadow-[0_4px_0_var(--color-green-100)]` |
| 단계 카드 | `border border-blue-100 bg-white shadow-[0_3px_0_var(--color-blue-100)]` |
| 칩 | `border border-zinc-200 bg-white shadow-[0_2px_0_var(--color-zinc-200)]` |
| 히어로 문서 카드 | `border-2 border-blue-600 bg-blue-50 shadow-[8px_10px_0_var(--color-blue-600)]` |

### 섹션별

| 섹션 | 요소 | 클래스·내용 |
|---|---|---|
| **바깥 틀** | | `overflow-x-clip bg-white text-zinc-900` (기울어진 카드의 그림자가 가로로 넘치지 않게) |
| **헤더** | 틀 | `border-b border-zinc-200`, 안쪽 `mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-2` |
| | 로고 | 지금 그대로: `/icons/icon.svg` 32px `squircle-mask` + `text-title3 text-blue-600`, `min-h-11` |
| | 로그인 | `AuthArea variant="landing"`: `inline-flex min-h-11 items-center rounded-xl bg-blue-50 px-4 text-body-sm font-semibold text-blue-700 hover:bg-blue-100 active:scale-[0.98]` + `data-press`(파란 빛). 시안은 보이는 높이 36px에 누르는 영역만 44px인데, 로그인 뒤 그 자리에 오는 "내 계약서" 버튼과 같게 44px로 둔다(PNG도 44px) |
| **히어로** | 틀 | `mx-auto grid max-w-5xl justify-items-center gap-6 px-5 pt-8 pb-16 text-center md:grid-cols-[1.15fr_1fr] md:items-center md:justify-items-start md:gap-12 md:py-24 md:text-left` |
| | 글 묶음 | `animate-screen-in`. h1 `text-display lg:text-display-lg` "사인하기 전에 / 30초만 확인하세요"(시안처럼 한 색) |
| | 버튼 묶음 | `CtaButtons`: `mt-8 flex flex-col gap-1 md:flex-row md:items-center md:gap-3` |
| | 파란 버튼 | `NewCheckLink` + `data-press`: `group inline-flex min-h-14 items-center justify-center gap-2 squircle-2xl bg-blue-600 px-6 text-headline text-white shadow-lg shadow-blue-600/25 active:scale-[0.98]`, PC에서만 떠오름·화살표 이동(지금 버튼과 같다). lucide `ArrowRight` 20px |
| | 보조 링크 | `inline-flex min-h-11 items-center justify-center gap-1 px-2 text-body-sm text-zinc-600` + lucide `ChevronRight` 16px |
| | 그림 | `aria-hidden`, `relative aspect-[4/5] w-[min(210px,56vw)] md:w-[260px] lg:w-[290px]`. 문서 카드 `absolute inset-0 -rotate-[8deg] overflow-hidden squircle-3xl` + 위 그림자. 강아지 `animate-wave`(12/9), 줄 3개 `h-2 rounded-full bg-blue-200`(폭 100·82·64%), 체크 배지 `size-13 rounded-full border-4 border-white bg-blue-600 text-white shadow-md shadow-blue-600/30` + lucide `Check` |
| **구분선** | | `mx-auto max-w-5xl px-5` 안에 `h-px bg-zinc-200` |
| **기능 구역 공통** | 묶음 | 다섯 구역을 `flex flex-col gap-16 py-16 md:gap-24 md:py-24`로 쌓는다 |
| | 틀 | `mx-auto grid max-w-5xl gap-8 px-5 md:grid-cols-2 md:items-center md:gap-12`. 글을 먼저 적고, `reverse`면 글에 `md:order-2` |
| | 제목 | `text-title1 lg:text-title1-lg`, 줄바꿈은 시안대로 |
| | 설명 | `mt-4 text-body text-zinc-600`, 강제 줄바꿈은 `<br className="hidden md:inline" />` |
| **① 통계** (thinking) | 강아지 | `animate-tilt`(12/9), `mx-auto w-[170px]`, `lg`부터 `absolute bottom-0 left-1/2 w-[250px]` |
| | 카드 | 카드 그림자 + `squircle-2xl`. 숫자 `text-title1 text-blue-600 tabular-nums`, 설명 `text-body-sm text-zinc-600`(띄운 카드에서는 `text-caption`) |
| | 배치 | 기본은 강아지 아래 한 줄씩(`grid gap-3`, 카드 안 `flex items-center gap-4 px-5 py-4`, 숫자 왼쪽·설명 오른쪽). **`lg`(1024px)부터** 틀을 `relative h-[360px]`로 두고 카드를 강아지 둘레에 띄운다. 카드는 항상 강아지 위(`z-10`)라서 강아지가 숫자를 가릴 수 없다 |
| **② 결과 카드** (alert) | 강아지 | `Peek side="right"`: 카드 바로 위에 놓고 `-mb-4`로 카드 뒤에 걸친다(`z-0`, 카드 `z-10`). `w-28`. 데스크톱도 같은 방식이고 오른쪽 여백만 `md:pr-12` |
| | 카드 | 결과 카드 그림자 + `squircle-3xl p-6`. 제목 `text-headline` "수습 감액", 배지 `rounded-full bg-red-100 px-2 py-0.5 text-caption font-semibold text-red-700` "기준과 달라요", 본문 `mt-2 text-body-sm text-zinc-800`(1,032원만 `font-bold`), 근거 `mt-3 text-caption text-zinc-500` "근거: 최저임금법 제5조 제2항 · 조문 원문 보기" |
| | 조문 링크 | `/legal#R2`, `text-blue-700 underline underline-offset-2`. 줄 높이는 그대로 두고 세로 안쪽 여백으로 누르는 영역만 44px |
| **③ 문장 카드** (hello) | 강아지 | `Peek side="left"`. 모바일: 카드 왼쪽 위에 걸침. `md`부터: 카드 왼쪽 아래 바깥(아래 "강아지 자리") |
| | 카드 | 카드 그림자 + `squircle-3xl p-6`. 제목 `text-headline` "사장님께 이렇게 말해 보세요", 문장 `mt-3 rounded-xl bg-zinc-100 p-4 text-body-sm text-zinc-700` |
| | 복사 버튼 | `MockCopyButton`: `mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-body-sm font-semibold` + `COPY_SOFT_COLOR` → 누르면 `COPY_DONE_COLOR`. lucide `Copy` 16px, 복사 뒤 `Check` 20px `animate-pop` |
| **④ 판정** (document) | 강아지 | `animate-hop`(12/9), `w-[190px] md:w-[220px]`, 가운데 |
| | 칩 | `ul` `mt-6 flex flex-col items-center gap-2 md:flex-row md:flex-wrap md:justify-center`. 칩 `inline-flex min-h-9 items-center gap-2 rounded-full px-4 text-body-sm font-semibold` + 칩 그림자, lucide `Check` 16px `text-blue-600` |
| | 링크 | `/legal` "법적 근거 전체 보기": `mt-2 inline-flex min-h-11 items-center gap-1 text-headline text-blue-600` + `ChevronRight` |
| **⑤ 대조표** (smile) | 강아지 | `Peek side="right"`. 모바일: 카드 오른쪽 위. `md`부터: 카드 오른쪽 아래 바깥(아래 "강아지 자리") |
| | 카드 | 대조표 그림자 + `squircle-3xl p-6 md:pb-12` |
| | 표 | `table` `w-full text-body-sm tabular-nums`. 칸 제목 `pb-3 text-left text-caption font-normal text-zinc-500` "항목 (예시)"·"계약서"·"명세서". 줄 `py-3`, 첫 칸 `font-semibold`(`th scope="row"`), 명세서 값 `font-bold text-green-700` |
| | 덧붙이는 글 | `mt-3 text-body-sm text-zinc-500` "점검은 로그인 없이, 저장할 때만 로그인해요." |
| **연파랑 띠** | 틀 | `bg-blue-50 py-16 md:py-24`(화면 끝까지 닿는 띠라 각지게) |
| | 제목 | `text-center text-title1 text-balance lg:text-title1-lg` |
| | 단계 | `ol` `mt-8 grid gap-4 md:mt-12 md:grid-cols-3`. 카드: 단계 카드 그림자 + `squircle-3xl p-6`. 번호 `text-title3 text-blue-600`(숫자만, 상자 없음), 제목 `mt-1 text-title3`, 설명 `mt-2 text-body-sm text-zinc-600` |
| | 아래 줄 | `mt-8 flex flex-col items-center md:mt-12 md:flex-row md:justify-center md:gap-6`. lucide `Lock` 16px + "사진은 남기지 않아요" `inline-flex min-h-11 items-center gap-2 text-body-sm font-semibold text-zinc-700`. 링크 `/no-contract` "계약서를 아직 못 받았나요? 요청 문장 보기" `inline-flex min-h-11 items-center gap-1 text-body-sm font-semibold text-blue-700` + `ChevronRight` |
| **마지막 CTA** | 틀 | `mx-auto max-w-5xl px-5 py-16 text-center md:py-24` (상자 없음) |
| | 강아지 | `animate-wave`(12/9), `mx-auto w-[170px] md:w-[200px]` |
| | 제목 | `mt-6 text-title1 lg:text-title1-lg` "사인하기 전에, / 30초만 확인해 보세요" |
| | 버튼 | `CtaButtons`: `mt-8 flex flex-col items-stretch gap-1 md:items-center` |
| **푸터** | 틀 | `bg-zinc-700 text-zinc-300`, 안쪽 `mx-auto max-w-5xl px-5 py-12` |
| | 묶음 | `grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3`, "만든 사람들"은 `col-span-2 md:col-span-1`. 묶음 제목 `text-headline text-white` |
| | 링크 | `inline-flex min-h-11 items-center text-body-sm hover:text-white`, 마우스를 쓰는 기기에서만 `pointer-fine:min-h-8`(시안과 같다). 서비스: 내 계약서 점검(`NewCheckLink`)·샘플 계약서 체험(`/check/sample`)·계약서를 못 받았어요(`/no-contract`) / 안내: 법적 근거(`/legal`)·개인정보처리방침(`/privacy`)·GitHub |
| | 면책 | `mt-8 border-t border-white/10 pt-6 text-caption text-zinc-300`. 지금 문장 그대로("참고용 점검이며 법률 판단이 아니에요 … 1350") |

### 이미지

- 모두 `Mascot`을 거쳐 `next/image`로 그린다. `src="/images/mascot/mascot-wave.png"`처럼 실제 파일 이름을 쓰고, `width`·`height`에 원본 크기를 주고, 보이는 크기는 클래스(`h-auto w-*`)와 `sizes`로 정한다.
- 히어로의 강아지만 먼저 불러온다(`loading="eager"` + `fetchPriority="high"`). 이 버전에서 `priority`는 쓰지 않는 속성이다(`node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md`). 구현 전에 이 문서를 다시 읽는다.
- 강아지 6곳과 히어로 그림 전체는 `alt=""` + `aria-hidden`.

### 강아지 자리 (글자를 가리지 않게)

시안 HTML을 1280·768px로 띄워 보니 세 곳에서 겹쳤다. 강아지가 닿을 수 있는 곳을 **카드의 안쪽 여백으로만** 묶어서, 폭이 달라져도 글자에 닿지 않게 한다.

| 곳 | 시안에서 본 것 | 처리 |
|---|---|---|
| ⑤ 대조표 (`md`부터) | 768px에서 smile 강아지가 "주 30,960원"을 가린다 | 강아지 위치를 아래에서가 아니라 **카드 아래 끝 기준**으로 잡는다: `md:absolute md:top-full md:right-0 md:-mt-8 md:translate-x-10`. 카드와 겹치는 높이가 32px로 고정되고, 카드 아래 여백이 48px(`md:pb-12`)이라 마지막 줄과 16px 떨어진다. 틀에 `md:mr-10 md:mb-24`로 강아지가 내려오는 자리를 비운다 |
| ③ 문장 카드 (`md`부터) | 1280px에서는 버튼을 24px 밀어서 피했고, 768px에서는 강아지가 왼쪽 글 칸으로 넘어간다 | 그림 칸 안에서 카드 왼쪽에 80px 자리를 비우고(`md:pl-20`) 강아지를 그 자리에 둔다: `md:absolute md:bottom-0 md:left-0 md:w-24`. 카드와 겹치는 폭은 16px이고 카드 안쪽 여백이 24px이라 복사 버튼에 닿지 않는다. 버튼을 미는 값은 쓰지 않는다 |
| ① 통계 (`md`~`lg`) | 768px에서 48% 카드와 31.9% 카드가 서로 겹친다 | 카드를 띄우는 배치를 `lg`부터로 늦춘다. 768~1023px는 2단이지만 그림 칸 안은 모바일처럼 강아지 아래 한 줄씩 |
| ②·③·⑤ 모바일 | 고개 내민 강아지 | 카드 **뒤**에 둔다(`z-0`). 카드가 강아지 아래쪽을 가리므로 글자를 가릴 수 없다. 시안은 ③만 강아지가 카드 앞이다 |

## 3. 모바일 규칙 (md 미만)

| 섹션 | 어떻게 |
|---|---|
| 헤더 | 데스크톱과 같다: 로고 + 연파랑 "로그인". 로그인 뒤에는 지금처럼 이름(길면 말줄임) + "내 계약서" + 로그아웃 |
| 히어로 | 글을 먼저 적고 그림에 `order-first md:order-none`을 줘서 그림 → 제목 → 버튼 순서, 가운데 정렬. "내 계약서"는 `w-full md:w-auto`. 390×844 첫 화면: 헤더 60 + 위 여백 32 + 그림 262 + 24 + 제목 85 + 32 + 버튼 56 + 4 + 보조 링크 44 = 약 600px. 아이폰 Safari의 보이는 높이(약 660px) 안에 보조 링크까지 들어온다 |
| 기능 구역 | 글을 먼저, 그림을 뒤에 적으므로 한 단으로 쌓이면 항상 "제목·설명 → 그림". 좌우 반전은 `md:order-2`뿐이라 모바일에 영향이 없다 |
| ① 통계 | 강아지(`w-[170px]`, 가운데) 아래에 카드 3개를 한 줄씩. 숫자 왼쪽(`min-w-16`), 설명 오른쪽. `absolute`는 `lg:`에만 붙인다 |
| ② alert | 카드 오른쪽 위에 걸친다(`flex justify-end px-6 -mb-4`). `absolute`를 쓰지 않는다 |
| ③ hello | 카드 왼쪽 위에 걸친다(`flex justify-start px-6 -mb-4`). `absolute`·`left`·`bottom`은 모두 `md:`에만 |
| ⑤ smile | 카드 오른쪽 위에 걸친다. 표와 떨어져 있어 "주 30,960원"과 겹치지 않는다. 표 3칸은 360px(카드 안 272px)에 들어간다 |
| ④ 칩 | 세로로 쌓는다(`flex-col items-center`) |
| 3단계 | 세로로 쌓는다. 아래 줄("사진은 남기지 않아요", 링크)도 세로 |
| 마지막 CTA | 버튼 `w-full`, 보조 링크 아래 |
| 푸터 | 2열(서비스·안내), "만든 사람들"은 아래 한 줄 전체 |
| 줄바꿈 | 설명 문단의 `<br>`는 `hidden md:inline`. 모바일은 `keep-all`로 자연스럽게. 제목의 줄바꿈은 시안처럼 모든 폭에서 유지한다 |

## 4. 시안과 DESIGN.md가 어긋나는 곳

| # | 시안 | DESIGN.md | 처리 |
|---|---|---|---|
| 1 | 헤더 로그인이 연파랑 "로그인" | 7장: 카카오 공식 노란 버튼 | 요청대로 랜딩 헤더만 예외. `variant="landing"`, 7장에 적는다 |
| 2 | 카드·버튼 모서리 24·16·12px | 3장: 스쿼클 토큰, 배지·칩은 캡슐 | 카드 `squircle-3xl`, 큰 버튼·통계 카드 `squircle-2xl`, 작은 버튼·문장 상자 `rounded-xl`, 배지·칩 `rounded-full` |
| 3 | 단색 아래 그림자, 히어로 오프셋 그림자 | 없음 | 요청대로 랜딩 전용 예외(`components/landing/styles.ts`). `globals.css`에 올리지 않고 9장에 적는다 |
| 4 | 13px 글자, 통계 숫자 22px, 행간 1.7 | 1장: 12·14·16…, 통계 숫자 `text-title1`, 행간 1.6 | 토큰 값으로(2절) |
| 5 | 큰 제목이 1024px부터 48·36px | 1장: `display-lg`·`title1-lg`는 `md:` | 시안대로 `lg:`. 768px 2단에서는 글 칸이 340px쯤이라 48px 제목이 빠듯하다. 1장을 고친다 |
| 6 | 파란 버튼 최소 52px | 5장: 주 버튼 최소 56px | 56px(`min-h-14`) |
| 7 | 로그인 버튼 보이는 높이 36px | 5장: 연한 파랑 버튼 최소 44px | 44px |
| 8 | 푸터 보조 글자 `#A3A9B3` | 4장: 대비 4.5:1 | `zinc-300` |
| 9 | 대조표(표) | 8장: 표는 운영자 대시보드에만 | 요청한 그림이라 쓰고 8장에 예외로 적는다. `tabular-nums`, 얇은 선만. 정렬은 시안대로 왼쪽(세 칸짜리 예시) |
| 10 | 통계에 출처가 없음 | 6장: 카드마다 숫자 → 설명 → 출처 | 요청대로 화면에서 뺀다. 기사 주소는 `StatsArt.tsx` 주석과 README에 남기고 6장을 고친다 |
| 11 | 히어로에 급여명세서 안내 줄이 없음, 사용 방법 아래 연파랑 카드 없음 | 5장: 히어로 제목 아래 첫 줄 + 연파랑 카드로 알린다 | 시안대로 ⑤ 구역이 맡는다. 5장 문단을 고친다. 버튼을 넣지 않는 것은 그대로 |
| 12 | 마지막 CTA에 파란 상자가 없음 | 3장: 가장 큰 상자(랜딩 마지막 CTA) `squircle-4xl` | 시안대로. 3장 표에서 그 줄을 지운다 |
| 13 | 파란 주 버튼이 히어로·마지막 CTA 두 곳 | 5장: 한 화면에 하나 | 지금 랜딩도 두 곳이고 같은 행동이다. 그대로 |
| 14 | 강아지가 글자를 가리는 곳(⑤, ③) | 없음(요청: 가리지 않게) | 2절 "강아지 자리" |
| 15 | 단계 번호 | 6장: 숫자를 네모 상자에 넣지 않는다 | 새 시안은 이미 숫자만이다. 그대로 |

**어제 계획과의 관계.** `worktree-landing-redesign`(`.claude/worktrees/landing-redesign`)에 12/8에 쓴 `docs/plan-landing.md`가 커밋되지 않은 채 있다. 옛 시안(점검 항목 띠, "점검 시작하기", 파란 푸터) 기준이라 이번 계획과 맞지 않는다. 코드 변경은 없고 다른 세션이 잡고 있어서 손대지 않았다. 필요 없으면 지워도 된다.

## 5. 작업 순서

단계마다 `tsc`와 `eslint`를 돌리고, 화면이 바뀐 단계는 개발 서버(3111번 포트)에서 캡처해 시안과 견준다. 새 구역을 위에서부터 넣고 옛 구역은 대신할 것이 생긴 단계에서 지운다. 어느 단계에서 멈춰도 페이지가 깨지지 않는다.

| 단계 | 하는 일 | 확인할 것 |
|---|---|---|
| 1 | 준비. 시안 3개와 마스코트 6장 복사, `node_modules` 복제, `next typegen`, 개발 서버. `image.md` 다시 읽기 | 파일이 제자리에 있는지. 서버가 뜨고 지금 랜딩이 그대로 보이는지 |
| 2 | 공통 조각: `Mascot`, `Peek`, `CtaButtons`, `styles.ts`, `AuthArea`의 `landing` | 타입·린트. `/my`의 로그인 영역(`inline`)이 그대로인지 |
| 3 | 헤더 + 히어로 + 구분선. 옛 헤더·히어로·휴대폰 목업을 지운다 | 390×844 첫 화면에 버튼과 보조 링크가 보이는지. 1280px 히어로. 로그인 전·후 헤더(`/api/auth/me`만 가짜로). "로그인"이 카카오 로그인 주소로 가는지. 누르는 곳 44px |
| 4 | `FeatureSection` + ① 통계 + ② 결과 카드. 옛 "문제" 구역을 지운다 | 1280px에서 카드가 강아지 둘레에, 1023px 이하에서 한 줄씩. 2번째 구역은 그림이 왼쪽. 모바일은 글 → 그림. `/legal#R2` |
| 5 | ③ 문장 카드(`MockCopyButton`) + ④ 칩 + ⑤ 대조표. 옛 "6가지"·"믿을 수 있는 이유"를 지운다 | 복사가 되고 2초 뒤 돌아오는지. "항목 (예시)". 1280·768px에서 hello가 버튼 글자를, smile이 "주 30,960원"을 가리지 않는지 |
| 6 | 연파랑 띠 + 마지막 CTA + 푸터. 옛 사용 방법·CTA·푸터와 안 쓰는 import를 지운다 | 단계 번호가 숫자만인지. `/no-contract`·`/legal`·`/privacy`·GitHub. 면책 문구. 390px 푸터 2열 |
| 7 | `DESIGN.md`(6절), `globals.css`·`ui.tsx` 주석 | 코드와 문서가 같은 말을 하는지 |
| 8 | 마지막 확인(아래) | 캡처, 바뀐 파일 목록 |

### 마지막 확인

- 1280·768·390·360px 전체 캡처. 1280은 `landing-desktop.png`, 390은 `landing-mobile.png`와 나란히 놓고 구역별로 견준다.
- 강아지와 글자: 각 폭에서 글자가 있는 자리의 맨 위 요소가 마스코트 이미지인지 스크립트로 확인하고(0곳이어야 한다), 강아지가 있는 구역을 잘라서 스크린샷으로 보여 준다.
- 가로 넘침: 각 폭에서 `scrollWidth`가 화면 폭과 같은지.
- 누르는 곳 44px(로그인, 보조 링크, 푸터 링크, 조문 링크), 글자 대비 4.5:1.
- 움직임: 히어로 글 `animate-screen-in`, 강아지 4곳(히어로·통계·판정·마지막 CTA)만 화면에 들어올 때 한 번 움직이고(12/9), 고개 내민 3곳은 정지. 동작 줄이기를 켜면 모두 멈추는지.
- 768px에서 설명 문단의 강제 줄바꿈 때문에 낱말 하나만 떨어지는 줄이 생기는지 보고, 생기면 알려 드린다(요청은 `md` 이상에서 줄바꿈).
- 빠지면 안 되는 것: 최저임금법 제5조 제2항, 근로기준법·최저임금법, 면책 문구와 1350, "항목 (예시)".
- 다시 넣지 않는 것: 점검 항목 띠, 설문 출처, "점검 시작하기".
- 다른 페이지: `/check`, `/check/sample`, `/no-contract`, `/legal`, `/privacy`, `/my`가 그대로인지(`git diff`에 랜딩 밖 화면 파일이 `AuthArea.tsx`·`MockCopyButton.tsx`·`ui.tsx` 주석뿐인지).
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.
- 아이폰 Safari는 여기서 띄울 수 없다. 스쿼클이 일반 둥근 모서리로 보이는 모습과 첫 화면 높이는 예진 님이 폰에서 봐 주어야 한다.

커밋·push·PR은 예진 님이 한다. 끝나면 바뀐 파일 목록과 명령, PR 제목·설명 초안을 건넨다.

## 6. DESIGN.md에서 고칠 곳

| 장 | 고칠 내용 |
|---|---|
| 1 글자 | `display-lg`·`title1-lg`를 쓰는 폭(`lg`). `text-lead`는 쓰는 곳이 없어짐. "꼭 확인할 6가지" 행간 예외와 12px 미만 예외(휴대폰 목업)를 지운다 |
| 3 모서리 | "가장 큰 상자: 랜딩 마지막 CTA" 줄을 지운다. 히어로 문서 카드·기능 카드는 `squircle-3xl` |
| 5 버튼 | 연한 파랑 버튼에 랜딩 헤더 "로그인". 급여명세서 안내 문단을 ⑤ 구역으로. 보조 링크(글자 + `ChevronRight`). 움직임 표에 강아지 한 번 움직임·입체 버튼·통계 차례 등장(12/9) |
| 6 아이콘과 문구 | 통계 카드: 화면에는 숫자와 짧은 설명만, 출처 주소는 `StatsArt.tsx` 주석과 README. "꼭 확인할 6가지" 언급을 지운다 |
| 7 카카오 로그인 | 랜딩 헤더 예외: 연파랑 "로그인", 누르면 카카오 로그인. 다른 곳은 공식 노란 버튼 그대로 |
| 8 레이아웃 | 표 규칙에 랜딩 대조표 예외 |
| 9 휴대폰 목업 | 장을 "랜딩 마스코트와 예시 카드"로 바꾼다: 단색 그림자·오프셋 그림자는 랜딩에만, 마스코트는 `Mascot`으로만 그리고 장식(`alt=""`), 글자·숫자를 가리지 않게 카드 안쪽 여백 안에서만 겹친다, 고개 내민 강아지는 움직이지 않는다, 예시 카드의 문장·숫자는 실제 결과와 같게, 복사 버튼은 실제로 눌린다 |
| 11 바뀐 과정 | 5단계(12/9): 랜딩을 마스코트 중심으로 다시 짠 이유와 시안에서 따르지 않은 것(4절) |

## 12/9 움직임 변경

듀오링고 홈페이지(그림은 화면에 들어올 때 재생, 동작 줄이기에서는 정지 그림, 누르면 4px 내려가는 버튼)를 참고해 다음만 바꿨다. 그림·색·모양은 가져오지 않았다.

- 반복하던 `animate-float`(4곳 같은 둥실거림)를 없애고, 강아지마다 자세에 맞는 동작을 **화면에 들어올 때 한 번만**: wave 좌우 두 번(1.1초), thinking 갸웃(1.3초), document 두 번 들썩(0.8초). 히어로는 첫 화면이라 CSS로 바로, 나머지는 `components/landing/Reveal.tsx`(IntersectionObserver, 60%).
- 히어로 체크 배지가 1.1초 뒤 `animate-pop`으로 늦게 나타난다.
- 통계 카드 3장이 0.08초 간격으로 올라오고(`animate-screen-in`), 숫자가 0부터 센다(`CountUp`에 `decimals` 추가, 결과 화면 동작은 그대로).
- 파란 주 버튼: 퍼지는 그림자·떠오름·줄어듦 대신 아래 4px `blue-800` 두께, 누르면 4px 내려앉음(`styles.ts`의 `CTA_EDGE`). 버튼과 보조 링크 사이 4px → 8px.
- 새 토큰: `--animate-wave`, `--animate-tilt`, `--animate-hop` (`--animate-float`는 점검 중 기다리는 화면이 계속 쓴다). 고개 내민 강아지 3곳은 그대로 정지.
- 확인: 각 동작이 끝난 뒤 위치는 전과 같아서 겹침 검사 결과는 그대로여야 한다. 재생 중에도 강아지가 글자를 가리지 않는지, 화면 밖 카드가 숨었다가 들어오면 나타나는지, 동작 줄이기에서 처음부터 다 보이는지 본다.
