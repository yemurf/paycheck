import type { Page } from "@playwright/test";
import { MOCK_PAYSLIP } from "../lib/mock-payslip";
import { checkPayslip } from "../rules/payslip";
import { cafe, CAFE_NOVEMBER_PAYSLIP, IDS } from "./fixtures";
import { addSessionCookie, alert, expect, expectCounts, FILES, passMaskEditor, section, signIn, test, title } from "./support";

// E9. 급여명세서 대조(/my/:id/payslip): 사진 올리기 → 읽은 값 확인 → 계산 결과(자동 저장) → 저장한 결과 다시 보기(/my/:id/payslip/:pid).
// 사진을 읽는 요청(/api/payslip/extract)은 실제 서버로 간다(모의 AI). 계산과 저장(/api/payslip/check)은 DB가 필요해서
// 가짜 서버가 실제 규칙 코드(checkPayslip)로 계산해 답한다.

const TITLES = { upload: "급여명세서 사진 올리기", confirm: "읽은 내용 확인", result: "계산 결과" } as const;

// 단계 막대가 낭독기에 읽어 주는 글("3단계 중 2단계"). 다녀온 화면이 숨겨진 채 남는 앱이라(cacheComponents) 보이는 것만 센다
const stepText = (page: Page) => page.getByText(/3단계 중 \d단계/).filter({ visible: true });

// 결과 화면의 항목 카드들
const cards = (page: Page) => page.getByRole("main").getByRole("list").first().getByRole("listitem");

// 이 탭에 맡겨 둔 진행 상태(components/payslip-progress.ts)를 미리 넣어, 사진을 올리지 않고 확인·결과 화면부터 연다
async function resumeAt(page: Page, stored: { step: "confirm" | "result"; payslip: unknown; result: unknown }) {
  const value = JSON.stringify({ format: 1, contractId: IDS.cafe, ...stored });
  await page.addInitScript((v) => {
    // 새로고침할 때 다시 넣지 않는다 (화면이 고친 값을 덮어쓰지 않게)
    if (!sessionStorage.getItem("pc_payslip_seeded")) sessionStorage.setItem("pc_payslip_progress", v);
    sessionStorage.setItem("pc_payslip_seeded", "1");
  }, value);
}

test("사진 올리기 → 읽은 값 확인 → 계산 결과가 저장되고, 저장한 결과를 다시 본다", async ({ page, api, context, baseURL }) => {
  await signIn(api, { contracts: [cafe()], payslips: [] });
  await addSessionCookie(context, baseURL!); // 사진 읽기는 실제 서버가 로그인을 확인한다
  await page.goto(`/my/${IDS.cafe}`);
  await page.getByRole("link", { name: "급여명세서 확인하기" }).click();

  // 1단계: 사진 올리기
  await expect(page).toHaveURL(`/my/${IDS.cafe}/payslip`);
  await expect(title(page, TITLES.upload)).toBeVisible();
  await expect(stepText(page)).toHaveText("3단계 중 1단계");
  await page.locator('input[type="file"]').setInputFiles(FILES.photo);
  await passMaskEditor(page);
  const analyze = page.getByRole("button", { name: "분석하기" });
  await expect(analyze).toBeDisabled();
  await page.getByRole("checkbox", { name: /모두 가렸어요$/ }).check();
  await analyze.click();
  await expect(page.getByRole("status").filter({ hasText: "급여명세서를 읽고 있어요" })).toBeVisible();

  // 2단계: 읽은 값 확인. 모의 AI가 읽어 주는 명세서(lib/mock-payslip.ts)의 값이 칸에 들어 있다
  await expect(title(page, TITLES.confirm)).toBeVisible();
  await expect(stepText(page)).toHaveText("3단계 중 2단계");
  await expect(page.getByText("기준 계약서: 하루커피 성수점 · 시급 10,320원")).toBeVisible();
  await expect(page.getByLabel("일한 연도")).toHaveValue("2023");
  await expect(page.getByLabel("일한 달")).toHaveValue("8");
  await expect(page.getByLabel("시급 (원)")).toHaveValue("9,620");
  await expect(page.getByLabel("총 근무시간")).toHaveValue("76");
  await expect(page.getByLabel("통장에 들어온 돈 (원)")).toHaveValue("826,066");

  // 일한 달을 고쳐서 계산한다
  await page.getByLabel("일한 연도").fill("2026");
  await page.getByLabel("일한 달").fill("11");
  await page.getByRole("button", { name: "계산해 보기" }).click();

  // 3단계: 계산 결과. 고친 값이 그대로 서버에 갔다
  await expect(title(page, TITLES.result)).toBeVisible();
  await expect(stepText(page)).toHaveText("3단계 중 3단계");
  const payslip = { ...MOCK_PAYSLIP, work_month: { year: 2026, month: 11 } };
  expect(api.callsTo("POST", "/api/payslip/check").map((c) => c.body)).toEqual([{ contractId: IDS.cafe, payslip }]);

  const expected = checkPayslip({ contract: cafe().contract, weeklyHours: null, payslip });
  const count = (status: string) => expected.results.filter((r) => r.status === status).length;
  const counts = { problem: count("problem"), check: count("check"), ok: count("ok") };
  await expect(page.getByText(`항목 ${expected.results.length}개를 확인했어요`)).toBeVisible();
  await expectCounts(page, counts);
  await expect(cards(page)).toHaveCount(expected.results.length);
  await expect(page.getByRole("status").filter({ hasText: "11월 결과를 저장했어요." })).toBeVisible();
  // 가짜 서버에 한 줄이 저장됐다
  expect(api.payslips).toHaveLength(1);
  const saved = api.payslips[0];
  expect(saved).toMatchObject({ contract_id: IDS.cafe, pay_month: "2026-11", shortfall: expected.shortfall });

  // 새로고침해도 결과 화면과 저장 표시가 남는다 (다시 계산하지 않는다)
  await page.reload();
  await expect(title(page, TITLES.result)).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "11월 결과를 저장했어요." })).toBeVisible();
  expect(api.callsTo("POST", "/api/payslip/check")).toHaveLength(1);

  // 마이의 지난 급여명세서에서 저장한 결과를 다시 연다
  await page.getByRole("link", { name: "내 계약서로 돌아가기" }).click();
  await expect(page).toHaveURL("/my");
  await section(page, "지난 급여명세서").getByRole("link", { name: "하루커피 성수점 11월 급여명세서" }).click();
  await expect(page).toHaveURL(`/my/${IDS.cafe}/payslip/${saved.id}`);
  await expect(title(page, TITLES.result)).toBeVisible();
  await expect(page.getByText("기준 계약서: 하루커피 성수점 · 2026년 11월 급여명세서")).toBeVisible();
  await expect(page.getByText(/에 계산한 결과예요\.$/)).toBeVisible();
  await expectCounts(page, counts);
  await expect(cards(page)).toHaveCount(expected.results.length);
  // 저장한 결과 보기는 흐름의 한 단계가 아니라서 단계 막대가 없다
  await expect(stepText(page)).toHaveCount(0);
});

test("저장한 결과 보기: 덜 받은 금액, 다시 계산하기, 지우기", async ({ page, api }) => {
  await signIn(api);
  const row = api.payslips[0]; // 하루커피 11월: 주휴수당이 빠져 덜 받은 금액이 있다
  await page.goto(`/my/${IDS.cafe}/payslip/${IDS.cafeNovember}`);

  await expect(title(page, TITLES.result)).toBeVisible();
  await expect(page.getByText("12월 11일에 계산한 결과예요.")).toBeVisible();
  await expect(page.getByText("덜 받은 금액이 있어요")).toBeVisible();
  expect(row.shortfall).toBe(123_840);
  await expect(page.getByText("계산으로 확인된 금액 123,840원")).toBeVisible();
  await expectCounts(page, { problem: 1, check: 1, ok: 5 });
  await expect(cards(page)).toHaveCount(7);
  await expect(cards(page).first().getByRole("button", { name: /^주휴수당 기준과 달라요/ })).toBeVisible();
  await expect(cards(page).first().getByRole("link", { name: "조문 원문 보기" })).toHaveAttribute("href", "/legal#P3");
  // 덜 받은 금액이 있으면 물어볼 곳을 알린다
  await expect(page.getByRole("heading", { name: "덜 받은 돈, 어떻게 받는지 물어볼 수 있어요" })).toBeVisible();
  // 명세서 값을 저장하지 않아 고칠 값이 없다. 사진부터 다시 올린다
  await expect(page.getByRole("button", { name: "입력한 내용 고치기" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "11월 다시 계산해 보기" })).toHaveAttribute("href", `/my/${IDS.cafe}/payslip`);

  await page.getByRole("button", { name: "이 계산 결과 지우기" }).click();
  await expect(page.getByText("11월 계산 결과를 지울까요?")).toBeVisible();
  await page.getByRole("button", { name: "지우기", exact: true }).click();
  await expect(page).toHaveURL("/my");
  expect(api.callsTo("DELETE", `/api/payslips/${IDS.cafeNovember}`)).toHaveLength(1);
  // 계약서는 그대로고 지난 급여명세서 구역만 사라진다
  await expect(section(page, "내 계약서").getByRole("link")).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "지난 급여명세서" })).toHaveCount(0);
});

test("계산 직후 결과 화면: 입력한 내용 고치기로 돌아가고, 저장한 결과를 그 자리에서 지운다", async ({ page, api }) => {
  await signIn(api);
  const result = checkPayslip({ contract: cafe().contract, weeklyHours: null, payslip: CAFE_NOVEMBER_PAYSLIP });
  await resumeAt(page, {
    step: "result",
    payslip: CAFE_NOVEMBER_PAYSLIP,
    result: { ...result, saved: { status: "saved", id: IDS.cafeNovember, payMonth: "2026-11" } },
  });
  await page.goto(`/my/${IDS.cafe}/payslip`);

  // 맡겨 둔 결과 화면부터 이어 본다
  await expect(title(page, TITLES.result)).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "11월 결과를 저장했어요." })).toBeVisible();

  await page.getByRole("button", { name: "입력한 내용 고치기" }).click();
  await expect(title(page, TITLES.confirm)).toBeVisible();
  await expect(page.getByLabel("총 근무시간")).toHaveValue("65");
  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(title(page, TITLES.upload)).toBeVisible();
  // 사진을 다시 넣으러 간 동안에도 새로고침하면 보던 결과 화면으로 이어 간다
  await page.reload();
  await expect(title(page, TITLES.result)).toBeVisible();

  await page.getByRole("button", { name: "저장한 결과 지우기" }).click();
  await expect(page.getByText("저장한 11월 계산 결과를 지울까요?")).toBeVisible();
  await page.getByRole("button", { name: "지우기", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "저장한 결과를 지웠어요." })).toBeVisible();
  expect(api.callsTo("DELETE", `/api/payslips/${IDS.cafeNovember}`)).toHaveLength(1);
  // 결과는 화면에 그대로 있고, 지우기 버튼은 사라진다
  await expect(cards(page)).toHaveCount(result.results.length);
  await expect(page.getByRole("button", { name: "저장한 결과 지우기" })).toHaveCount(0);
});

test("일한 달을 모르면 저장하지 않고, 입력하러 가게 한다", async ({ page, api }) => {
  await signIn(api, { contracts: [cafe()], payslips: [] });
  await resumeAt(page, { step: "confirm", payslip: { ...CAFE_NOVEMBER_PAYSLIP, work_month: { year: 2026, month: null } }, result: null });
  await page.goto(`/my/${IDS.cafe}/payslip`);

  await expect(title(page, TITLES.confirm)).toBeVisible();
  await expect(page.getByLabel("일한 달")).toHaveValue("");
  await page.getByRole("button", { name: "계산해 보기" }).click();

  await expect(title(page, TITLES.result)).toBeVisible();
  await expect(page.getByText("일한 연도와 달을 입력하면 결과가 저장돼요.")).toBeVisible();
  expect(api.payslips).toHaveLength(0);
  await page.getByRole("button", { name: "입력하러 가기" }).click();
  await expect(title(page, TITLES.confirm)).toBeVisible();
});

test("계약서가 여럿이면 사진 올리기에서 기준 계약서를 바꾼다", async ({ page, api }) => {
  await signIn(api);
  await page.goto(`/my/${IDS.cafe}/payslip`);

  await expect(title(page, TITLES.upload)).toBeVisible();
  const picker = page.getByRole("combobox", { name: "급여명세서와 비교할 계약서" });
  await expect(picker).toHaveValue(IDS.cafe);
  await expect(picker.getByRole("option")).toHaveText(["하루커피 성수점 · 시급 10,320원", "별빛편의점 망원점 · 시급 9,500원"]);

  await picker.selectOption(IDS.store);
  // 새로고침해도 바꾼 계약서로 이어지게 주소도 바뀐다
  await expect(page).toHaveURL(`/my/${IDS.store}/payslip`);
  await expect(picker).toHaveValue(IDS.store);
});

test("없는 계약서나 다른 계약서의 결과는 찾지 못했다고 알린다", async ({ page, api }) => {
  await signIn(api);

  await page.goto(`/my/${IDS.missing}/payslip`);
  await expect(alert(page)).toHaveText("저장한 결과를 찾지 못했어요.");
  await expect(page.getByRole("link", { name: "내 계약서로 돌아가기" })).toHaveAttribute("href", "/my");

  // 하루커피의 대조 결과를 별빛편의점 주소로 열었다
  await page.goto(`/my/${IDS.store}/payslip/${IDS.cafeNovember}`);
  await expect(alert(page)).toHaveText("저장한 계산 결과를 찾지 못했어요.");

  await page.goto(`/my/${IDS.cafe}/payslip/${IDS.missing}`);
  await expect(alert(page)).toHaveText("저장한 계산 결과를 찾지 못했어요.");
});
