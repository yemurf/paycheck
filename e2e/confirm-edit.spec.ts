import { card, confirmWageAndCheck, expect, expectCounts, openSampleConfirm, test, TITLE, title } from "./support";

// E2. 읽은 내용 확인 화면에서 값을 고치면 그 값으로 점검되고, 고친 값은 새로고침해도 남는다.
// 기준이 되는 계약(lib/mock-extraction.ts): 시급 10,320원, 월·수·금 10:00–15:00(주 15시간), 6개월 계약, 수습 3개월 90%

test("시급을 고치면 고친 값으로 점검된다", async ({ page }) => {
  await openSampleConfirm(page);

  const wage = card(page, "급여");
  await wage.getByRole("button", { name: "수정" }).click();
  await wage.getByLabel("금액 (원)").fill("9000");
  await wage.getByRole("button", { name: "완료" }).click();
  await expect(wage).toContainText("9,000원");
  await confirmWageAndCheck(page);

  // 고치기 전(10,320원)에는 '확인이 필요해요'이던 최저임금이 '기준과 달라요'가 된다
  await expectCounts(page, { problem: 2, check: 3, ok: 0 });
  const minimumWage = page.getByRole("button", { name: /^최저임금 기준과 달라요/ });
  await expect(minimumWage).toContainText("시급 9,000원이 2026년 최저시급 10,320원보다 낮아요.");
  await expect(minimumWage).toContainText("1,320원");
});

test("근무 시간을 고치면 고친 값으로 점검된다", async ({ page }) => {
  await openSampleConfirm(page);

  // 월·수·금 가운데 금요일을 지워 주 10시간으로 만든다 → 주 15시간 미만이라 주휴수당 대상이 아니다
  const schedule = card(page, "근무 일정");
  await schedule.getByRole("button", { name: "수정" }).click();
  await expect(schedule.getByRole("button", { name: "이 근무일 삭제" })).toHaveCount(3);
  await schedule.getByRole("button", { name: "이 근무일 삭제" }).last().click();
  await expect(schedule.getByRole("button", { name: "이 근무일 삭제" })).toHaveCount(2);
  await schedule.getByRole("button", { name: "완료" }).click();
  await expect(schedule).toContainText("월·수 10:00–15:00");
  await confirmWageAndCheck(page);

  await expect(page.getByRole("button", { name: /^주휴수당 확인이 필요해요/ })).toHaveCount(0);
});

test("고친 직후 새로고침해도 고친 값이 남는다", async ({ page }) => {
  await openSampleConfirm(page);

  const wage = card(page, "급여");
  await wage.getByRole("button", { name: "수정" }).click();
  await wage.getByLabel("금액 (원)").fill("9000");
  // 완료를 누르지 않고 바로 새로고침한다. 입력은 칠 때마다 이 탭에 맡겨 둔다(components/progress-store.ts)
  await page.reload();

  await expect(title(page, TITLE.confirm)).toBeVisible();
  await expect(card(page, "급여")).toContainText("9,000원");
  // 새로고침으로 이어 온 값으로도 그대로 점검된다
  await confirmWageAndCheck(page);
  await expectCounts(page, { problem: 2, check: 3, ok: 0 });
});

test("급여 확인 체크도 새로고침 뒤에 남는다", async ({ page }) => {
  await openSampleConfirm(page);

  const checkbox = card(page, "급여").getByRole("checkbox", { name: /계약서의 금액과 같아요/ });
  await checkbox.check();
  await expect(page.getByRole("button", { name: "점검하기" })).toBeEnabled();
  await page.reload();

  await expect(title(page, TITLE.confirm)).toBeVisible();
  await expect(card(page, "급여").getByRole("checkbox", { name: /계약서의 금액과 같아요/ })).toBeChecked();
  await expect(page.getByRole("button", { name: "점검하기" })).toBeEnabled();
});
