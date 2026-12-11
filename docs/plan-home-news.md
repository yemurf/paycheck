# 홈에 알바 소식 보이기 — 작업 계획

알바 소식 목록(`/news`)과 상세(`/news/:slug`)는 이미 배포돼 있는데, 홈과 랜딩 어디에도 그리로 가는 링크가 없어서 주소를 직접 쳐야만 볼 수 있다. 이 계획은 홈에 "알바 소식" 섹션을 넣어 소식이 보이게 하고, 목록·상세 화면을 12/11에 고친 시안에 맞춘다. **12/11에 N-0~N-8을 모두 만들었다**(기준 `main` `ba9f955`, 커밋·PR은 사용자가 한다). 남은 것: `docs/plan-home.md`(메인 폴더에만 있는 문서)의 7단계에 PR 번호 덧붙이기, PR 미리보기 주소에서 로그인 전·후 확인.

- 작성: 2026-12-11 (같은 날 사용자가 시안 "15"·"16"을 고쳐 다시 저장해서 2장, N-5, N-7, N-8을 보완했다)
- 기준 커밋: `main` `d3be246`(6b인 PR #24 병합 뒤). 아래 파일·함수 이름은 이때의 코드에서 확인했다
- 작업 공간: worktree `home-news`(브랜치 `worktree-home-news`). 이 문서도 여기에 있다. 브랜치는 아직 `b2e0b2b`에 있다. **시작 전에 사용자가 `git merge --ff-only origin/main`으로 `d3be246`까지 올린다**(Claude가 실행하면 권한 검사에서 거부된다)
- 시작 조건이던 6b 병합은 끝났다(12/11). 바로 시작할 수 있다
- 순서: 6b 병합(끝) → 이 작업 → F(전체 복사)

## 1. 지금 상태

| 있는 것 | 위치 |
|---|---|
| 소식 7개와 타입 `NewsItem` | `lib/news.ts`의 `NEWS` |
| 홈에 쓸 최신 n개 고르기 | `lib/news.ts`의 `latestNews(n)` (이미 있고 테스트도 있다. 쓰는 곳만 없다) |
| 목록 화면과 카드 | `app/news/page.tsx`, `components/news/NewsList.tsx` |
| 상세 화면 | `app/news/[slug]/page.tsx` |
| 홈 시안의 "알바 소식" 섹션 | `docs/design/home/home-mobile-with-records.png` 맨 아래 |

빠진 것: 홈의 섹션. `docs/plan-home.md` 7단계에 "홈에 최신 3개 섹션과 전체 보기"가 있었는데 PR #13에 들어가지 않았다. `DESIGN.md` 7단계 기록에도 "홈의 알바 소식은 내용이 생길 때까지 두지 않는다"가 그대로 남아 있다.

시안(`home-mobile-with-records.png`)의 모양:

- "사장님께 말할 것" 카드 아래, 참고용 안내 위
- 왼쪽에 제목 "알바 소식", 같은 줄 오른쪽에 회색 "전체 보기"
- 회색 카드 3개. 카드마다 제목과 요약 두 줄만 있고, `/news` 목록 카드의 "카테고리 · 언제" 줄은 없다

첫 방문 시안 두 장(`home-first.png`, `home-login-first-visit.png`)에는 소식 섹션이 없다.

### 12/11에 고친 시안 두 장

`docs/design/news/`의 두 파일이다(git에 없는 파일이라 메인 폴더 `/Users/yejin/Desktop/paycheck/docs/design/news/`에만 있다).

| 시안 | 전 | 고친 뒤 |
|---|---|---|
| "15 알바 소식 전체"(`디자인 · 알바 소식 · 전체@1x.png`) | ‹ 만 한 줄, 그 아래 큰 제목 "알바 소식", 부제 "바뀌는 법, 챙길 날짜, 받을 수 있는 돈을 모았어요." | **‹ 와 "알바 소식"이 한 줄.** 부제가 없다. 바로 아래가 칩이다 |
| "16 소식 상세"(`디자인 · 소식 상세@1x.png`) | ‹ 만 한 줄, 그 아래 "바뀌는 법 · 27년 1월 1일" 알약, 소식 제목 | **‹ 와 "바뀌는 법"(카테고리)이 한 줄.** 알약과 날짜가 없다. "한 줄 요약" 앞에 파란 아이콘이 생겼다 |

그대로인 것: 칩, 목록 카드(제목·요약·"카테고리 · 언제" 줄), 목록 아래 안내 두 줄, 상세의 본문과 버튼 둘.

## 2. 정한 것과 정할 것

| # | 내용 | 결정 | 영향 |
|---|---|---|---|
| 1 | 홈의 소식 섹션을 누구에게 보일지 | **로그인한 사람에게만**(사용자 확정, 12/11). 로그인했으면 저장한 계약서가 없어도 보인다. 로그인 전 홈에는 두지 않는다 | N-3 |
| 2 | 랜딩(`/`) 푸터에 "알바 소식" 링크 | **넣는다**(사용자 확정, 12/11) | N-4 |
| 3 | 카드의 "카테고리 · 언제" 줄 | **목록 카드에는 둔다**(고친 시안 "15"에 그대로 있다). **홈 카드에는 뺀다**(시안 "12 홈"대로, 기본안) | N-1의 `meta` |
| 4 | 소식 상세 맨 위 | **알약을 없애고, ‹ 오른쪽 같은 줄에 카테고리를 머리줄 글자로 적는다. 날짜는 지운다**(사용자 결정, 고친 시안 "16"). 본문에 시기가 이미 적혀 있다(소식 7개 모두 확인) | N-5 |
| 5 | 소식 목록 맨 위 | **‹ 와 "알바 소식"을 한 줄로. 부제는 지운다**(고친 시안 "15") | N-5 |
| 6 | "한 줄 요약" 앞 아이콘 | **넣지 않는다**(사용자 결정, 12/11). 고친 시안 "16"에는 채운 느낌표가 있지만 지금 상자 그대로 둔다 | N-5 |

1번과 2번을 같이 두면: 홈의 섹션은 로그인해야 보이지만, `/news` 주소 자체는 지금처럼 누구나 열 수 있고 로그인하지 않은 사람도 랜딩 푸터로 들어갈 수 있다. `/news`·`/news/:slug` 화면까지 로그인한 사람만 보게 막는 일은 이 계획에 없다(막으려면 `PUBLIC_PATHS`·사이트맵에서 빼고 화면에 로그인 확인을 넣는 다른 작업이다).

## 3. 데이터와 API

**새 API도 DB 변경도 없다.** 소식은 `lib/news.ts`에 코드로 있고, 홈은 빌드할 때 정해진 3개를 그대로 그린다. 개인정보처리방침, `PUBLIC_PATHS`, `app/sitemap.ts`도 바뀌지 않는다.

쓰는 데이터(이미 있는 것, 고치지 않는다):

```ts
// lib/news.ts
type NewsItem = {
  slug: string;        // 주소 /news/{slug}
  category: "바뀌는 법" | "신청 · 신고" | "청년 혜택";
  title: string;
  summary: string;
  body: string[];
  when: string;
  postedOn: string;    // YYYY-MM-DD. latestNews가 이 순서로 고른다
  checkedOn: string;
  source: { name: string; title: string; date?: string; url: string };
  action?: { label: string; href: string };
};
function latestNews(n: number): NewsItem[]; // 올린 날이 늦은 순서, 같은 날이면 파일에 적은 순서
```

홈이 이미 부르는 API(고치지 않는다. N-7에서 가짜 응답을 만들 때 이 모양을 쓴다):

| 요청 | 성공 응답(200) | 홈에서 쓰는 곳 |
|---|---|---|
| `GET /api/auth/me` | `{ data: { user: { id: string; name: string \| null } \| null } }` | `useAuth`. `user`가 `null`이거나 요청이 실패하면 로그인 전으로 본다 |
| `GET /api/results` | `{ data: { items: SavedSummary[] } }` | 저장한 계약서 목록. 하나 이상이면 `WithRecords`, 없으면 첫 방문 화면 |
| `GET /api/payslips` | `{ data: { items: SavedPayslipSummary[] } }` | 급여명세서 대조 결과. 실패해도 홈은 그대로 뜨고 한 줄로 알린다(`payslipsFailed`) |

실패 응답은 셋 다 `{ error: { message: string } }`와 상태 코드다. `/api/results`가 503이면 "저장 기능 준비 중"이라 오류 안내를 띄우지 않고, 그 밖의 실패면 "저장한 계약서를 불러오지 못했어요"와 "다시 불러오기"가 뜬다. `SavedSummary`는 `lib/saved-results.ts`, `SavedPayslipSummary`는 `lib/payslip-results.ts`에 있다.

N-3의 다섯 상태를 만드는 응답:

| 상태 | `/api/auth/me` | `/api/results` | `/api/payslips` |
|---|---|---|---|
| 1. 로그인 전 | `user: null` | 부르지 않음 | 부르지 않음 |
| 2. 계약서 없음 | 사용자 있음 | `items: []` | `items: []` |
| 3. 말할 것 있음 | 사용자 있음 | `issues`가 있는 계약서 1개 이상 | `items: []` |
| 4. 말할 것 없음 | 사용자 있음 | `issues: []`인 계약서 1개 | `items: []` |
| 5. 목록 오류 | 사용자 있음 | 500과 `{ error: { message } }` | 아무거나 |

새로 생기거나 바뀌는 컴포넌트의 props:

```ts
// components/news/NewsCard.tsx (새로)
type NewsCardProps = {
  item: Pick<NewsItem, "slug" | "title" | "summary" | "category" | "when">;
  heading: "h2" | "h3"; // /news 목록은 h2, 홈 섹션은 h3
  meta: boolean;        // "카테고리 · 언제" 줄을 보일지. 목록 true, 홈 false
};

// components/home/HomeNews.tsx (새로) — props 없음

// components/home/HomeScreen.tsx
function HomeScreen(props: { news: ReactNode }): JSX.Element;

// components/home/WithRecords.tsx — 6b 뒤의 props에 하나 더
{ name; items; payslips; payslipsFailed; news: ReactNode }

// components/home/FirstVisit.tsx
{ guest; name?; note?; news?: ReactNode }

// components/ui.tsx 의 ScreenHeader — prop 하나 더
{ title: string; onBack?; backHref?; children?; titleAs?: "h1" | "p" } // 기본 "h1". 소식 상세만 "p"
```

소식을 `ReactNode`로 넘기는 이유: `HomeScreen`·`WithRecords`는 `"use client"`라서, 이 파일들이 `lib/news.ts`를 직접 import하면 소식 7개의 본문 전체가 홈의 브라우저 번들에 들어간다. 서버 컴포넌트(`HomeNews`)가 그린 결과를 prop으로 넘기면 카드 3장의 HTML만 간다(`node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md`의 "Server Components passed as children or other props"). `FirstVisit`의 `note`가 이미 같은 방식이다.

## 4. 작업 단위

### N-0. 준비

- 할 일
  - 사용자가 이 worktree에서 `git merge --ff-only origin/main`을 실행한다(`d3be246`, 6b 포함). 이 문서는 git에 없는 파일이라 충돌하지 않는다. `git log -1`이 `d3be246`인지 확인하고 시작한다
  - `node_modules`는 12/11에 복제해 두었다(없으면 `cp -c -R /Users/yejin/Desktop/paycheck/node_modules node_modules`). `node_modules/.bin/next typegen`을 돌린다
  - `AGENTS.md`에 따라 Next 문서를 먼저 읽는다: 위의 서버·클라이언트 컴포넌트 문서, `cacheComponents` 안내
  - 6b 뒤의 `components/home/HomeScreen.tsx`·`WithRecords.tsx`를 다시 읽고 아래 줄 번호·props 이름을 맞춘다
- 완료 기준: `npm test`와 `npx tsc --noEmit`이 고치기 전에 통과한다

### N-1. 소식 카드를 한 곳으로 (`NewsCard`)

- 파일: `components/news/NewsCard.tsx`(새로), `components/news/NewsList.tsx`
- 할 일
  - `NewsList.tsx`의 카드(`<Link href="/news/{slug}" className="block squircle-3xl bg-zinc-100 p-4 …">` 안의 제목·요약·메타)를 `NewsCard`로 옮긴다
  - `heading`에 따라 제목 태그를 `h2`/`h3`로 바꾸고, `meta`가 false면 "카테고리 · 언제" 줄을 그리지 않는다
  - `NewsList`는 `<NewsCard item={item} heading="h2" meta />`로 바꾼다
  - `NewsCard.tsx`에는 `"use client"`를 쓰지 않는다(서버 컴포넌트인 `HomeNews`와 클라이언트 컴포넌트인 `NewsList`가 같이 쓴다). `lib/news.ts`에서는 타입(`import type`)과 `newsMeta`만 가져온다
- 완료 기준: `/news`의 카드 모양이 고치기 전과 똑같다(360px·390px에서 캡처해 비교, 칩 거르기와 카드 누르기가 그대로 된다). 머리줄은 N-5에서 바꾼다
- 주의: 글자 크기·색(`text-title3`, 요약 `zinc-700`, 메타 `zinc-600`)은 `DESIGN.md` "알바 소식" 절 그대로 옮긴다. 새 값을 만들지 않는다

### N-2. 홈 소식 섹션 (`HomeNews`)

- 파일: `components/home/HomeNews.tsx`(새로)
- 할 일
  - `const HOME_NEWS_COUNT = 3;` `latestNews(HOME_NEWS_COUNT)`로 고른다
  - 고른 것이 0개면 `null`을 돌려 섹션 전체를 그리지 않는다(제목만 남지 않게)
  - 모양: `<section className="mt-12">` 안에 한 줄(`flex items-center justify-between`)로 `<h2 className="text-title2">알바 소식</h2>`와 오른쪽 `<Link href="/news">전체 보기</Link>`. 그 아래 `<ul className="mt-4 space-y-4">`에 `<NewsCard heading="h3" meta={false} />` 3개
  - "전체 보기" 링크: `text-body-sm`·`zinc-600`, 누르는 영역 44px(`inline-flex min-h-11 items-center`), `aria-label="알바 소식 전체 보기"`
  - `"use client"`를 쓰지 않는다. 파일 위에 이유를 한 줄 적는다(클라이언트 파일이 되면 소식 본문 전체가 홈 번들에 들어간다)
- 완료 기준: 섹션에 최신 3개가 `latestNews` 순서대로 나오고, 카드를 누르면 `/news/{slug}`, "전체 보기"를 누르면 `/news`가 열린다
- 주의
  - 같은 화면에 "전체 보기"가 둘이다("사장님께 말할 것"의 `/issues`, 소식의 `/news`). 화면 읽기 프로그램에서 구분되게 `aria-label`을 꼭 붙인다. 보이는 글자("전체 보기")가 이름 안에 들어 있어야 한다
  - "전체 보기"는 파란색으로 하지 않는다. 주된 다음 행동이 아니다(`DESIGN.md` 4장)
  - 카드 사이 간격은 시안에서 12px쯤으로 보이지만 `DESIGN.md` 기준(16px)을 따른다

### N-3. 홈에 끼우기

- 파일: `app/home/page.tsx`, `components/home/HomeScreen.tsx`, `components/home/WithRecords.tsx`, `components/home/FirstVisit.tsx`
- 할 일
  - `app/home/page.tsx`: `<HomeScreen news={<HomeNews />} />`
  - `HomeScreen`: `news` prop을 받아 **로그인한 상태에만** 넘긴다. `WithRecords`와, 로그인한 사람의 `<FirstVisit guest={false} …>`(계약서 없음, 목록 오류)에 넘기고, 로그인 전의 `<FirstVisit guest />`와 불러오는 중(로고만 보이는 상태)에는 넘기지 않는다
  - `WithRecords`: "사장님께 말할 것" `<section>` 다음, `<HomeDisclaimer />`를 감싼 `<div className="mt-8">` 앞에 `{news}`
  - `FirstVisit`: 파란 안내 상자가 들어 있는 `<section className="mt-12">` 다음, "계약서를 아직 못 받았나요?" 묶음 앞에 `{news}`. `news`가 없으면(로그인 전) 아무것도 그리지 않는다
- 완료 기준: 아래 다섯 상태가 표와 같고, 원래 있던 내용의 순서와 간격은 그대로다

  | 상태 | 소식 섹션 |
  |---|---|
  | 1. 로그인 전 | **없음** |
  | 2. 로그인했지만 저장한 계약서 없음 | 있음 |
  | 3. 저장한 계약서가 있고 말할 것이 있음 | 있음 |
  | 4. 저장한 계약서가 있고 말할 것이 없음(빈 상태 문구) | 있음 |
  | 5. 로그인했는데 저장한 계약서를 불러오지 못함("다시 불러오기" 안내) | 있음 |

- 주의
  - 로그인 여부는 브라우저에서 안다(`useAuth`). 서버가 보낸 HTML에는 로그인과 상관없이 소식 카드 3장이 들어 있고, 화면에 그릴지만 `HomeScreen`이 정한다. 소식은 공개된 글이라 괜찮다. 로그인한 사람에게만 보여야 하는 **비밀 내용**을 이 방식으로 넣으면 안 된다
  - 로그아웃하면 홈이 로그인 전 화면으로 바뀌면서 섹션도 같이 사라져야 한다
  - `HomeScreen`·`WithRecords`·`FirstVisit`는 `lib/news.ts`를 import하지 않는다. 소식은 `news` prop으로만 들어온다
  - 불러오는 중에 소식만 먼저 보였다가 위 내용이 나타나며 밀리면 안 된다. 그래서 로딩 상태에는 넣지 않는다
  - 6b가 `WithRecords`에 `payslips`·`payslipsFailed`를 더했다. 6b가 병합된 코드 위에서 prop을 더한다

### N-4. 랜딩 푸터 링크 (정할 것 2번)

- 파일: `components/landing/Footer.tsx`
- 할 일: "안내" 묶음 맨 위에 `<Link href="/news" className={LINK}>알바 소식</Link>`
- 완료 기준: 랜딩 푸터에서 "알바 소식"을 누르면 `/news`가 열린다. 모바일 2열과 `md` 3열에서 줄이 틀어지지 않는다
- 주의: `/news`의 ‹ 버튼은 늘 `/home`으로 간다. 랜딩에서 들어와도 ‹ 를 누르면 랜딩이 아니라 홈이 열린다. 이번에는 그대로 둔다

### N-5. 목록·상세를 고친 시안에 맞추기 (정한 것 4·5번)

- 파일: `components/ui.tsx`(`ScreenHeader`), `app/news/page.tsx`, `app/news/[slug]/page.tsx`, `components/news/NewsList.tsx`, `components/news/BackLink.tsx`(지움), `lib/news.ts`(글 쓰는 규칙 주석만)
- 할 일
  - **머리줄 컴포넌트**: 새 시안의 머리줄(‹ 와 굵은 글자 한 줄)은 다른 화면이 쓰는 `ScreenHeader`와 같은 모양이다. 새로 만들지 않고 `ScreenHeader`를 쓴다. `titleAs?: "h1" | "p"`(기본 `"h1"`)를 더해, `"p"`면 같은 모양(`text-title2`)의 `<p>`로 그린다
  - **목록**(`app/news/page.tsx`): `<BackLink>`·`<h1>`·부제 `<p>`를 `<ScreenHeader title="알바 소식" backHref="/home" />` 하나로 바꾼다. `main`의 위 여백을 `pt-4`에서 `pt-6`으로(`ScreenHeader`를 쓰는 `/issues`와 같게). `NewsList`의 칩 줄 `mt-6`은 뺀다(머리줄의 `mb-6`이 간격이다)
  - **상세**(`app/news/[slug]/page.tsx`): `<BackLink>`를 `<ScreenHeader title={item.category} titleAs="p" backHref="/news" />`로 바꾸고, 알약(`<p className="inline-block rounded-full bg-zinc-100 …">{newsMeta(item)}</p>`)을 지운다. `<article>`의 `mt-2`와 `h1`의 `mt-3`은 뺀다. `main`의 `pt-4`는 `pt-6`으로
  - **"한 줄 요약" 상자**는 고치지 않는다(아이콘을 넣지 않기로 했다)
  - `components/news/BackLink.tsx`는 쓰는 곳이 없어지면 지운다(`grep -rn "BackLink" app components`로 확인)
  - `lib/news.ts` 맨 위 규칙에 한 줄을 더한다: "상세 화면에는 `when`이 보이지 않는다. 언제부터·언제까지인지는 본문에 꼭 적는다"
- 완료 기준
  - 목록 맨 위가 "‹ 알바 소식" 한 줄이고 부제가 없다
  - 상세 맨 위가 "‹ 바뀌는 법"처럼 한 줄이고 알약과 날짜가 없다. 소식 7개 모두 본문만 읽어도 언제 일인지 알 수 있다
  - 화면마다 `h1`이 하나다: 목록은 "알바 소식", 상세는 소식 제목
  - ‹ 는 목록에서 `/home`, 상세에서 `/news`로 간다(전과 같다). 누르는 영역은 44px
  - `npm run build` 결과에서 `/news`와 `/news/[slug]` 7개가 전처럼 미리 만들어지고, 없는 slug(`/news/no-such`)는 404다
- 주의
  - **`BackHeader`를 쓰지 않는다.** `BackHeader`는 "들어온 화면으로 돌아가기"(`router.back()`)라서 홈 → 상세 → ‹ 가 홈으로 가는 장점이 있지만, 소식은 검색과 공유 링크로 밖에서 바로 들어오는 공개 화면이다. 그 경우 ‹ 를 누르면 페이체크 밖(검색 결과, 카카오톡)으로 나가 버린다. 가는 곳이 정해진 `backHref`를 쓴다
  - **`ui.tsx`는 모든 화면이 쓰는 파일이다.** `titleAs`의 기본값을 `"h1"`로 두어 다른 화면이 달라지지 않게 한다. `ScreenHeader` 밖은 건드리지 않는다(F가 같은 파일의 `CopyMessage`를 고칠 수 있다)
  - 상세에서 카테고리를 `h1`으로 두지 않는다. 화면 읽기 프로그램과 검색이 읽는 이 화면의 제목은 소식 제목이어야 한다. 그래서 `titleAs="p"`다
  - 카테고리 글자는 ‹ 링크 밖에 있다(`ScreenHeader`가 원래 그렇다). ‹ 의 이름은 "뒤로" 그대로다
  - 머리줄 아래 간격은 시안에서 목록 32px쯤, 상세 44px쯤으로 보이지만 `ScreenHeader`의 24px(`mb-6`)을 따른다. 다른 화면과 같아야 해서다. N-7에서 시안과 나란히 보고 어색하면 사용자에게 보여 주고 정한다
  - 부제는 화면에서만 지운다. `metadata.description`(검색 결과에 나오는 설명)은 그대로 둔다
  - `when`은 데이터에서 지우지 않는다. 목록 카드가 계속 쓴다. `newsMeta`도 목록 카드(`NewsCard`의 `meta`)가 쓴다
  - 앞으로 소식을 더할 때 본문에 시기를 빼먹으면 상세에서 알 길이 없다. 테스트로는 잡을 수 없어서 규칙 주석과 `DESIGN.md`의 "글 쓰는 기준"에 적어 둔다
  - 새 시안과 계속 다르게 두는 것(이미 `DESIGN.md`에 적혀 있다): 목록 카드의 날짜 표기("26년 12월 10일" 대신 "2026년 12월 10일부터"), 주 버튼의 화살표 대신 `ExternalLink`, 보조 버튼의 회색 채움 대신 흰 바탕·테두리, 본문의 "6만 원" 대신 계산한 금액
  - `generateMetadata`(탭 제목, 설명)와 `export const instant = false`는 고치지 않는다

### N-6. 테스트

- 파일: `lib/news.test.ts`
- 할 일: `latestNews`에 경우를 더한다
  - `latestNews(0)`은 빈 배열
  - `latestNews(NEWS.length + 5)`는 전체(길이가 `NEWS.length`)
  - 돌려준 소식의 slug가 겹치지 않고 모두 `findNews`로 찾아진다(홈 카드의 링크가 404가 되지 않는다)
- 완료 기준: `npm test` 전체 통과, `npx tsc --noEmit`·`npm run lint`·`npm run build` 통과
- 주의: 이 저장소에는 컴포넌트를 그려 보는 테스트 환경(jsdom)이 없다. 화면은 N-7에서 눈으로 확인한다

### N-7. 화면 확인

- 방법: `next dev -p 3111`과 헤드리스 Chrome CDP. 로그인 상태와 목록은 `Page.addScriptToEvaluateOnNewDocument`로 `window.fetch`의 `/api/auth/me`, `/api/results`, 6b가 더한 급여명세서 목록 주소에 가짜 응답을 준다
- 완료 기준
  - N-3의 다섯 상태를 360px·390px 폭에서 캡처했고 화면이 가로로 넘치지 않는다
  - 긴 제목("4시간 일하는 날은 쉬는 시간 없이 끝낼 수 있어요")이 두 줄로 넘어가도 카드가 깨지지 않는다
  - 키보드 Tab으로 "전체 보기"와 카드 3개에 차례로 닿고 초점 표시가 보인다
  - 홈 → 카드 → 상세 → ‹ → 목록 → ‹ → 홈이 끊기지 않는다
  - 목록과 상세를 390px로 캡처해 고친 시안 두 장(`/Users/yejin/Desktop/paycheck/docs/design/news/`)과 나란히 본다: 머리줄 한 줄, 부제 없음, 알약 없음
  - 상세 화면 7개를 모두 열어 머리줄과 제목 사이 간격을 본다. 세 카테고리("바뀌는 법", "신청 · 신고", "청년 혜택") 모두 한 줄에 들어간다
  - `ScreenHeader`를 쓰는 다른 화면 하나(예: `/no-contract`)를 열어 머리줄이 전과 같은지 본다
  - PR의 Vercel 미리보기 주소에서 로그인하지 않고 `/home`을 열면 섹션이 없고, 로그인하면 보인다. 랜딩 푸터의 "알바 소식"은 로그인 없이도 `/news`를 연다

### N-8. 기록

- 파일: `DESIGN.md`, `docs/plan-home.md`(git에 없는 문서, 메인 폴더 `/Users/yejin/Desktop/paycheck/docs/`에만 있다)
- 할 일
  - `DESIGN.md` "알바 소식" 절에 홈 섹션 기준을 더한다: 위치, 제목 줄과 "전체 보기", 카드 3개, 메타 줄 없음, 제목 `h3`, 카드 모양은 `NewsCard` 한 곳
  - `DESIGN.md` "7단계. 홈의 세 상태와 사장님께 말할 것"의 "홈의 '알바 소식'은 내용이 생길 때까지 두지 않는다"를 지우거나 넣은 단계 번호로 바꾸고, 11장에 새 단계를 더한다(시안과 다르게 한 곳: 로그인했으면 저장한 계약서가 없는 첫 방문 화면에도 넣음. 로그인 전에는 두지 않음)
  - `DESIGN.md` "알바 소식" 절을 고친 시안에 맞춘다
    - 첫 항목("하단 탭 없이 제목 위 한 줄에 ‹ 버튼만 둔다")을 "머리줄은 `ScreenHeader`: ‹ 와 글자 한 줄. 목록은 '알바 소식', 상세는 카테고리"로. 가는 곳이 정해진 링크를 쓰는 이유(공개 화면)도 적는다
    - **상세** 항목: 알약과 날짜가 없고, 카테고리는 머리줄에(`h1`이 아니라 `p`)
    - 목록의 부제를 뺐다는 것
    - "시안과 다르게 한 곳"에 더한다: "한 줄 요약" 앞 느낌표 아이콘은 넣지 않았다(사용자 결정), 머리줄 아래 간격은 24px
    - "글 쓰는 기준"에 "시기는 본문에 꼭 적는다(상세에는 날짜가 따로 나오지 않는다)"를 더한다
  - `docs/plan-home.md`의 표와 7단계 "완료(12/11, PR #13)"에 "홈 섹션은 PR #(이 PR 번호)"를 덧붙인다
- 완료 기준: `DESIGN.md`에서 "소식"으로 찾았을 때 "두지 않는다"는 말이 남아 있지 않다
- 주의: 6b도 `DESIGN.md`를 고쳤다. 6b가 병합된 내용 위에 더한다

## 5. 놓치기 쉬운 것

1. **6b가 들어간 코드 위에서 한다.** 6b(PR #24)가 `HomeScreen.tsx`(목록 불러오기를 `fetchIssueSources`로 바꿈)와 `WithRecords.tsx`(props, 빈 상태, "전체 보기" 위치)를 크게 고쳤다. `origin/main`을 합치지 않고 시작하면 충돌한다. F도 홈을 건드릴 수 있어서 이 PR이 병합된 뒤에 시작한다.
2. **홈에 뜨는 3개는 사실상 고정이다.** 지금 소식 7개의 `postedOn`이 모두 `2026-12-10`이라 파일에 적은 순서대로 앞의 셋(휴게시간, 최저시급, 근로장려금)이 나온다. 시안의 셋째(3.3% 환급)와 다르지만 시안은 예시다. 순서를 바꾸려면 `NEWS` 배열의 순서를 바꾸는데, `/news` 목록 순서도 같이 바뀐다.
3. **기간이 지난 소식이 홈에 걸린다.** 근로장려금 소식은 2027년 3월 15일이 지나면 낡는다. 목록 안쪽에 있을 때보다 홈에 있으면 훨씬 눈에 띈다. `lib/news.ts` 위의 규칙("신청 기간이 지난 소식은 고치거나 지운다")대로 그때 고친다. 자동으로 숨기는 기능은 이번에 만들지 않는다.
4. **상세의 ‹ 는 홈이 아니라 목록으로 간다.** ‹ 옆에 카테고리를 적어도(N-5) 가는 곳은 그 카테고리가 아니라 목록 전체다. 홈 카드에서 바로 상세로 들어가도 ‹ 를 누르면 `/news`가 열린다. "들어온 화면으로 돌아가기"로 바꾸지 않는 이유는 N-5의 주의에 적었다(밖에서 들어온 사람이 페이체크 밖으로 나간다).
5. **목록의 칩이 남아 있을 수 있다.** `/news`에서 "청년 혜택"을 고른 적이 있으면(같은 탭, `sessionStorage`의 `pc_news_filter`) 홈의 "전체 보기"로 들어가도 그 칩이 고른 채로 열려, 홈에서 본 소식이 안 보일 수 있다. 칩이 눈에 보여서 그대로 둔다.
6. **제목 단계.** 홈은 `h1`(인사) → `h2`(섹션) → `h3`(카드 제목), `/news`는 `h1` → `h2`(카드 제목)다. 카드를 한 컴포넌트로 합치면서 태그를 하나로 고정하지 않는다. 상세는 머리줄의 카테고리가 `p`, 소식 제목이 `h1`이다.
7. **`/news`에는 하단 탭이 없다.** 홈에서 넘어가면 탭이 사라지고 ‹ 로만 돌아온다. 원래 그렇게 만든 화면이라 그대로 둔다.
8. **`"use client"`를 붙이지 않는다.** `HomeNews.tsx`나 `NewsCard.tsx`에 붙이면 겉보기에는 똑같이 돌지만 소식 본문이 홈 번들에 들어간다. `components/button-styles.ts`처럼 파일 위에 이유를 적어 둔다.
9. **로그인 전 홈에는 섹션이 없어야 한다.** 확인할 때 로그인한 화면만 보지 않는다. 처음 오는 사람과 심사위원은 로그인 전 상태를 보므로, 이들이 소식을 보는 길은 랜딩 푸터뿐이다. 시연할 때는 로그인한 상태로 홈을 보여 준다.

## 6. 하지 않는 것

- 소식 내용 더하기·고치기, DB로 옮기기, 반자동 수집(`docs/plan-home.md`의 "나중" 단계)
- 하단 탭에 소식 탭 더하기
- 상세 ‹ 의 목적지 바꾸기, 기간 지난 소식 자동 숨김
- 커밋·push·PR 올리기(사용자가 한다. PR 설명 초안과 명령만 건넨다)
