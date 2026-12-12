import type { Page } from "@playwright/test";
import { CAFE_NOVEMBER_PAYSLIP, IDS } from "./fixtures";
import { confirmWageAndCheck, expect, expectCounts, freezeClock, openSampleConfirm, section, signIn, test, TITLE, title } from "./support";

// E12. 주요 화면의 캡처를 기준 그림과 견준다. 스타일이나 마크업을 정리하다가 화면이 달라진 것을 잡는다.
// 기준 그림은 e2e/screenshots.spec.ts-snapshots/ 에 있다. 화면을 일부러 바꿨으면 그림을 눈으로 확인한 뒤
// `npm run test:e2e:update`로 다시 찍어 같이 커밋한다.
//
// 캡처가 흔들리지 않게:
// - 글자 모양이 운영체제마다 달라서 기준 그림은 맥에서 찍은 것만 둔다. 다른 운영체제에서는 건너뛴다.
// - 시계를 고정한다(홈의 "12월 급여명세서", 1350 상담 시간 안내). 숫자가 세어 올라가는 효과는 동작 줄이기로 끈다.
// - 서버가 날짜로 내용을 정하는 화면(랜딩의 최저임금 연도)과 자주 바뀌는 알바 소식은 찍지 않는다.
// - 로그인한 화면의 내용은 고정 데이터(fixtures.ts)라서 늘 같다.

test.skip(process.platform !== "darwin", "기준 그림은 맥에서 찍은 것만 있다");

test.beforeEach(async ({ page }) => {
  await freezeClock(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
});

// 글꼴과 그림이 다 오고, 나타나는 효과가 스스로 끝날 때까지 기다린다.
// 동작 줄이기에서도 카드가 차례로 나타나는 지연(animation-delay)은 남는다. 지연 중에 찍으면 Playwright가 효과를 강제로
// 끝내는데, 그 그림은 스스로 끝난 뒤의 그림과 글자가 조금 다르게 그려져서 찍을 때마다 결과가 갈린다.
async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const loading = Array.from(document.images).filter((img) => !img.complete);
    await Promise.all(loading.map((img) => new Promise((done) => img.addEventListener("load", done, { once: true }))));
    const finite = document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime));
    await Promise.allSettled(finite.map((a) => a.finished));
    // 끝난 효과가 화면에 그려질 때까지 두 프레임
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
}

// 화면 전체를 한 장으로 찍는다. 창의 높이를 내용만큼 늘려서, 아래에 붙어 있는 탭이 내용을 가리지 않게 한다
async function shot(page: Page, name: string) {
  const base = test.info().project.use.viewport!;
  await page.setViewportSize(base);
  await settle(page);
  for (let i = 0; i < 3; i++) {
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    if (height <= page.viewportSize()!.height) break;
    await page.setViewportSize({ width: base.width, height });
    await settle(page);
  }
  await expect(page).toHaveScreenshot(`${name}.png`);
}

test.describe("로그인 없이 보는 화면", () => {
  test("점검 고르기", async ({ page }) => {
    await page.goto("/check");
    await expect(title(page, TITLE.chooser)).toBeVisible();
    await shot(page, "check-chooser");
  });

  test("샘플 계약서 고르기", async ({ page }) => {
    await page.goto("/check/sample");
    await expect(page.getByRole("button", { name: "카페 알바 계약서 고르기" })).toBeVisible();
    await shot(page, "check-sample");
  });

  test("읽은 내용 확인하기와 점검 결과 (샘플 계약서)", async ({ page }) => {
    await openSampleConfirm(page);
    await shot(page, "check-confirm");

    await confirmWageAndCheck(page);
    await expectCounts(page, { problem: 1, check: 4, ok: 0 });
    await shot(page, "check-result");
  });
});

test.describe("로그인한 화면", () => {
  test.beforeEach(async ({ api }) => {
    await signIn(api);
  });

  test("홈 (알바 소식은 빼고)", async ({ page }) => {
    await page.goto("/home");
    await expect(section(page, "사장님께 말할 것").getByRole("listitem")).toHaveCount(3);
    // 소식은 내용이 자주 바뀌어서 구역째로 숨긴다
    const news = section(page, "알바 소식");
    await expect(news.getByRole("listitem")).toHaveCount(3);
    await news.evaluate((el) => {
      (el as HTMLElement).style.display = "none";
    });
    await shot(page, "home");
  });

  test("사장님께 말할 것: 전체 목록", async ({ page }) => {
    await page.goto("/issues");
    await expect(page.getByText("기준과 다른 내용 3개, 확인할 내용 6개를 찾았어요")).toBeVisible();
    await shot(page, "issues");
  });

  test("사장님께 말할 것: 항목 상세", async ({ page }) => {
    await page.goto(`/issues/${IDS.cafe}-R2`);
    await expect(title(page, "수습 기간 급여")).toBeVisible();
    await expect(page.getByRole("button", { name: "해결됐어요" })).toBeVisible();
    await shot(page, "issue-detail");
  });

  test("마이", async ({ page }) => {
    await page.goto("/my");
    await expect(section(page, "내 계약서").getByRole("link")).toHaveCount(2);
    await expect(section(page, "지난 급여명세서").getByRole("link")).toHaveCount(1);
    await shot(page, "my");
  });

  test("내 계약서", async ({ page }) => {
    await page.goto(`/my/${IDS.cafe}`);
    await expect(page.getByRole("heading", { level: 2, name: "하루커피 성수점" })).toBeVisible();
    await expect(section(page, "지난 급여명세서", 3).getByRole("link")).toHaveCount(1);
    await shot(page, "my-contract");
  });

  test("급여명세서: 읽은 내용 확인", async ({ page }) => {
    // 사진을 올리지 않고, 이 탭에 맡겨 둔 진행 상태(components/payslip-progress.ts)로 확인 화면부터 연다
    const stored = JSON.stringify({ format: 1, contractId: IDS.cafe, step: "confirm", payslip: CAFE_NOVEMBER_PAYSLIP, result: null });
    await page.addInitScript((value) => sessionStorage.setItem("pc_payslip_progress", value), stored);
    await page.goto(`/my/${IDS.cafe}/payslip`);
    await expect(title(page, "읽은 내용 확인")).toBeVisible();
    await expect(page.getByLabel("총 근무시간")).toHaveValue("65");
    await shot(page, "payslip-confirm");
  });

  test("급여명세서: 저장한 계산 결과", async ({ page }) => {
    await page.goto(`/my/${IDS.cafe}/payslip/${IDS.cafeNovember}`);
    await expect(title(page, "계산 결과")).toBeVisible();
    await expectCounts(page, { problem: 1, check: 1, ok: 5 });
    await shot(page, "payslip-result");
  });

  test("설정", async ({ page }) => {
    await page.goto("/my/settings");
    await expect(page.getByRole("button", { name: "로그아웃" })).toBeVisible();
    await shot(page, "settings");
  });
});
