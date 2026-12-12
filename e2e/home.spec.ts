import { IDS, seed } from "./fixtures";
import { expect, freezeClock, section, signIn, test } from "./support";

// E5. 로그인한 홈(/home). 저장한 계약서가 있으면 급여명세서 확인을 권하고, 사장님께 말할 것과 알바 소식을 보여 준다.
// 로그인 전의 홈은 logged-out.spec.ts가 본다.

test("저장한 계약서가 있으면: 이번 달 급여명세서 확인, 사장님께 말할 것 세 개, 알바 소식", async ({ page, api }) => {
  await freezeClock(page); // 2026년 12월 14일
  await signIn(api);
  await page.goto("/home");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/김페이님,\s*12월 급여명세서\s*받았나요\?/);
  // 가장 최근에 저장한 계약서(하루커피)의 급여명세서 올리기로 간다
  await expect(page.getByRole("link", { name: "급여명세서 확인하기" })).toHaveAttribute("href", `/my/${IDS.cafe}/payslip`);
  await expect(page.getByRole("link", { name: "새 계약서 점검하기" })).toHaveAttribute("href", "/check");
  // 로그인했으니 헤더에 로그인 버튼이 없다
  await expect(page.getByRole("link", { name: "로그인", exact: true })).toHaveCount(0);

  // 사장님께 말할 것: 모든 서류의 항목 9개(기준과 달라요 3, 확인이 필요해요 6) 가운데 세 개만 보여 준다.
  // 기준과 달라요가 먼저고, 그 안에서는 최근에 저장한 서류부터: 11월 급여명세서(12/11) → 하루커피 계약서(12/1) → 별빛편의점 계약서(11/20)
  const { contracts, payslips } = seed();
  const first = [payslips[0].results[0], contracts[0].result.results[0], contracts[1].result.results[0]];
  expect(first.map((r) => r.status)).toEqual(["problem", "problem", "problem"]);

  const issues = section(page, "사장님께 말할 것");
  await expect(issues.getByText("기준과 다른 내용 3개, 확인할 내용 6개를 찾았어요")).toBeVisible();
  const items = issues.getByRole("listitem");
  await expect(items).toHaveCount(3);
  for (const [i, rule] of first.entries()) {
    await expect(items.nth(i).getByRole("heading", { level: 3 })).toHaveText(rule.title);
    await expect(items.nth(i)).toContainText(rule.summary);
  }
  await expect(issues.getByText("이 밖에 6개가 더 있어요.")).toBeVisible();
  await expect(issues.getByRole("link", { name: "전체 보기" })).toHaveAttribute("href", "/issues");

  // 알바 소식: 최근 세 개와 전체 보기. 소식의 내용은 자주 바뀌니 개수와 갈 곳만 본다
  const news = section(page, "알바 소식");
  await expect(news.getByRole("listitem")).toHaveCount(3);
  await expect(news.getByRole("link", { name: "알바 소식 전체 보기" })).toHaveAttribute("href", "/news");
});

test("항목을 누르면 상세로 가고, ‹ 로 홈에 돌아온다", async ({ page, api }) => {
  await signIn(api);
  await page.goto("/home");

  const rule = seed().payslips[0].results[0]; // 11월 급여명세서의 주휴수당
  await section(page, "사장님께 말할 것").getByRole("listitem").first().getByRole("link").click();
  await expect(page).toHaveURL(`/issues/${IDS.cafeNovember}-${rule.id}`);
  await expect(page.getByRole("heading", { level: 1, name: rule.title, exact: true })).toBeVisible();

  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(page).toHaveURL("/home");
  await expect(section(page, "사장님께 말할 것").getByRole("listitem")).toHaveCount(3);
});

test("저장한 계약서가 없으면: 이름을 불러 첫 점검을 권하고, 알바 소식은 그대로 보여 준다", async ({ page, api }) => {
  await signIn(api, { contracts: [], payslips: [] });
  await page.goto("/home");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/김페이님,\s*반가워요\.\s*첫 계약서를\s*확인해 볼까요\?/);
  await expect(page.getByRole("link", { name: "내 계약서 확인하기" })).toHaveAttribute("href", "/check");
  await expect(page.getByRole("heading", { level: 2, name: "사장님께 말할 것" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "로그인", exact: true })).toHaveCount(0);
  await expect(section(page, "알바 소식").getByRole("listitem")).toHaveCount(3);
});

test("모두 해결했으면 목록 대신 '모두 해결했어요'를 보여 준다", async ({ page, api }) => {
  const data = seed();
  for (const c of data.contracts) c.resolved_rules = c.result.results.filter((r) => r.status !== "ok").map((r) => r.id);
  for (const p of data.payslips) p.resolved_rules = p.results.filter((r) => r.status !== "ok").map((r) => r.id);
  await signIn(api, data);
  await page.goto("/home");

  const issues = section(page, "사장님께 말할 것");
  await expect(issues.getByText("모두 해결했어요")).toBeVisible();
  await expect(issues.getByRole("listitem")).toHaveCount(0);
  await expect(issues.getByRole("link", { name: "전체 보기" })).toHaveCount(0);
});

test("계약서 목록을 못 불러오면 알리고, 다시 불러오기로 이어 간다", async ({ page, api }) => {
  await signIn(api);
  api.fail("GET /api/results", 500);
  await page.goto("/home");

  const alert = page.getByRole("alert").filter({ hasText: "저장한 계약서를 불러오지 못했어요." });
  await expect(alert).toBeVisible();

  api.clearFailures();
  await alert.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(page.getByRole("link", { name: "급여명세서 확인하기" })).toBeVisible();
  await expect(alert).toHaveCount(0);
});

test("저장 기능이 준비 중(503)이면 오류로 알리지 않는다", async ({ page, api }) => {
  await signIn(api);
  api.fail("GET /api/results", 503, "저장 기능을 준비하고 있어요.");
  await page.goto("/home");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/김페이님,\s*반가워요\./);
  await expect(page.getByText("저장한 계약서를 불러오지 못했어요.")).toHaveCount(0);
});

test("급여명세서 결과만 못 불러오면 계약서 항목은 그대로 두고 한 줄로 알린다", async ({ page, api }) => {
  await signIn(api);
  api.fail("GET /api/payslips", 500);
  await page.goto("/home");

  const issues = section(page, "사장님께 말할 것");
  // 급여명세서 항목 2개가 빠져서 계약서의 7개(기준과 달라요 2, 확인이 필요해요 5)만 남는다
  await expect(issues.getByText("기준과 다른 내용 2개, 확인할 내용 5개를 찾았어요")).toBeVisible();
  await expect(issues.getByText("급여명세서 계산 결과를 불러오지 못했어요.")).toBeVisible();
});
