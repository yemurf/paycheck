import { cafe, IDS } from "./fixtures";
import { alert, card, expect, expectCounts, section, signIn, test, TITLE, title } from "./support";

// E8. 계약 내용 고치기(/my/:id/edit): 저장한 값을 고치면 다시 점검하고(실제 서버의 /api/check) 저장한다(PUT /api/results/:id).
// 확인 화면(ConfirmScreen)과 결과 화면(ResultScreen)을 계약서 점검과 같이 쓴다.

const EDIT_TITLE = "계약 내용 고치기";

test("시급을 고치면 고친 값으로 다시 점검하고, 고친 계약 내용 전체를 저장한다", async ({ page, api }) => {
  await signIn(api);
  await page.goto(`/my/${IDS.cafe}`);
  await page.getByRole("link", { name: "계약 내용 고치기" }).click();

  await expect(page).toHaveURL(`/my/${IDS.cafe}/edit`);
  await expect(title(page, EDIT_TITLE)).toBeVisible();
  await expect(page.getByText("저장한 계약 내용이에요")).toBeVisible();
  // 점검 흐름의 한 단계가 아니라서 단계 막대가 없다
  await expect(page.getByText(/3단계 중/).filter({ visible: true })).toHaveCount(0);
  // 저장한 값이 채워져 있고, 급여 확인과 나이는 저장할 때 답한 그대로라 바로 저장할 수 있다
  const wage = card(page, "급여");
  await expect(wage).toContainText("10,320원");
  await expect(wage.getByRole("checkbox", { name: /계약서의 금액과 같아요/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: "18세 이상이에요" })).toBeChecked();
  const submit = page.getByRole("button", { name: "저장하고 다시 점검하기" });
  await expect(submit).toBeEnabled();

  await wage.getByRole("button", { name: "수정" }).click();
  await wage.getByLabel("금액 (원)").fill("9000");
  await wage.getByRole("button", { name: "완료" }).click();
  await submit.click();

  // 다시 점검한 결과: 최저임금이 '기준과 달라요'가 된다
  await expect(title(page, TITLE.result)).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "고친 내용으로 다시 점검하고 저장했어요." })).toBeVisible();
  await expectCounts(page, { problem: 2, check: 3, ok: 0 });
  await expect(page.getByRole("button", { name: /^최저임금 기준과 달라요/ })).toBeVisible();
  // 이미 저장했으니 저장 카드(로그인 버튼, 저장하기)는 없다
  await expect(page.getByRole("button", { name: /저장하기/ })).toHaveCount(0);

  // 서버에 보낸 것: 고친 시급만 다르고 나머지 계약 내용은 저장해 둔 그대로다. 판정 결과는 보내지 않는다
  const saved = cafe();
  expect(api.callsTo("PUT", `/api/results/${IDS.cafe}`).map((c) => c.body)).toEqual([
    {
      contract: { ...saved.contract, wage: { ...saved.contract.wage, amount: 9000 }, evidence: [], low_confidence_fields: [] },
      weeklyHours: null,
      minor: false,
    },
  ]);

  // 내 계약서로 돌아가면 고친 값과 새 개수가 보인다
  await page.getByRole("link", { name: "내 계약서로 돌아가기" }).click();
  await expect(page).toHaveURL(`/my/${IDS.cafe}`);
  await expect(section(page, "이 조건대로 받았는지 확인해요", 3)).toContainText("9,000원");
  await expect(section(page, "계약서 점검 결과", 3)).toContainText("기준과 달라요 2 · 확인 필요 3 · 문제없음 0");
});

test("저장이 실패하면 알리고 고치던 화면에 남는다", async ({ page, api }) => {
  await signIn(api);
  api.fail(`PUT /api/results/${IDS.cafe}`, 500);
  await page.goto(`/my/${IDS.cafe}/edit`);

  await page.getByRole("button", { name: "저장하고 다시 점검하기" }).click();
  await expect(alert(page)).toHaveText("고친 내용을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
  await expect(title(page, EDIT_TITLE)).toBeVisible();
});

test("‹ 는 내 계약서로 돌아가고, 다시 들어오면 고치던 값이 아니라 저장한 값부터 보여 준다", async ({ page, api }) => {
  await signIn(api);
  await page.goto(`/my/${IDS.cafe}`);
  await page.getByRole("link", { name: "계약 내용 고치기" }).click();

  const wage = card(page, "급여");
  await wage.getByRole("button", { name: "수정" }).click();
  await wage.getByLabel("금액 (원)").fill("9000");
  await wage.getByRole("button", { name: "완료" }).click();
  await expect(wage).toContainText("9,000원");

  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(page).toHaveURL(`/my/${IDS.cafe}`);
  await page.getByRole("link", { name: "계약 내용 고치기" }).click();
  await expect(card(page, "급여")).toContainText("10,320원");
  expect(api.callsTo("PUT", `/api/results/${IDS.cafe}`)).toHaveLength(0);
});

test("없는 계약서면 찾지 못했다고 알리고 마이로 돌아가게 한다", async ({ page, api }) => {
  await signIn(api);
  await page.goto(`/my/${IDS.missing}/edit`);

  await expect(title(page, EDIT_TITLE)).toBeVisible();
  await expect(alert(page)).toHaveText("저장한 결과를 찾지 못했어요.");
  await expect(page.getByRole("link", { name: "마이로 돌아가기" })).toHaveAttribute("href", "/my");
});
