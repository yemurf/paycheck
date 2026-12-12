import { expect, test, TITLE, title } from "./support";

// E4. 로그인 전에 보이는 화면. 저장한 것이 있어야 하는 화면은 로그인 버튼을 보여 주고,
// 로그인하고 나면 보던 화면으로 돌아오게 next를 달아 둔다.

const CONTRACT_ID = "00000000-0000-4000-8000-000000000000";

const gates = [
  { path: "/my", heading: "마이", next: "/my" },
  { path: "/my/settings", heading: "설정", next: "/my/settings" },
  { path: `/my/${CONTRACT_ID}`, heading: "내 계약서", next: `/my/${CONTRACT_ID}` },
  { path: "/issues", heading: "사장님께 말할 것", next: "/issues" },
  { path: "/issues/R1", heading: "사장님께 말할 것", next: "/issues" },
];

for (const gate of gates) {
  test(`${gate.path}: 로그인 버튼이 나오고, 로그인 뒤 ${gate.next}로 돌아온다`, async ({ page }) => {
    await page.goto(gate.path);
    await expect(title(page, gate.heading)).toBeVisible();

    const next = encodeURIComponent(gate.next);
    await expect(page.getByRole("link", { name: "카카오 로그인" })).toHaveAttribute("href", `/api/auth/kakao/login?next=${next}`);
    await expect(page.getByRole("link", { name: "Google 계정으로 로그인" })).toHaveAttribute(
      "href",
      `/api/auth/google/login?next=${next}`,
    );
  });
}

test("/home: 로그인 전에는 처음 온 사람용 화면이 나온다", async ({ page }) => {
  await page.goto("/home");
  await expect(title(page, "알바 계약서, 사진 한 장으로 확인해요")).toBeVisible();
  await expect(page.getByRole("link", { name: "로그인", exact: true })).toHaveAttribute("href", "/login");
  await expect(page.getByRole("link", { name: "내 계약서 확인하기" })).toHaveAttribute("href", "/check");
  await expect(page.getByRole("link", { name: "샘플 계약서로 먼저 해볼게요" })).toHaveAttribute("href", "/check/sample");
});

test("/login: 로그인하면 홈으로 간다", async ({ page }) => {
  await page.goto("/login");
  await expect(title(page, "로그인")).toBeVisible();
  await expect(page.getByRole("link", { name: "카카오 로그인" })).toHaveAttribute("href", "/api/auth/kakao/login?next=%2Fhome");
});

test("하단 탭으로 홈·점검·마이를 오간다", async ({ page }) => {
  await page.goto("/home");
  const tabs = page.getByRole("navigation", { name: "주요 메뉴" });

  await tabs.getByRole("link", { name: "점검" }).click();
  await expect(page).toHaveURL(/\/check$/);
  await expect(title(page, TITLE.chooser)).toBeVisible();

  await tabs.getByRole("link", { name: "마이" }).click();
  await expect(page).toHaveURL(/\/my$/);
  await expect(title(page, "마이")).toBeVisible();

  await tabs.getByRole("link", { name: "홈" }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test("/check: 로그인 전에 급여명세서 확인을 누르면 로그인 안내가 나온다", async ({ page }) => {
  await page.goto("/check");
  await page.getByRole("button", { name: /^급여명세서 확인/ }).click();
  await expect(page.getByRole("link", { name: "카카오 로그인" })).toBeVisible();
  // ‹ 로 고르기 화면에 돌아온다
  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(title(page, TITLE.chooser)).toBeVisible();
});

test("/check: 계약서를 아직 못 받았어요 → 요청 문장 화면", async ({ page }) => {
  await page.goto("/check");
  await page.getByRole("button", { name: /^근로계약서 점검/ }).click();
  await page.getByRole("button", { name: "계약서를 아직 못 받았어요" }).click();
  await expect(page.getByRole("button", { name: /복사/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(title(page, TITLE.start)).toBeVisible();
});
