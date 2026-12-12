# 리팩토링·성능 개선 — 작업 계획 (화면 테스트 먼저)

기능과 화면은 그대로 두고 코드 구조와 성능을 고친다. 목적은 심사가 아니라 장기 포트폴리오와 기술 품질이다. 고치기 전에 화면 테스트(Playwright)를 먼저 붙여서, "동작과 화면이 안 바뀌었다"를 사람이 눌러 보는 대신 테스트로 확인한다.

- 작성: 2026-12-12
- 기준: `origin/main` `e5f3fba`(PR #34 병합 뒤, 12/11)에서 진단하고 쟀다. 메인 폴더의 로컬 `main`은 이보다 25커밋 뒤라서, 줄 번호와 수치는 `origin/main` 사본에서 다시 확인한 것만 적었다
- 그 뒤 PR #35(`516c236`, 전체 문장 복사 미리보기)가 들어왔다. 바뀐 코드는 `components/issues/CopyAll.tsx`, `components/issues/copy-all.ts`, `components/ui.tsx`뿐이라 진단은 그대로다. 4장의 수치는 PR 1에서 크기 스크립트를 만들면 `516c236` 기준으로 다시 잰다
- 스택: Next.js 16.4.6(App Router, Turbopack, `cacheComponents`) + React 19.3. Vite는 vitest에만 쓴다
- 작업 공간: 이 문서는 worktree `e2e-setup`(브랜치 `worktree-e2e-setup`, `origin/main` `516c236`에서 만듦)에 있고, PR 1을 여기서 한다. 그 뒤 PR은 PR마다 새 worktree와 새 세션
- 지킬 것: 기능 동작과 화면을 바꾸지 않는다. 확실하지 않은 것은 고치지 않고 7장의 질문으로 남긴다
- 코드를 쓰기 전에 `node_modules/next/dist/docs/01-app/02-guides/testing/playwright.md`를 읽는다(AGENTS.md)

## 진행 상태

| PR | 상태 |
|---|---|
| 1 | 12/13 병합(PR #36). 화면 테스트 22개(E1~E4), 검사 설정, 크기 스크립트 |
| 2 | 12/13 코드 끝, 커밋 전(worktree `e2e-logged-in`). 화면 테스트 51개(E5~E12)를 더해 모두 73개, 기준 그림 12장 |
| 3~9 | 시작 전 (3·4·5는 따로 진행 중) |

PR 1에서 확인한 것:
- `@playwright/test` 1.66.0은 이미 받아 둔 Chromium 1259를 쓴다
- 빈 값으로 넘긴 환경변수는 `.env.local`보다 우선한다(`@next/env`는 이미 있는 값을 덮어쓰지 않는다). `playwright.config.ts`의 `webServer.env`에서 DB 설정과 `SESSION_SECRET`을 비운다
- 빌드는 20초쯤, 화면 테스트 22개는 25초쯤 걸린다. 프로덕션 빌드로만 돌려도 된다
- 테스트를 고치는 동안에는 `E2E_REUSE_SERVER=1`로 떠 있는 3210번 서버를 다시 쓴다
- 테스트가 실수를 잡는지 확인했다: 진행 상태 저장을 빼면 3개, 가리기 체크를 무시하게 하면 2개가 실패한다
- 4장의 수치를 `516c236`에서 `npm run size`로 다시 쟀다. `/issues`만 192KB → 192.6KB로 달라졌다(PR #35)
- 계획과 달라진 것: `test:e2e:update` 스크립트는 기준 그림이 생기는 PR 2에서 넣는다. 폰 뒤로가기(브라우저 기록)는 테스트하지 않고 화면의 ‹ 버튼만 본다
- PR 2에서 알아둘 것: 분당 요청 한도(`lib/rate-limit.ts`, IP마다 30회)가 서버 메모리에 있다. `/api/extract`를 부르는 테스트가 지금 10개다. 서버를 다시 쓰면서(`E2E_REUSE_SERVER=1`) 1분 안에 세 번 돌리면 한도에 걸린다

PR 2에서 확인한 것:
- 로그인한 화면은 가짜 서버 하나(`e2e/fake-server.ts`)로 연다. `page.route("**/api/**")`가 메모리의 DB 줄로 답하고, 응답은 실제 서버 함수(`summarize`, `buildRow`, `checkPayslip`, `nextResolved` 등)로 만든다. 저장·삭제·해결됐어요가 다음 목록 응답에 반영돼서 "목록에 반영"까지 볼 수 있다. 가짜 서버가 모르는 `/api` 요청이 나가면 그 테스트는 실패한다
- 고정 데이터(`e2e/fixtures.ts`): 계약서 둘(하루커피 성수점, 별빛편의점 망원점)과 하루커피의 11월 급여명세서 대조 결과. 사장님께 말할 것은 9개(기준과 달라요 3, 확인이 필요해요 6)
- E11의 지금 수치: 홈 → 사장님께 말할 것 → 홈 → 마이로 옮길 때 화면마다 `/api/auth/me`, `/api/results`, `/api/payslips`를 한 번씩, 네 화면에서 모두 12번 받는다(세 번 재서 같았다). P3·P5를 하면 `e2e/request-count.spec.ts`의 숫자를 새 값으로 고친다
- E12 기준 그림 12장(`e2e/screenshots.spec.ts-snapshots/`, 맥에서만 견준다): 점검 고르기, 샘플 고르기, 샘플 확인, 샘플 결과, 홈(알바 소식 구역은 숨김), 사장님께 말할 것 목록·상세, 마이, 내 계약서, 급여명세서 확인, 저장한 계산 결과, 설정. 다시 찍기는 `npm run test:e2e:update`
- 캡처가 흔들리던 원인: 카드가 차례로 나타나는 지연(`animation-delay`)은 동작 줄이기에서도 남는다. 지연 중에 찍으면 Playwright가 강제로 끝낸 그림이 스스로 끝난 그림과 글자가 다르게 그려지고, 그때 잰 높이도 더 길다. 효과가 스스로 끝난 뒤에 재고 찍게 해서 33장씩 8번(264장)을 돌려 모두 같았다
- 다녀온 화면이 숨겨진 채 DOM에 남는다(`cacheComponents`). `getByText(...).toHaveCount(0)`은 숨은 화면의 글자까지 세므로 `.filter({ visible: true })`를 붙인다(`getByRole`은 숨은 것을 세지 않는다)
- 테스트가 실수를 잡는지 확인했다: 되돌리기가 늘 "해결"로 가게 하면 E6, 로그인 확인을 두 번 하게 하면 E11, 마이의 구역 간격을 4px 줄이면 E12가 실패한다(응답을 읽지 않는 중복 요청은 `networkidle`을 기다리는 E3의 PDF 테스트도 멈추게 한다)
- 계획과 달라진 것:
  - E9의 사진 읽기를 실제 서버로 하려면 로그인 쿠키가 필요해서, 테스트 서버의 `SESSION_SECRET`을 비우지 않고 테스트 전용 값(`e2e/env.ts`)으로 준다. 쿠키는 서버와 같은 `signToken`으로 만든다. 운영 키는 쓰지 않는다
  - 포트를 `E2E_PORT`로 바꿀 수 있다(기본 3210). 여러 worktree에서 동시에 돌릴 때 쓴다. PR 2는 3250을 썼다
  - `test:e2e:update`는 캡처 파일만 다시 찍는다(`playwright test e2e/screenshots.spec.ts --update-snapshots`)
  - 긴 화면은 창 높이를 내용만큼 늘려서 한 장으로 찍는다(아래에 붙은 탭이 내용을 가리지 않게)
- PR 3에서 알아둘 것: 샘플 그림을 바꾸면(P2) `check-sample` 기준 그림이 달라진다. 눈으로 확인한 뒤 다시 찍어 같이 커밋한다
- `/api/extract`를 부르는 테스트는 11개가 됐다. 서버를 다시 쓰면서 1분 안에 세 번 돌리면 한도에 걸리는 것은 그대로다

## 1. 왜 테스트가 먼저인가

지금 테스트 36개는 모두 로직용이다(`lib` 23, `components` 11, `rules` 2). 화면을 그려 보는 테스트와 API 라우트 테스트는 없다. 그래서 리팩토링으로 화면이 깨졌는지는 폰에서 직접 눌러 봐야만 안다.

리팩토링의 위험은 배포 주소가 바뀌는 것이 아니다. `main`에 병합하면 같은 주소에서 도는 코드가 바뀌고, 그 코드에 실수가 섞일 수 있다는 것이다. 이 저장소에서 실제로 날 수 있는 예:

| 작업 | 날 수 있는 실수 | 잡는 테스트 |
|---|---|---|
| 로그인 확인 결과 공유(P3) | 로그아웃·탈퇴 뒤에도 화면이 로그인 상태로 남는다 | E10 |
| 목록 공유 저장소(P5) | 저장·삭제·해결됐어요 뒤 다른 화면에 옛 목록이 보인다 | E6, E7 |
| `ConfirmScreen` 분리(R3) | 고친 값 하나가 점검 입력에 안 실려 결과가 달라진다 | E2 |
| 진행 상태 저장 지연(P7) | 입력 직후 새로고침하면 마지막 입력이 사라진다 | E2 |
| API 응답 통일(R1) | 상태 코드·헤더·오류 문구가 미묘하게 달라진다 | S1 |
| OAuth 공통화(R4) | 카카오만 또는 구글만 로그인이 안 된다 | S2 + 직접 확인 |

## 2. Playwright 설치 상태 (12/12 23:54 확인)

| 위치 | 상태 |
|---|---|
| 프로젝트 `package.json`·`node_modules` | `@playwright/test` **없음**. `package.json`은 12/10 이후 바뀌지 않았다. `playwright.config.*`도 없다 |
| 브라우저 `~/Library/Caches/ms-playwright` | 12/12 23:46에 `chromium-1259`, `chromium_headless_shell-1259`, `ffmpeg-1013`이 받아졌다. 방금 설치된 것은 이것이다 |
| npx 캐시 | `@playwright/mcp` 0.0.87과 `playwright` 1.66.0-alpha(12/11). Claude가 브라우저를 조작하는 MCP 서버이고, 테스트 러너가 아니다 |
| Claude Code 플러그인 | 설치 목록에 playwright 없음 |

브라우저는 받아졌지만 프로젝트의 테스트 러너는 아직 없다. PR 1에서 `npm i -D @playwright/test`로 추가하고, `npx playwright install chromium`으로 그 버전에 맞는 브라우저를 맞춘다(이미 받은 1259와 번호가 같으면 다시 받지 않는다).

## 3. 테스트 설계

### 3.1 원칙

- **운영 DB와 AI를 쓰지 않는다.** 서버는 `MOCK_AI=1`로 띄우고, Supabase 환경변수는 비운다. 이용 기록(`logUsage`)은 DB 설정이 없으면 그냥 넘어간다(`lib/usage.ts`)
- **로그인한 화면은 요청 가로채기로 연다.** 이 앱은 데이터를 모두 브라우저에서 불러오므로(`/api/auth/me` → 목록), Playwright의 `page.route`로 `/api/auth/me`, `/api/results`, `/api/payslips` 등의 응답을 고정 데이터로 바꾸면 DB 없이 모든 화면이 열린다. 12/9~12/11에 CDP로 손으로 하던 방법과 같다
- **고정 데이터는 실제 규칙 코드로 만든다.** `checkContract`·`checkPayslip`의 결과를 써야 `version`이 맞고, 규칙이 바뀌어도 데이터가 따라온다
- **프로덕션 빌드로 돌린다.** Next 문서의 권고이고 번들 측정도 같은 빌드로 한다. `webServer`에 `next build && next start -p 3210`(사용자의 3000번과 겹치지 않게)
- **모바일 크기 하나로.** Chromium, 폭 390px 안팎(`max-w-md` 한 단 화면). 브라우저를 늘리지 않는다
- **글자가 아니라 역할로 찾는다.** `getByRole`, `getByLabel`을 먼저 쓰고, 문구는 꼭 필요한 곳만 확인한다. 문구가 16곳에 흩어져 있어 문구에 묶으면 R2에서 테스트가 먼저 깨진다

### 3.2 화면 시나리오 (`e2e/*.spec.ts`)

| 번호 | 시나리오 | 방식 | 지켜 주는 작업 |
|---|---|---|---|
| E1 | 랜딩 → 샘플 체험 → 샘플 고르기 → 분석 → 확인 → 결과(단계 막대 1/3 → 3/3) | 실제 서버(모의 AI) | P2, R3, R7 |
| E2 | 확인 화면에서 시급·근무시간 고치기 → 결과가 바뀜. 고친 직후 새로고침해도 값이 남음 | 실제 서버 | R3, P7 |
| E3 | 사진 파일 올리기 → 분석 → 확인. PDF를 올릴 때만 pdf.js 조각을 받는지 | 실제 서버 | 번들, R5 |
| E4 | 로그인 전의 `/home`, `/my`, `/issues`, `/my/[id]`: 로그인 안내가 보임 | 실제 서버 | R2, P3 |
| E5 | 홈(기록 있음): 요약과 알바 소식 | 가로채기 | R2, P5 |
| E6 | 사장님께 말할 것: 목록 → 상세 → 문장 복사 → 해결됐어요(보낸 요청 본문 확인) → 목록에 반영 | 가로채기 | R2, P5 |
| E7 | 마이: 목록 → 계약서 상세 → 지우기(보낸 요청 확인) → 목록에서 사라짐 | 가로채기 | R2, P5, P6 |
| E8 | 계약 내용 고치기 `/my/[id]/edit` → 저장(보낸 본문 확인) | 가로채기 | R2, R3 |
| E9 | 급여명세서 대조 `/my/[id]/payslip`: 올리기 → 확인 → 결과 → 저장한 결과 다시 보기 | 추출은 실제 서버, 나머지 가로채기 | R2, P1 |
| E10 | 설정에서 로그아웃 → 모든 탭이 로그인 전 화면. 탈퇴도 같은 확인 | 가로채기 | P3 |
| E11 | 홈 → 사장님께 말할 것 → 마이로 옮기는 동안 `/api/auth/me`, `/api/results`, `/api/payslips` 요청 수를 센다 | 가로채기 | P3, P5의 전후 수치 |
| E12 | 주요 화면 8~10장 캡처 비교(`toHaveScreenshot`) | 둘 다 | "화면을 바꾸지 않는다"의 근거 |

E12에서 주의할 것:
- 애니메이션을 끈다(`animations: "disabled"`). `CountUp`, `Reveal`, 마스코트, 분석 중 화면이 움직인다
- 시계를 고정한다(`page.clock`). 저장한 날짜와 "오늘" 기준 문구가 있다
- 캡처는 OS마다 달라서 맥에서 만든 기준 그림은 맥에서만 맞는다. 로컬에서만 돌리고, CI에 넣을 때는 다시 정한다(질문 7)
- 서버가 날짜로 내용을 정하는 화면(랜딩의 최저임금 연도, 알바 소식)은 캡처 대상에서 뺀다

### 3.3 서버 테스트 (vitest, `app/api/**/route.test.ts`)

가로채기 방식은 서버 라우트를 지나가지 않는다. 서버 쪽 리팩토링(R1, R4, R5)은 라우트 함수를 vitest에서 직접 불러 지금 응답을 고정한다. `@/lib/db`와 `@/lib/session`은 `vi.mock`으로 바꾼다.

| 번호 | 내용 | 지켜 주는 작업 |
|---|---|---|
| S1 | 저장·조회·삭제·해결됐어요·탈퇴·운영자 라우트의 상태 코드, 오류 코드와 문구, `Cache-Control` 헤더. `results/[id]`에만 `no-store`가 없는 지금 상태도 그대로 고정한다 | R1 |
| S2 | 카카오·구글 로그인 시작과 콜백: state 불일치, 토큰 실패, 성공 시 쿠키와 이동 주소 | R4 |
| S3 | Claude 호출 옵션(모델, `max_tokens`, 사고 설정, 중단 사유 처리)을 SDK를 가짜로 바꿔 확인 | R5 |

S1은 PR 5, S2·S3은 PR 8에서 리팩토링 커밋보다 먼저 넣는다.

### 3.4 같이 넣는 설정

- `vitest.config.ts`를 만들어 `.claude/**`와 `e2e/**`를 뺀다. vitest의 기본 대상에 `*.spec.ts`가 들어 있어, 빼지 않으면 `npm test`가 Playwright 파일을 돌리려다 실패한다
- `eslint.config.mjs`와 `tsconfig.json`에서 `.claude`를 뺀다(R10). 지금은 메인 폴더에서 `eslint .`가 worktree 44개를 훑느라 5분 안에 끝나지 않는다
- `.gitignore`에 `/test-results/`, `/playwright-report/`를 넣는다. 캡처 기준 그림(`e2e/**/*-snapshots/`)은 커밋한다
- `package.json`에 `test:e2e`, `test:e2e:update`(기준 그림 갱신), `size`(아래)를 넣는다
- `scripts/bundle-size.mjs`: 빌드 뒤 `.next/server/app/*.html`에서 `<script src>`를 모아 페이지별 원본·gzip 합계를 낸다. 4장의 기준값을 이 방법으로 쟀다(임시 스크립트라 저장소에는 아직 없다)

### 3.5 PR 1에서 먼저 확인할 것

- 빈 값으로 넘긴 Supabase 환경변수가 `.env.local`보다 우선하는지. worktree에는 `.env.local`이 없으니 여기서는 그냥 비어 있다. 메인 폴더에서 돌릴 때가 문제다
- 프로덕션 빌드에서 로그인 쿠키가 `secure`다(`lib/session.ts`). 가로채기 방식은 쿠키를 쓰지 않아 영향이 없지만, 실제 쿠키로 도는 테스트를 넣게 되면 localhost에서 실리는지 본다
- 모의 AI 추출은 1.5초 기다린다. 대기 시간을 테스트에 박지 말고 화면이 바뀔 때까지 기다린다
- `/api/visit` 방문 기록은 막는다(`page.route`)
- 빌드 한 번에 걸리는 시간. 길면 개발 중에는 `next dev`를 쓰는 설정을 따로 둔다
- worktree의 `node_modules`는 메인 폴더 것을 `cp -c -R`로 복제한다(심볼릭 링크는 `next`가 실패)

## 4. 기준 수치 (고치기 전, `origin/main` `e5f3fba`)

PR 설명의 "전"에 쓴다. 프로덕션 빌드, gzip 기준.

| 페이지 | 첫 로드 JS | 비고 |
|---|---|---|
| 모든 페이지 공통 | 172KB (8개 파일, 원본 560KB) | React·Next 런타임. 39KB는 구형 브라우저용 폴리필 |
| `/` | 188KB | |
| `/home` | 191KB | |
| `/check`, `/check/sample` | 216KB | |
| `/my`, `/issues` | 192KB | |
| `/my/settings` | 222KB | zod 포함 |
| `/my/[id]` | 224KB | zod 포함 |
| `/my/[id]/payslip/[pid]` | 230KB | zod 포함 |
| `/my/[id]/payslip` | 241KB | zod 포함(여기는 필요) |
| `/my/[id]/edit` | 206KB | |
| `/issues/[id]` | 211KB | |
| `/admin` | 201KB | |

| 항목 | 값 |
|---|---|
| zod 조각 | 32,371바이트(gzip) |
| CSS | 26KB(gzip), 파일 하나 |
| `/check/sample` 썸네일 6장 | 약 1.4MB(장당 199~280KB, 1200×1600 원본) |
| pdf.js | 1.66MB(gzip 507KB), PDF를 고를 때만 받음 |
| `ConfirmScreen.tsx` | 1,112줄(본체 함수 약 810줄) |
| `AdminDashboard.tsx` / `UploadScreen.tsx` / `PayslipConfirm.tsx` / `ui.tsx` | 765 / 482 / 467 / 379줄 |
| `fail` 도우미 정의 | 8곳 |
| `useAuth()` 호출 | 14곳 |
| 불러오기 패턴 복사 | 9개 화면 |
| "불러오고 있어요" 문구 | 16곳 |
| `useMemo`·`useCallback`·`memo` | 0곳 |
| 화면 이동 시 요청 수 | E11에서 잰다 |

## 5. 진단 항목

### 성능

| 번호 | 파일 | 문제 | 방향 | 우선 | 난이도 |
|---|---|---|---|---|---|
| P1 | `components/payslip-progress.ts`, `components/my/{Withdraw,ContractDetail,SavedPayslip}.tsx`, `components/PayslipConfirm.tsx` | 저장소 지우기 함수만 쓰는 세 화면이 zod(32KB)를 받는다. `PayslipConfirm`은 `EARNING_KINDS` 상수 때문에 `lib/payslip-schema.ts` 전체를 끌어온다 | 지우기 함수와 항목 상수를 zod 없는 파일로 분리 | 상 | 하 |
| P2 | `components/UploadScreen.tsx:226`, `public/samples/*` | 170px 썸네일 6개가 원본 1.4MB를 받는다 | 썸네일만 `next/image`(`sizes`)나 줄인 파일로. 클래스 그대로 | 상 | 하 |
| P3 | `components/AuthArea.tsx`(`useAuth`)와 쓰는 14곳 | `/api/auth/me`를 기다린 뒤에야 목록을 요청한다. 훅마다 따로 요청한다 | 결과를 탭 안에서 공유, 목록 요청을 동시에 시작(401이면 로그인 전) | 상 | 중 |
| P4 | `vercel.json` 없음, `lib/db.ts` | 함수 지역과 DB 지역이 다를 수 있다 | 질문 2의 답에 따라 지역 맞춤 | 상(다르면) | 하 |
| P5 | `components/issues/load.ts`, `home/HomeScreen.tsx`, `issues/IssuesScreen.tsx`, `my/MyScreen.tsx` | 세 탭이 같은 두 목록을 각자 처음부터 받는다. `MyScreen`의 `fetchList`는 `fetchIssueSources`와 같다 | 공유 저장소에 두고 먼저 보여 준 뒤 갱신 | 중 | 중 |
| P6 | `components/my/ContractDetail.tsx`, `app/api/payslips/route.ts`, `lib/payslip-results.ts` | 계약서 하나를 보려고 대조 결과 100개를 받는다. `getPayslipResult`가 DB를 두 번 부른다 | `?contractId=` 조건, 조회 합치기(질문 5) | 중 | 하 |
| P7 | `components/App.tsx:120`, `PayslipFlow.tsx`, `ConfirmScreen.tsx` | 키 입력마다 진행 상태 전체를 `sessionStorage`에 쓰고 카드 6개를 다시 그린다 | 저장을 늦추고 `pagehide`에서 즉시 저장. 카드 메모는 R3 뒤 | 중 | 중 |
| P8 | `lib/daily-limit.ts` | 개수만 필요한데 줄을 받는다 | `Prefer: count=exact` | 하 | 하 |

### 리팩토링

| 번호 | 파일 | 문제 | 방향 | 우선 | 난이도 |
|---|---|---|---|---|---|
| R1 | `app/api/**/route.ts`, `lib/upload-request.ts`, `lib/saved-results.ts` | `fail` 8곳, `pick` 2곳, UUID 정규식 3곳, JSON 본문 확인 2곳, 같은 요청 스키마 2곳 | `lib/api-response.ts`로 모음. `results/[id]`의 `no-store` 차이는 유지 | 상 | 하 |
| R2 | P3의 9개 화면 | `useAuth → useEffect(alive) → 상태 유니언`과 로딩·로그인·오류 마크업이 복사돼 있다 | `useLoaded` 훅과 `LoadingNote`, `LoginGate` 조각 | 상 | 중 |
| R3 | `components/ConfirmScreen.tsx` | 810줄 함수에 카드 6개와 판단 로직이 섞여 있다. 208행 분기는 201행에서 걸러져 실행되지 않는다 | `attention` 계산을 순수 함수로 빼 테스트 → 카드별 컴포넌트 | 상 | 상 |
| R4 | `app/api/auth/{kakao,google}/**`, `lib/kakao.ts`, `lib/google.ts` | 콜백 둘이 거의 같다. 공통 도우미가 `lib/kakao.ts`에 있다 | `lib/oauth-state.ts`와 공통 콜백 처리 | 중 | 하 |
| R5 | `lib/extract.ts`, `lib/payslip-extract.ts`, `lib/explain.ts` | `toContentBlock`과 호출 옵션 중복, 규칙 id 하드코딩 | 공통 호출 함수, 규칙 id는 `rules`에서 | 중 | 하 |
| R6 | 여러 곳 | `toNumber` 2, `koreanDate` 4, `savedOn` 2, `KST_OFFSET_MS` 4, `DAY_MS` 3, `WEEKDAYS` 3, `STATUS_ORDER` 3, `contractDays` 2, `VERCEL_ENV` 기본값 2, 뜻이 다른 `MAX_PAGES` 2 | `lib/kst.ts`, `lib/format.ts`. 문구가 다른 `WAGE_TYPE`·`WAGE_CLAIM_NOTE`는 합치지 않는다 | 중 | 하 |
| R7 | `app/**/page.tsx` 7곳, `components/TabScreen.tsx` | 같은 `<main>` 클래스 7번, `Suspense`+`params` 5번, 누름 색 하드코딩 7번, 면책 문구 2곳 | `DetailScreen` 틀, 누름 색 CSS 변수 | 중 | 하 |
| R8 | `lib/min-wage-notice.ts`, `lib/samples.ts`(`FIRST_SAMPLE`), `components/my/summary.ts`(`CountKey`), `lib/dashboard.ts`(`periodStart`), `public/*.svg` 5개, `public/brand/` 6개 | 안 쓴다 | 삭제(질문 3) | 하 | 하 |
| R9 | `components/landing/Mascot.tsx`, `components/*.ts`, `lib/api-client.ts`, `components/saved-results-api.ts` | 랜딩 밖에서 쓰는 랜딩 파일, `components/`의 로직 파일, 두 가지 API 규칙, 서버·브라우저의 같은 함수 이름 | 위치와 이름 정리 | 하 | 중 |
| R10 | `eslint.config.mjs`, `tsconfig.json`, `AdminDashboard.tsx`, `UploadScreen.tsx` | 검사가 `.claude/worktrees`를 훑는다. 큰 파일 | 설정은 PR 1에서. 파일 분리는 마지막 | 중(설정) | 하 |

R6·R7·R9의 일부 개수는 로컬 `main`(25커밋 전)에서 센 것이다. 해당 PR을 시작할 때 다시 센다.

하지 않는 것: `/check` 단계 화면의 지연 로드(고유 코드가 44KB뿐), `/api/check`의 AI 설명 대기 단축(결과 화면 동작이 바뀐다).

## 6. PR 순서

PR마다 `npm test`, `npm run test:e2e`, 린트, 타입 검사, 빌드를 돌리고, PR 설명에 문제·측정·변경·결과를 적는다.

| PR | 구분 | 내용 | 커밋 | 운영 위험 |
|---|---|---|---|---|
| 1 | chore, test | 검사 설정, Playwright 도입, 로그인 없이 도는 흐름 | `chore: 린트·타입·테스트에서 .claude 제외` → `test: Playwright 설정` → `test: E1~E4` → `chore: 번들 크기 스크립트` | 없음(앱 코드 안 바뀜) |
| 2 | test | 로그인한 화면, 요청 수, 캡처 비교 | `test: 고정 데이터와 가로채기` → `test: E5~E10` → `test: E11 요청 수` → `test: E12 캡처` | 없음 |
| 3 | perf | 번들과 이미지 | `perf: P1` → `perf: P2` → (`perf: P4`) | 낮음 |
| 4 | refactor | 정리 | `refactor: R8` → `refactor: R6` | 낮음 |
| 5 | test, refactor | API 응답 통일 | `test: S1` → `refactor: R1` | 낮음 |
| 6 | refactor, perf | 불러오기 계층 | `refactor: R2` → `perf: P3` → `perf: P5` → `perf: P6` | 중간 |
| 7 | refactor, perf | 확인 화면 | `test: attention 순수 함수` → `refactor: R3` → `perf: P7` | 중간 |
| 8 | test, refactor | 서버 공통화 | `test: S2, S3` → `refactor: R4` → `refactor: R5` | 중간(로그인) |
| 9 | refactor, perf | 마무리 | `refactor: R7` → `refactor: R9` → `refactor: R10` → `perf: P8` | 낮음 |

순서의 이유:
- PR 1·2가 먼저다. 뒤의 모든 PR이 이 테스트로 확인된다
- R2가 P3·P5보다 먼저다. 훅 한 곳에만 캐시를 넣으면 된다
- R3이 P7보다 먼저다. 카드가 나뉘어야 메모가 의미 있다
- PR 3~5는 서로 겹치지 않아 순서를 바꿔도 된다

### 세션을 나눠 동시에 할 때

PR 1, 3, 4, 5는 고치는 파일이 거의 겹치지 않아 세션 넷으로 동시에 할 수 있다. PR 2만 PR 1 뒤다(PR 1의 Playwright 설정과 `package.json` 위에 얹는다).

| PR | 고치는 곳 | 겹치는 곳 |
|---|---|---|
| 1 | 설정 파일, `package.json`, `e2e/`, `scripts/` | 없음(앱 코드를 안 고친다) |
| 3 | `components/payslip-progress.ts`, `components/my/*`, `PayslipConfirm.tsx`의 import, `UploadScreen.tsx`, `public/samples/` | PR 4와 `PayslipConfirm.tsx`(다른 줄) |
| 4 | `lib/`의 날짜·숫자 도우미, `rules/`, `ConfirmScreen.tsx`·`PayslipConfirm.tsx`의 `toNumber`, `public/` 삭제 | PR 3과 `PayslipConfirm.tsx`(다른 줄) |
| 5 | `app/api/**`, `lib/upload-request.ts`, `lib/saved-results.ts` | 없음 |

지킬 것:
- 병합은 1 → 2 → 3·4·5 순서. E12의 기준 그림을 3~5가 들어오기 전 코드에서 찍어야 "화면이 안 바뀌었다"의 근거가 된다
- PR 3~5의 브랜치에는 화면 테스트가 없다. PR 1·2가 병합되면 브랜치에 `main`을 받아 온 뒤 `npm run test:e2e`를 돌리고 나서 병합한다
- 세션마다 worktree를 `origin/main`에서 새로 만들고, 서버·CDP 포트를 서로 다르게 쓴다(PR 1은 3210)
- `package.json`은 PR 1(과 2)만 고친다
- PR 4가 `rules/` 바로 아래 파일을 고치면 `RULES_VERSION`과 지문을 올려야 한다(`rules.test.ts`). 버전이 바뀌면 저장된 결과의 표시가 달라질 수 있으니, 그 경우 `rules/`의 중복은 이 PR에서 빼고 질문으로 남긴다

### 12/18 본선과의 관계

작업과 병합을 나눠 본다. PR을 올리면 미리보기 주소가 따로 생겨서 운영 주소를 건드리지 않고 작업하고 확인할 수 있다.

- PR 1·2는 앱 코드를 바꾸지 않으니 언제 병합해도 된다
- PR 3~5는 범위가 좁고 테스트가 잡아 준다. 본선 전 병합을 권한다
- PR 6~8은 테스트 통과와 미리보기 확인 뒤 병합한다. 12/16부터 본선까지는 `main`에 구조 변경을 넣지 않기를 권한다(문제가 생겨도 알아채고 되돌릴 시간을 남긴다). 그때까지 못 끝낸 PR은 열어 두고 본선 뒤에 병합한다
- 문제가 생기면 Vercel에서 이전 배포로 되돌릴 수 있다
- PR 8의 로그인은 미리보기 주소에서 확인이 안 될 수 있다(질문 6). localhost에서 카카오·구글 둘 다 직접 로그인해 본다

## 7. 정할 것·질문

지금 필요한 것:

1. **12/18 전에 어디까지 병합할지.** 권고는 PR 1~5, PR 6~8은 12/15까지 끝난 것만
2. **Vercel 함수 지역과 Supabase 지역.** 두 대시보드에서만 볼 수 있다. 다르면 P4를 PR 3에 넣는다
3. **삭제 범위.** `public/`의 기본 SVG 5개는 지운다. `public/brand/` 로고 6개와 `lib/min-wage-notice.ts`는 쓸 계획이 있으면 남긴다
4. **메인 폴더의 커밋 안 된 변경.** `lib/claude.ts`의 기본 모델(opus → sonnet)과 `.vercelignore`. 의도한 것인지

해당 PR을 시작할 때 필요한 것:

5. (PR 6) 운영 DB에 `payslip_results.contract_id` 외래 키가 걸려 있는지. 코드 주석에 "연결 설정이 빠진 DB"가 나온다
6. (PR 8) 카카오·구글에 등록된 리디렉션 주소가 운영 주소와 localhost뿐인지
7. (PR 1) GitHub Actions로 린트·타입·vitest·빌드를 PR마다 돌릴지. 지금은 CI가 없다. 포트폴리오에는 도움이 되고, 화면 테스트는 캡처 기준 그림 때문에 로컬에만 둔다
8. (PR 6) 목록을 다시 불러오는 동안 "불러오고 있어요…" 대신 직전 데이터를 먼저 보여 줘도 되는지. 화면 모양은 같지만 로딩 문구가 덜 보인다
9. (PR 5) `app/api/results/[id]`에만 `Cache-Control: no-store`가 없는 것이 의도인지. 답이 없으면 그대로 둔다
10. 그대로 두는 차이: `WAGE_TYPE.other`의 "기타"와 "급여", `WAGE_CLAIM_NOTE` 문구 세 가지, 입력 칸 모서리(`squircle-xl`과 `rounded-xl`). 화면이 바뀌므로 이 작업에서는 건드리지 않는다
11. worktree 44개(43GB) 정리는 사용자가 정한다
