import type { Page } from "@playwright/test";
import { cafe, cafeNovember, IDS, seed, store } from "./fixtures";
import { alert, expect, header, section, signIn, test, title } from "./support";

// E6. 사장님께 말할 것: 전체 목록(/issues) → 항목 상세(/issues/:key) → 문장 복사 → 해결됐어요 → 목록에 반영.
// 기본 데이터의 항목은 9개다: 11월 급여명세서 2개, 하루커피 계약서 5개, 별빛편의점 계약서 2개.

const LIST_TITLE = "사장님께 말할 것";

// 목록의 항목들 (복사할 글 상자 아래의 다른 목록과 섞이지 않게 항목 제목이 있는 것만)
const items = (page: Page) => page.getByRole("main").getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3 }) });
// 목록의 항목 하나. 제목이 같은 항목이 여럿이라(최저임금, 주휴수당) 상세 주소로 찾는다
const item = (page: Page, key: string) => page.getByRole("main").locator(`a[href="/issues/${key}"]`);
const chip = (page: Page, name: string) => page.getByRole("group", { name: "서류 종류로 거르기" }).getByRole("button", { name, exact: true });

test("전체 목록: 기준과 달라요가 먼저, 서류 종류로 거른다", async ({ page, api }) => {
  await signIn(api);
  await page.goto("/issues");
  await expect(title(page, LIST_TITLE)).toBeVisible();

  await expect(page.getByText("기준과 다른 내용 3개, 확인할 내용 6개를 찾았어요")).toBeVisible();
  await expect(items(page)).toHaveCount(9);
  // 기준과 달라요 3개가 최근에 저장한 서류부터, 그다음 확인이 필요해요
  const { contracts, payslips } = seed();
  const order = [
    payslips[0].results[0],
    contracts[0].result.results[0],
    contracts[1].result.results[0],
    payslips[0].results[1],
    ...contracts[0].result.results.slice(1),
    contracts[1].result.results[1],
  ];
  expect(order.map((r) => r.status)).toEqual([...Array(3).fill("problem"), ...Array(6).fill("check")]);
  await expect(items(page).getByRole("heading", { level: 3 })).toHaveText(order.map((r) => r.title));
  for (const [i, rule] of order.entries()) await expect(items(page).nth(i)).toContainText(rule.summary);

  await expect(chip(page, "전체")).toHaveAttribute("aria-pressed", "true");
  await chip(page, "급여명세서").click();
  await expect(chip(page, "급여명세서")).toHaveAttribute("aria-pressed", "true");
  await expect(items(page)).toHaveCount(2);
  await expect(page.getByText("기준과 다른 내용 1개, 확인할 내용 1개를 찾았어요")).toBeVisible();

  await chip(page, "근로계약서").click();
  await expect(items(page)).toHaveCount(7);
  await expect(page.getByText("기준과 다른 내용 2개, 확인할 내용 5개를 찾았어요")).toBeVisible();

  // ‹ 는 홈으로
  await expect(page.getByRole("link", { name: "뒤로" })).toHaveAttribute("href", "/home");
});

test("전체 문장 복사: 가게마다 화면에 보이는 글 그대로 복사한다", async ({ page, api, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(api);
  await page.goto("/issues");

  // 가게가 둘이라 버튼에 가게 이름이 붙는다
  const cafeCopy = page.getByRole("button", { name: "하루커피 성수점 문장 복사하기" });
  await expect(cafeCopy).toBeVisible();
  await expect(page.getByRole("button", { name: "별빛편의점 망원점 문장 복사하기" })).toBeVisible();

  const text = await page.getByRole("blockquote").first().innerText();
  // 문장이 여럿이면 첫인사, 번호 붙인 문장, 끝인사로 잇는다
  expect(text).toMatch(/^사장님, 여쭤볼 것이 몇 가지 있어서 정리해서 보내 드려요\.\n\n1\. /);
  expect(text).toMatch(/\n\n감사합니다!$/);
  await cafeCopy.click();
  await expect(page.getByRole("button", { name: "복사했어요" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
});

test("가게가 하나면 복사 버튼은 '전체 문장 복사하기' 하나다", async ({ page, api }) => {
  await signIn(api, { contracts: [cafe()], payslips: [cafeNovember()] });
  await page.goto("/issues");

  await expect(items(page)).toHaveCount(7);
  await expect(page.getByRole("button", { name: /문장 복사하기$/ })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "전체 문장 복사하기" })).toBeVisible();
});

test("상세: 무엇이 다른지, 기준, 보낼 문장을 보여 주고 문장을 복사한다", async ({ page, api, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(api);
  // 하루커피 계약서의 수습 기간 급여(기준과 달라요)
  const rule = cafe().result.results[0];
  expect(rule).toMatchObject({ id: "R2", status: "problem" });
  await page.goto("/issues");
  await item(page, `${IDS.cafe}-R2`).click();

  await expect(page).toHaveURL(`/issues/${IDS.cafe}-R2`);
  await expect(title(page, rule.title)).toBeVisible();
  const head = header(page);
  await expect(head).toContainText("기준과 달라요");
  await expect(head).toContainText("하루커피 성수점 근로계약서");

  await expect(section(page, "무엇이 다른가요")).toContainText(rule.summary);
  await expect(section(page, "무엇이 다른가요")).toContainText(rule.detail);
  await expect(section(page, "기준").getByRole("link", { name: "조문 원문 보기" })).toHaveAttribute("href", "/legal#R2");

  const sentence = section(page, "사장님께 보낼 문장");
  await expect(sentence.getByRole("blockquote")).toHaveText(rule.request!);
  await sentence.getByRole("button", { name: "문장 복사하기" }).click();
  await expect(sentence.getByRole("button", { name: "복사했어요" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(rule.request);
});

test("상세: 확인이 필요한 항목은 물어볼 곳을, 급여명세서 항목은 어느 달 명세서인지 알린다", async ({ page, api }) => {
  await signIn(api);
  const rule = cafeNovember().results[1]; // 3.3%로 뗀 세금(확인이 필요해요)
  expect(rule).toMatchObject({ id: "P6", status: "check" });
  await page.goto(`/issues/${IDS.cafeNovember}-P6`);

  await expect(title(page, rule.title)).toBeVisible();
  await expect(header(page)).toContainText("확인이 필요해요");
  await expect(header(page)).toContainText("하루커피 성수점 11월 급여명세서");
  await expect(section(page, "무엇을 확인해야 하나요")).toContainText(rule.summary);
  await expect(page.getByRole("heading", { name: "확인이 필요한 항목은 물어볼 수 있어요" })).toBeVisible();
  await expect(section(page, "기준").getByRole("link", { name: "조문 원문 보기" })).toHaveAttribute("href", "/legal#P6");
});

test("해결됐어요: 누르면 서버에 알리고, 목록과 홈에서 빠진다. 되돌리면 다시 나온다", async ({ page, api }) => {
  await signIn(api);
  const key = `${IDS.cafe}-R2`;
  await page.goto("/issues");
  await expect(items(page)).toHaveCount(9);
  await item(page, key).click();

  await page.getByRole("button", { name: "해결됐어요" }).click();
  await expect(page.getByRole("status").filter({ hasText: "해결한 항목이에요" })).toBeVisible();
  expect(api.callsTo("POST", "/api/issues/resolve").map((c) => c.body)).toEqual([{ key, resolved: true }]);

  // ‹ 로 목록에 돌아오면 그 항목이 빠져 있다
  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(page).toHaveURL("/issues");
  await expect(items(page)).toHaveCount(8);
  await expect(item(page, key)).toHaveCount(0);
  await expect(page.getByText("기준과 다른 내용 2개, 확인할 내용 6개를 찾았어요")).toBeVisible();

  // 홈의 미리보기에도 반영된다 (세 개 + 이 밖에 5개)
  await page.getByRole("link", { name: "뒤로" }).click();
  await expect(page).toHaveURL("/home");
  const preview = section(page, LIST_TITLE);
  await expect(preview.getByText("기준과 다른 내용 2개, 확인할 내용 6개를 찾았어요")).toBeVisible();
  await expect(preview.getByText("이 밖에 5개가 더 있어요.")).toBeVisible();
  await expect(preview.locator(`a[href="/issues/${key}"]`)).toHaveCount(0);

  // 상세를 다시 열면 해결한 항목으로 나오고, 되돌릴 수 있다
  await page.goto(`/issues/${key}`);
  await expect(page.getByRole("status").filter({ hasText: "해결한 항목이에요" })).toBeVisible();
  await page.getByRole("button", { name: "되돌리기" }).click();
  await expect(page.getByRole("button", { name: "해결됐어요" })).toBeVisible();
  expect(api.callsTo("POST", "/api/issues/resolve").map((c) => c.body)).toEqual([
    { key, resolved: true },
    { key, resolved: false },
  ]);

  await page.goto("/issues");
  await expect(items(page)).toHaveCount(9);
  await expect(item(page, key)).toBeVisible();
});

test("해결됐어요가 실패하면 안내를 보여 주고 상태는 그대로 둔다", async ({ page, api }) => {
  await signIn(api);
  api.fail("POST /api/issues/resolve", 500);
  await page.goto(`/issues/${IDS.cafe}-R2`);

  await page.getByRole("button", { name: "해결됐어요" }).click();
  await expect(alert(page)).toHaveText("잠시 후 다시 시도해 주세요.");
  await expect(page.getByRole("button", { name: "해결됐어요" })).toBeEnabled();
});

test("급여명세서 항목도 해결됐어요를 누를 수 있다", async ({ page, api }) => {
  await signIn(api);
  const key = `${IDS.cafeNovember}-P3`;
  await page.goto(`/issues/${key}`);

  await page.getByRole("button", { name: "해결됐어요" }).click();
  await expect(page.getByRole("status").filter({ hasText: "해결한 항목이에요" })).toBeVisible();
  expect(api.callsTo("POST", "/api/issues/resolve").map((c) => c.body)).toEqual([{ key, resolved: true }]);
  expect(api.payslips[0].resolved_rules).toEqual(["P3"]);
});

test("없는 항목: 지운 서류나 잘못된 주소면 찾지 못했다고 알린다", async ({ page, api }) => {
  await signIn(api);

  // 서류가 없다
  await page.goto(`/issues/${IDS.missing}-R1`);
  await expect(alert(page)).toHaveText("이 항목을 찾지 못했어요");
  await expect(page.getByRole("main").getByRole("link", { name: "전체 보기" })).toHaveAttribute("href", "/issues");

  // 서류는 있지만 그 규칙이 문제없어요다 (별빛편의점의 수습 기간 급여)
  expect(store().result.results.find((r) => r.id === "R2")?.status).toBe("ok");
  await page.goto(`/issues/${IDS.store}-R2`);
  await expect(alert(page)).toHaveText("이 항목을 찾지 못했어요");

  // 주소가 항목 키 모양이 아니다
  await page.goto("/issues/nothing");
  await expect(alert(page)).toHaveText("이 항목을 찾지 못했어요");
});

test("저장한 계약서가 없으면 점검을 권하고, 목록을 못 불러오면 서버의 안내를 보여 준다", async ({ page, api }) => {
  await signIn(api, { contracts: [], payslips: [] });
  await page.goto("/issues");
  await expect(page.getByText("저장한 계약서가 없어요")).toBeVisible();
  await expect(page.getByRole("link", { name: "계약서 점검하기" })).toHaveAttribute("href", "/check");

  api.fail("GET /api/results", 500);
  await page.reload();
  await expect(alert(page)).toHaveText("잠시 후 다시 시도해 주세요.");
});
