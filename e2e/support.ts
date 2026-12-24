import path from "node:path";
import { test as base, expect, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { SESSION_COOKIE, signToken } from "../lib/session";
import { E2E_SESSION_SECRET } from "./env";
import { FakeServer } from "./fake-server";
import { NOW, seed, USER, type ContractRow, type PayslipRow, type User } from "./fixtures";

// 화면 테스트가 같이 쓰는 것들. 테스트 파일은 @playwright/test 대신 여기서 test와 expect를 가져온다.

export { expect };

export const test = base.extend<{ allowCspBlocks: boolean; guard: void; api: FakeServer }>({
  allowCspBlocks: [false, { option: true }],
  // 모든 테스트에 저절로 붙는다
  guard: [
    async ({ page, allowCspBlocks }, use) => {
      // 화면에서 잡히지 않은 오류가 하나라도 나면 그 테스트는 실패다
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      // CSP(next.config.ts)가 우리 화면의 무언가를 막아도 실패다. 일부러 막히는지 보는 테스트(csp.spec.ts)만 이 검사를 끈다
      page.on("console", (message) => {
        if (allowCspBlocks || message.type() !== "error") return;
        if (message.text().includes("Content Security Policy")) errors.push(message.text());
      });
      // 방문 기록(components/VisitBeacon.tsx)은 서버에 보내지 않는다. 탭마다 한 번 가서, 그대로 두면 분당 요청 한도(lib/rate-limit.ts)를 테스트가 쓴다
      await page.route("**/api/visit", (route) => route.fulfill({ status: 204 }));
      await use();
      expect(errors, "화면에서 잡히지 않은 오류").toEqual([]);
    },
    { auto: true },
  ],
  // 로그인한 화면을 여는 가짜 서버(fake-server.ts). 이 픽스처를 받은 테스트만 요청을 가로챈다. signIn으로 시작한다
  // (두 번째 인자를 use라고 부르면 린트가 React 훅으로 잘못 본다)
  api: async ({ page }, provide) => {
    const api = new FakeServer(page);
    await provide(api);
    expect(api.unexpected, "가짜 서버가 모르는 /api 요청").toEqual([]);
  },
});

// 로그인한 상태로 만든다: 가짜 서버에 사용자와 저장해 둔 줄을 넣고 요청 가로채기를 건다. 화면을 열기 전에 부른다.
// data를 주지 않으면 기본 데이터(fixtures.ts의 seed: 계약서 둘, 급여명세서 대조 결과 하나)다.
export async function signIn(
  api: FakeServer,
  data: { user?: User; contracts?: ContractRow[]; payslips?: PayslipRow[] } = seed(),
) {
  await api.start({ user: USER, ...data });
}

// 브라우저의 시계를 고정한다(fixtures.ts의 NOW: 2026년 12월 14일 월요일 오전 10시). 타이머는 그대로 돈다.
// 홈의 "12월 급여명세서 받았나요?"와 1350 상담 시간 안내처럼 오늘 날짜를 읽는 화면에 쓴다.
export async function freezeClock(page: Page) {
  await page.clock.setFixedTime(NOW);
}

// 실제 서버가 로그인을 확인하는 요청(급여명세서 읽기)을 위해 로그인 쿠키를 넣는다. 서버와 같은 함수로 서명한다(lib/session.ts).
export async function addSessionCookie(context: BrowserContext, baseURL: string, user: User = USER) {
  await context.addCookies([{ name: SESSION_COOKIE, value: signToken(user, E2E_SESSION_SECRET), url: baseURL }]);
}

// 화면 제목(h1). 흐름의 어느 화면인지는 제목으로 안다
export const TITLE = {
  chooser: "무엇을 확인할까요?",
  start: "계약서 사진을 준비해 주세요",
  upload: "계약서 사진 올리기",
  confirm: "읽은 내용 확인하기",
  result: "점검 결과",
} as const;

export function title(page: Page, name: string): Locator {
  return page.getByRole("heading", { level: 1, name, exact: true });
}

// 화면 맨 위 머리줄(‹ 와 제목, 그 아래 붙는 것). main 안의 header라 banner 역할이 아니어서 태그로 찾는다
export function header(page: Page): Locator {
  return page.getByRole("main").locator("header");
}

// 화면이 띄운 오류 안내. Next가 화면 밖에 두는 경로 안내 요소도 role="alert"라서 main 안에서만 찾는다
export function alert(page: Page): Locator {
  return page.getByRole("main").getByRole("alert");
}

// 화면의 구역 하나(section). 구역의 제목으로 찾는다. 예: 홈의 "사장님께 말할 것", 마이의 "내 계약서"
export function section(page: Page, name: string, level = 2): Locator {
  return page.locator("section").filter({ has: page.getByRole("heading", { level, name, exact: true }) });
}

// 확인 화면의 카드 하나(근무 일정, 급여, 계약기간 …)
export function card(page: Page, name: string): Locator {
  return page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });
}

// 올려 볼 파일. 저장소에 있는 샘플 계약서(가짜 계약서)를 쓴다
const ROOT = path.join(__dirname, "..");
export const FILES = {
  photo: path.join(ROOT, "public/samples/sample-contract.png"),
  pdf: path.join(ROOT, "샘플_근로계약서_하루커피.pdf"),
};

// 사진을 고르면 저절로 열리는 가리기 화면(components/MaskEditor.tsx). 새로 올린 장을 한 장씩 보여 준다
export function maskEditor(page: Page): Locator {
  return page.getByRole("dialog", { name: /가리기$/ });
}

// 가리기 화면에서 아무것도 가리지 않고 장마다 "가리기 완료"를 눌러 사진 목록으로 간다
export async function passMaskEditor(page: Page, pages = 1) {
  const editor = maskEditor(page);
  for (let i = 1; i <= pages; i++) {
    if (pages > 1) await expect(editor.getByText(`${pages}장 중 ${i}장`)).toBeVisible();
    await editor.getByRole("button", { name: "가리기 완료" }).click();
  }
  await expect(editor).toHaveCount(0);
}

// 샘플 체험으로 읽은 내용 확인 화면까지 간다.
// 모의 AI(MOCK_AI=1)는 어떤 샘플을 골라도 하루커피 계약서(lib/mock-extraction.ts)를 돌려준다:
// 시급 10,320원, 월·수·금 10:00–15:00, 2026.11.01–2027.04.30, 수습 3개월 90%
export async function openSampleConfirm(page: Page) {
  await page.goto("/check/sample");
  await page.getByRole("button", { name: "카페 알바 계약서 고르기" }).click();
  await page.getByRole("button", { name: "분석하기" }).click();
  await expect(title(page, TITLE.confirm)).toBeVisible();
}

// 급여 카드의 "계약서의 금액과 같아요"에 체크하고 점검한다 (체크해야 점검하기가 켜진다)
export async function confirmWageAndCheck(page: Page) {
  await card(page, "급여").getByRole("checkbox", { name: /계약서의 금액과 같아요/ }).check();
  await page.getByRole("button", { name: "점검하기" }).click();
  await expect(title(page, TITLE.result)).toBeVisible();
}

// 결과 화면 위쪽의 개수 요약 (기준과 달라요 / 확인이 필요해요 / 문제없어요)
export async function expectCounts(page: Page, counts: { problem: number; check: number; ok: number }) {
  await expect(page.getByRole("main").locator("dl").first()).toMatchAriaSnapshot(`
    - term: 기준과 달라요
    - definition: "${counts.problem}"
    - term: 확인이 필요해요
    - definition: "${counts.check}"
    - term: 문제없어요
    - definition: "${counts.ok}"
  `);
}
