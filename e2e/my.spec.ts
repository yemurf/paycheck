import { IDS } from "./fixtures";
import { alert, expect, section, signIn, test, title } from "./support";

// E7. 마이(/my) → 내 계약서(/my/:id) → 지우기. 설정 화면의 모양도 여기서 본다(로그아웃·탈퇴는 logout.spec.ts).
// 기본 데이터: 하루커피 성수점(12/1 저장)과 별빛편의점 망원점(11/20 저장), 하루커피의 11월 급여명세서 대조 결과.

const CONTRACT_TITLE = "내 계약서";

test("마이: 프로필, 내 계약서 목록, 지난 급여명세서", async ({ page, api }) => {
  await signIn(api);
  await page.goto("/my");

  // 이름과 "님"이 따로 놓인 제목이라(긴 이름만 말줄임) 글자로 견준다
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("김페이님");
  await expect(page.getByText("카카오로 로그인했어요")).toBeVisible();
  await expect(page.getByRole("link", { name: "설정" })).toHaveAttribute("href", "/my/settings");
  await expect(page.getByRole("link", { name: "페이체크 소개" })).toHaveAttribute("href", "/");

  // 최근에 저장한 계약서부터 한 줄씩
  const contracts = section(page, "내 계약서").getByRole("link");
  await expect(contracts).toHaveText(["하루커피 성수점", "별빛편의점 망원점"]);
  await expect(contracts.nth(0)).toHaveAttribute("href", `/my/${IDS.cafe}`);
  await expect(contracts.nth(1)).toHaveAttribute("href", `/my/${IDS.store}`);

  // 마이에서는 어느 가게의 명세서인지 이름을 붙인다
  const payslips = section(page, "지난 급여명세서").getByRole("link");
  await expect(payslips).toHaveText(["하루커피 성수점 11월 급여명세서"]);
  await expect(payslips).toHaveAttribute("href", `/my/${IDS.cafe}/payslip/${IDS.cafeNovember}`);
});

test("마이: 구글로 로그인한 사람은 구글로 로그인했다고 적는다", async ({ page, api }) => {
  await signIn(api, { user: { id: "google:9000000002", name: null }, contracts: [], payslips: [] });
  await page.goto("/my");

  // 이름을 받지 못했으면 제목은 "마이"
  await expect(title(page, "마이")).toBeVisible();
  await expect(page.getByText("구글로 로그인했어요")).toBeVisible();
  // 저장한 계약서가 없으면 점검을 권한다. 지난 급여명세서 구역은 없다
  await expect(section(page, "내 계약서").getByText("저장한 계약서가 없어요")).toBeVisible();
  await expect(section(page, "내 계약서").getByRole("link", { name: "계약서 점검하기" })).toHaveAttribute("href", "/check");
  await expect(page.getByRole("heading", { name: "지난 급여명세서" })).toHaveCount(0);
});

test("마이: 목록을 못 불러오면 서버의 안내를 보여 준다", async ({ page, api }) => {
  await signIn(api);
  api.fail("GET /api/results", 500);
  await page.goto("/my");

  // 이름과 "님"이 따로 놓인 제목이라(긴 이름만 말줄임) 글자로 견준다
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("김페이님");
  await expect(alert(page)).toHaveText("잠시 후 다시 시도해 주세요.");
});

test("내 계약서: 대조 조건, 점검 결과 개수, 그 계약서의 지난 급여명세서", async ({ page, api }) => {
  await signIn(api);
  await page.goto("/my");
  await section(page, "내 계약서").getByRole("link", { name: "하루커피 성수점" }).click();

  await expect(page).toHaveURL(`/my/${IDS.cafe}`);
  await expect(title(page, CONTRACT_TITLE)).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "하루커피 성수점" })).toBeVisible();
  await expect(page.getByText("12월 1일 점검 · 2026.11.01 – 2027.04.30")).toBeVisible();

  // 급여명세서를 무엇과 대조하는지
  const terms = section(page, "이 조건대로 받았는지 확인해요", 3);
  await expect(terms.locator("dl")).toMatchAriaSnapshot(`
    - term: 시급
    - definition: 10,320원
    - term: 주 근로시간
    - definition: 15시간
    - term: 주휴수당
    - definition: 계약서에 언급 없음
    - term: 수습
    - definition: 3개월 · 급여 90%
  `);
  await expect(terms.getByRole("link", { name: "계약 내용 고치기" })).toHaveAttribute("href", `/my/${IDS.cafe}/edit`);
  await expect(page.getByRole("link", { name: "급여명세서 확인하기" })).toHaveAttribute("href", `/my/${IDS.cafe}/payslip`);

  await expect(section(page, "계약서 점검 결과", 3)).toContainText("기준과 달라요 1 · 확인 필요 4 · 문제없음 0");
  // 가게가 하나뿐인 화면이라 달만 적는다
  const payslips = section(page, "지난 급여명세서", 3).getByRole("link");
  await expect(payslips).toHaveText(["11월 급여명세서"]);
  await expect(payslips).toHaveAttribute("href", `/my/${IDS.cafe}/payslip/${IDS.cafeNovember}`);

  // ‹ 는 마이로
  await page.getByRole("link", { name: "뒤로" }).click();
  await expect(page).toHaveURL("/my");
});

test("내 계약서 지우기: 확인을 받고 지운 뒤 마이의 목록에서 사라진다", async ({ page, api }) => {
  await signIn(api);
  await page.goto("/my");
  await section(page, "내 계약서").getByRole("link", { name: "하루커피 성수점" }).click();
  await expect(title(page, CONTRACT_TITLE)).toBeVisible();

  // 지우기를 누르면 그 자리에서 확인 상자가 열린다. 함께 지워지는 대조 결과 개수를 알린다
  await page.getByRole("button", { name: "이 계약서 지우기" }).click();
  await expect(page.getByText("이 계약서와 점검 결과를 지울까요?")).toBeVisible();
  await expect(page.getByText("이 계약서로 계산한 급여명세서 결과 1개도 함께 지워져요.")).toBeVisible();

  // 취소하면 아무것도 보내지 않는다
  await page.getByRole("button", { name: "취소" }).click();
  await expect(page.getByRole("button", { name: "이 계약서 지우기" })).toBeVisible();
  expect(api.callsTo("DELETE", `/api/results/${IDS.cafe}`)).toHaveLength(0);

  await page.getByRole("button", { name: "이 계약서 지우기" }).click();
  await page.getByRole("button", { name: "지우기", exact: true }).click();
  await expect(page).toHaveURL("/my");
  expect(api.callsTo("DELETE", `/api/results/${IDS.cafe}`)).toHaveLength(1);

  // 마이의 목록에서 사라지고, 그 계약서의 대조 결과도 함께 지워져 지난 급여명세서 구역이 없다
  await expect(section(page, "내 계약서").getByRole("link")).toHaveText(["별빛편의점 망원점"]);
  await expect(page.getByRole("heading", { name: "지난 급여명세서" })).toHaveCount(0);

  // 홈과 사장님께 말할 것에도 별빛편의점의 항목 2개만 남는다
  await page.getByRole("navigation", { name: "주요 메뉴" }).getByRole("link", { name: "홈" }).click();
  await expect(section(page, "사장님께 말할 것").getByText("기준과 다른 내용 1개, 확인할 내용 1개를 찾았어요")).toBeVisible();
});

test("내 계약서 지우기가 실패하면 안내를 보여 주고 그 화면에 남는다", async ({ page, api }) => {
  await signIn(api);
  api.fail(`DELETE /api/results/${IDS.cafe}`, 500);
  await page.goto(`/my/${IDS.cafe}`);

  await page.getByRole("button", { name: "이 계약서 지우기" }).click();
  await page.getByRole("button", { name: "지우기", exact: true }).click();
  await expect(alert(page)).toHaveText("잠시 후 다시 시도해 주세요.");
  await expect(page).toHaveURL(`/my/${IDS.cafe}`);
  await expect(page.getByRole("button", { name: "이 계약서 지우기" })).toBeVisible();
});

test("내 계약서: 없는 계약서면 찾지 못했다고 알리고 마이로 돌아가게 한다", async ({ page, api }) => {
  await signIn(api);
  await page.goto(`/my/${IDS.missing}`);

  await expect(title(page, CONTRACT_TITLE)).toBeVisible();
  await expect(alert(page)).toHaveText("저장한 결과를 찾지 못했어요.");
  await expect(page.getByRole("link", { name: "마이로 돌아가기" })).toHaveAttribute("href", "/my");
});

test("설정: 알림 받기(준비 중), 로그아웃, 회원 탈퇴", async ({ page, api }) => {
  await signIn(api);
  await page.goto("/my");
  await page.getByRole("link", { name: "설정" }).click();

  await expect(page).toHaveURL("/my/settings");
  await expect(title(page, "설정")).toBeVisible();
  await expect(page.getByRole("main").locator("dl")).toMatchAriaSnapshot(`
    - term: 알림 받기
    - definition: 준비 중이에요
  `);
  await expect(page.getByRole("button", { name: "로그아웃" })).toBeVisible();
  await expect(page.getByRole("button", { name: "회원 탈퇴" })).toBeVisible();
  await expect(page.getByRole("link", { name: "뒤로" })).toHaveAttribute("href", "/my");
});
