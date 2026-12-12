import type { Page } from "@playwright/test";
import type { FakeServer } from "./fake-server";
import { expect, section, signIn, test, title } from "./support";

// E11. 화면을 옮길 때 같은 것을 몇 번 다시 받는지 센다.
// 지금은 화면마다 로그인 확인(/api/auth/me)과 두 목록(/api/results, /api/payslips)을 처음부터 다시 받는다.
// 이 숫자는 "지금 이렇다"를 적어 둔 것이다. 로그인 확인 결과와 목록을 탭 안에서 나눠 쓰게 고치면(계획의 P3·P5)
// 줄어야 하고, 그때 아래 숫자를 새 값으로 고친다. 늘어났다면 어디선가 같은 요청을 더 하게 된 것이다.

type Counts = { me: number; results: number; payslips: number };

// 화면이 다 그려진 뒤 늦게 나가는 요청까지 세려고, 0.5초 동안 새 요청이 없을 때까지 기다린다
async function settle(page: Page, api: FakeServer) {
  let before = -1;
  let quiet = 0;
  while (quiet < 2) {
    await page.waitForTimeout(250);
    quiet = api.calls.length === before ? quiet + 1 : 0;
    before = api.calls.length;
  }
}

// 부를 때마다, 지난번에 부른 뒤로 나간 요청 수를 돌려준다
function counter(api: FakeServer) {
  let from = 0;
  return (): Counts => {
    const calls = api.calls.slice(from).filter((c) => c.method === "GET");
    from = api.calls.length;
    const count = (path: string) => calls.filter((c) => c.path === path).length;
    return { me: count("/api/auth/me"), results: count("/api/results"), payslips: count("/api/payslips") };
  };
}

test("홈 → 사장님께 말할 것 → 홈 → 마이: 화면마다 로그인 확인과 두 목록을 한 번씩 다시 받는다", async ({ page, api }) => {
  await signIn(api);
  const take = counter(api);
  const tabs = page.getByRole("navigation", { name: "주요 메뉴" });

  await page.goto("/home");
  await expect(section(page, "사장님께 말할 것").getByRole("listitem")).toHaveCount(3);
  await settle(page, api);
  expect(take(), "홈을 처음 열 때").toEqual({ me: 1, results: 1, payslips: 1 });

  await section(page, "사장님께 말할 것").getByRole("link", { name: "전체 보기" }).click();
  await expect(title(page, "사장님께 말할 것")).toBeVisible();
  await settle(page, api);
  expect(take(), "사장님께 말할 것으로 갈 때").toEqual({ me: 1, results: 1, payslips: 1 });

  // 방금 본 홈으로 돌아가도 다시 받는다
  await page.getByRole("link", { name: "뒤로" }).click();
  await expect(page).toHaveURL("/home");
  await settle(page, api);
  expect(take(), "홈으로 돌아올 때").toEqual({ me: 1, results: 1, payslips: 1 });

  await tabs.getByRole("link", { name: "마이" }).click();
  await expect(section(page, "내 계약서").getByRole("link")).toHaveCount(2);
  await settle(page, api);
  expect(take(), "마이로 갈 때").toEqual({ me: 1, results: 1, payslips: 1 });

  // 네 화면을 도는 동안 같은 요청 세 가지를 네 번씩, 모두 12번
  const watched = api.calls.filter((c) => c.method === "GET" && ["/api/auth/me", "/api/results", "/api/payslips"].includes(c.path));
  expect(watched).toHaveLength(12);
});
