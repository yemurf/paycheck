import type { Page } from "@playwright/test";
import { alert, expect, section, signIn, test, title } from "./support";

// E10. 로그아웃과 회원 탈퇴. 끝나면 어느 화면을 열어도 로그인 전 화면이어야 한다.
// 다녀온 화면의 상태가 남는 앱이라(cacheComponents), 로그인한 채로 여러 화면을 먼저 다녀 둔 뒤에 확인한다.
// 로그인 확인 결과를 탭 안에서 나눠 쓰게 고칠 때(P3) 로그인 상태가 남는 실수를 잡는다.

const tabs = (page: Page) => page.getByRole("navigation", { name: "주요 메뉴" });

// 로그인한 채로 홈 → 마이 → 설정까지 간다
async function visitSignedIn(page: Page) {
  await page.goto("/home");
  await expect(section(page, "사장님께 말할 것").getByRole("listitem")).toHaveCount(3);
  await tabs(page).getByRole("link", { name: "마이" }).click();
  await expect(section(page, "내 계약서").getByRole("link")).toHaveCount(2);
  await page.getByRole("link", { name: "설정" }).click();
  await expect(title(page, "설정")).toBeVisible();
}

// 홈, 마이, 설정, 사장님께 말할 것이 모두 로그인 전 화면이고 저장한 내용이 보이지 않는다
async function expectSignedOut(page: Page) {
  await page.goto("/home");
  await expect(title(page, "알바 계약서, 사진 한 장으로 확인해요")).toBeVisible();
  await expect(page.getByRole("link", { name: "로그인", exact: true })).toHaveAttribute("href", "/login");
  await expect(page.getByRole("heading", { name: "사장님께 말할 것" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "알바 소식" })).toHaveCount(0);

  await tabs(page).getByRole("link", { name: "마이" }).click();
  await expect(title(page, "마이")).toBeVisible();
  await expect(page.getByRole("link", { name: "카카오 로그인" })).toBeVisible();
  await expect(page.getByRole("link", { name: "설정" })).toHaveCount(0);
  await expect(page.getByText("하루커피 성수점")).toHaveCount(0);

  await page.goto("/my/settings");
  await expect(page.getByRole("link", { name: "카카오 로그인" })).toBeVisible();
  await expect(page.getByRole("button", { name: "로그아웃" })).toHaveCount(0);

  await page.goto("/issues");
  await expect(page.getByRole("link", { name: "카카오 로그인" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(0);
}

test("로그아웃하면 첫 화면으로 가고, 모든 화면이 로그인 전으로 돌아간다", async ({ page, api }) => {
  await signIn(api);
  await visitSignedIn(page);

  await page.getByRole("button", { name: "로그아웃" }).click();
  // 서버가 쿠키를 지우고 첫 화면(랜딩)으로 보낸다
  await expect(page).toHaveURL("/");
  expect(api.callsTo("POST", "/api/auth/logout")).toHaveLength(1);
  await expect(page.getByRole("banner").getByRole("link", { name: "로그인", exact: true })).toBeVisible();

  await expectSignedOut(page);
});

test("회원 탈퇴: 지워질 것을 알리고, 확인하면 첫 화면에서 탈퇴를 알린다", async ({ page, api }) => {
  await signIn(api);
  await visitSignedIn(page);
  // 이 탭에 맡겨 둔 것(저장 대기 내용, 급여명세서 대조 진행 상태)도 탈퇴하면 남기지 않는다
  await page.evaluate(() => {
    sessionStorage.setItem("pc_pending_save", "{}");
    sessionStorage.setItem("pc_payslip_progress", "{}");
  });

  await page.getByRole("button", { name: "회원 탈퇴" }).click();
  await expect(
    page.getByText(
      /탈퇴하면 저장한 계약서와 점검 결과 2개, 급여명세서 계산 결과 1개가 모두 지워지고 되돌릴 수 없어요\. 카카오 연결도 끊어요\./,
    ),
  ).toBeVisible();

  // 취소하면 아무것도 보내지 않는다
  await page.getByRole("button", { name: "취소" }).click();
  await expect(page.getByRole("button", { name: "회원 탈퇴" })).toBeVisible();
  expect(api.callsTo("POST", "/api/auth/withdraw")).toHaveLength(0);

  await page.getByRole("button", { name: "회원 탈퇴" }).click();
  await page.getByRole("button", { name: "탈퇴하기" }).click();

  // 첫 화면에서 안내를 띄우고, 새로고침해도 다시 뜨지 않게 주소에서 login을 지운다
  await expect(page.getByRole("status").filter({ hasText: "탈퇴했어요. 저장한 결과를 모두 지웠어요." })).toBeVisible();
  await expect(page).toHaveURL("/");
  // 확인했다는 표시를 JSON으로 보내야만 서버가 받는다
  expect(api.callsTo("POST", "/api/auth/withdraw").map((c) => c.body)).toEqual([{ confirm: true }]);
  expect(await page.evaluate(() => [sessionStorage.getItem("pc_pending_save"), sessionStorage.getItem("pc_payslip_progress")])).toEqual([
    null,
    null,
  ]);

  await expectSignedOut(page);
});

test("회원 탈퇴: 구글로 로그인한 사람에게는 구글 계정에서 연결을 끊는 곳을 알린다", async ({ page, api }) => {
  await signIn(api, { user: { id: "google:9000000002", name: "이페이" }, contracts: [], payslips: [] });
  await page.goto("/my/settings");

  await page.getByRole("button", { name: "회원 탈퇴" }).click();
  // 저장한 것이 없으면 개수를 적지 않고, 카카오 연결 이야기도 하지 않는다
  const confirm = page.getByText(/탈퇴하면 저장한 계약서와 점검 결과가 모두 지워지고 되돌릴 수 없어요\./);
  await expect(confirm).toBeVisible();
  await expect(confirm).not.toContainText("카카오");

  await page.getByRole("button", { name: "탈퇴하기" }).click();
  await expect(page.getByRole("status").filter({ hasText: "구글 계정과의 연결은" })).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("회원 탈퇴가 실패하면 알리고 로그인한 채로 남는다", async ({ page, api }) => {
  await signIn(api);
  api.fail("POST /api/auth/withdraw", 500);
  await page.goto("/my/settings");

  await page.getByRole("button", { name: "회원 탈퇴" }).click();
  await page.getByRole("button", { name: "탈퇴하기" }).click();
  await expect(alert(page)).toHaveText("잠시 후 다시 시도해 주세요.");
  await expect(page).toHaveURL("/my/settings");
  await expect(page.getByRole("button", { name: "로그아웃" })).toBeVisible();
});
