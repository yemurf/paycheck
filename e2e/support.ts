import path from "node:path";
import { test as base, expect, type Locator, type Page } from "@playwright/test";

// 화면 테스트가 같이 쓰는 것들. 테스트 파일은 @playwright/test 대신 여기서 test와 expect를 가져온다.

export { expect };

export const test = base.extend<{ guard: void }>({
  // 모든 테스트에 저절로 붙는다
  guard: [
    async ({ page }, use) => {
      // 화면에서 잡히지 않은 오류가 하나라도 나면 그 테스트는 실패다
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      // 방문 기록(components/VisitBeacon.tsx)은 서버에 보내지 않는다. 탭마다 한 번 가서, 그대로 두면 분당 요청 한도(lib/rate-limit.ts)를 테스트가 쓴다
      await page.route("**/api/visit", (route) => route.fulfill({ status: 204 }));
      await use();
      expect(errors, "화면에서 잡히지 않은 오류").toEqual([]);
    },
    { auto: true },
  ],
});

// 화면 제목(h1). 흐름의 어느 화면인지는 제목으로 안다
export const TITLE = {
  chooser: "무엇을 확인할까요?",
  start: "개인정보를 가린 계약서 사진을 준비해 주세요",
  upload: "계약서 사진 올리기",
  confirm: "읽은 내용 확인하기",
  result: "점검 결과",
} as const;

export function title(page: Page, name: string): Locator {
  return page.getByRole("heading", { level: 1, name, exact: true });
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
