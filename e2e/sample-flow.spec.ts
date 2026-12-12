import { confirmWageAndCheck, expect, expectCounts, openSampleConfirm, test, TITLE, title } from "./support";

// E1. 랜딩에서 샘플 체험으로 들어가 결과까지 본다: 샘플 고르기 → 분석 → 읽은 내용 확인 → 점검 결과.
// 로그인 없이 도는 이 앱의 가장 긴 흐름이다.

test("랜딩 → 샘플 고르기 → 분석 → 확인 → 결과", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "샘플 계약서로 먼저 해볼게요" }).first().click();
  await expect(page).toHaveURL(/\/check\/sample$/);

  // 1단계: 샘플 고르기
  await expect(title(page, TITLE.upload)).toBeVisible();
  await expect(page.getByText("3단계 중 1단계")).toBeAttached();
  const samples = page.getByRole("group", { name: /체험할 샘플 계약서를 골라 주세요/ });
  await expect(samples.getByRole("button", { name: /계약서 고르기$/ })).toHaveCount(6);
  // 썸네일 6장이 모두 그려진다
  const thumbnails = samples.getByRole("button", { name: /계약서 고르기$/ }).locator("img");
  await expect(thumbnails).toHaveCount(6);
  for (const img of await thumbnails.all()) {
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
  // 고르기 전에는 분석할 수 없다
  const analyze = page.getByRole("button", { name: "분석하기" });
  await expect(analyze).toBeDisabled();

  const cafe = page.getByRole("button", { name: "카페 알바 계약서 고르기" });
  await cafe.click();
  await expect(cafe).toHaveAttribute("aria-pressed", "true");
  await analyze.click();
  // 분석하는 동안의 안내
  await expect(page.getByRole("status").filter({ hasText: "계약서를 읽고 있어요" })).toBeVisible();

  // 2단계: 읽은 내용 확인
  await expect(title(page, TITLE.confirm)).toBeVisible();
  await expect(page.getByText("3단계 중 2단계")).toBeAttached();
  for (const name of ["근무 일정", "급여", "계약기간", "수습", "주휴수당", "휴일과 휴가"]) {
    await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
  }
  // 샘플 계약서의 근로자는 본인이 아니라서 나이는 18세 이상으로 미리 골라져 있다
  await expect(page.getByRole("radio", { name: "18세 이상이에요" })).toBeChecked();
  // 급여 금액을 확인했다고 체크해야 점검할 수 있다
  await expect(page.getByRole("button", { name: "점검하기" })).toBeDisabled();
  await confirmWageAndCheck(page);

  // 3단계: 점검 결과
  await expect(page.getByText("3단계 중 3단계")).toBeAttached();
  await expect(page.getByText("항목 5개를 점검했어요")).toBeVisible();
  await expectCounts(page, { problem: 1, check: 4, ok: 0 });
  const items = page.getByRole("main").getByRole("list").first().getByRole("listitem");
  await expect(items).toHaveCount(5);
  await expect(items.nth(0).getByRole("button", { name: /^수습 기간 급여 기준과 달라요/ })).toBeVisible();
  for (const [i, rule] of ["최저임금", "주휴수당", "휴게시간", "필수 기재사항"].entries()) {
    await expect(items.nth(i + 1).getByRole("button", { name: new RegExp(`^${rule} 확인이 필요해요`) })).toBeVisible();
  }
  // 조항마다 근거 조문 링크와 사장님께 보낼 문장이 있다
  await expect(items.nth(0).getByRole("link", { name: "조문 원문 보기" })).toHaveAttribute("href", "/legal#R2");
  await expect(page.getByRole("button", { name: "문장 복사하기" })).toHaveCount(5);

  // 샘플 결과에는 저장 카드 대신 내 계약서 안내가 나온다
  await expect(page.getByRole("heading", { name: "이제 내 계약서를 확인해 보세요" })).toBeVisible();
  await expect(page.getByRole("button", { name: "다른 샘플 보기" })).toBeVisible();
});

test("결과 화면: 사장님께 보낼 문장을 복사한다", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openSampleConfirm(page);
  await confirmWageAndCheck(page);

  const first = page.getByRole("main").getByRole("list").first().getByRole("listitem").first();
  const sentence = await first.getByRole("blockquote").innerText();
  await first.getByRole("button", { name: "문장 복사하기" }).click();
  await expect(first.getByRole("button", { name: "복사했어요" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(sentence);
});

test("결과 화면: 새로고침해도 이어 보고, ‹ 로 확인 → 올리기까지 돌아간다", async ({ page }) => {
  await openSampleConfirm(page);
  await confirmWageAndCheck(page);

  await page.reload();
  await expect(title(page, TITLE.result)).toBeVisible();
  await expectCounts(page, { problem: 1, check: 4, ok: 0 });

  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(title(page, TITLE.confirm)).toBeVisible();
  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(title(page, TITLE.upload)).toBeVisible();
});

test("샘플 결과의 '내 계약서 확인하기'는 근로계약서 점검 첫 화면으로 간다", async ({ page }) => {
  await openSampleConfirm(page);
  await confirmWageAndCheck(page);

  await page.getByRole("button", { name: "내 계약서 확인하기" }).click();
  await expect(page).toHaveURL(/\/check$/);
  await expect(title(page, TITLE.start)).toBeVisible();
});
