import type { Page } from "@playwright/test";
import { expect, FILES, passMaskEditor, test, TITLE, title } from "./support";

// E3. 내 계약서 올리기: 점검 탭 → 근로계약서 점검 → 가리기 안내 → 사진 올리기 → 분석 → 읽은 내용 확인.

const MASKED = /모두 가렸어요$/;

async function openUpload(page: Page) {
  await page.goto("/check");
  await expect(title(page, TITLE.chooser)).toBeVisible();
  await page.getByRole("button", { name: /^근로계약서 점검/ }).click();
  await expect(title(page, TITLE.start)).toBeVisible();
  await page.getByRole("button", { name: "내 계약서 확인하기" }).click();
  await expect(title(page, TITLE.upload)).toBeVisible();
}

test("사진을 올리고 가렸다고 체크해야 분석할 수 있다", async ({ page }) => {
  await openUpload(page);
  await expect(page.getByRole("button", { name: "사진이나 PDF 고르기" })).toBeVisible();
  const guide = page.getByText("사업주 정보는 직접 가려 주세요");
  await expect(guide).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles(FILES.photo);
  await passMaskEditor(page);
  await expect(page.getByRole("img", { name: "계약서 1장" })).toBeVisible();

  await expect(guide).toHaveCount(0); // 사진을 올린 뒤에는 안내를 숨긴다

  const analyze = page.getByRole("button", { name: "분석하기" });
  await expect(analyze).toBeDisabled();
  await page.getByRole("checkbox", { name: MASKED }).check();
  await expect(analyze).toBeEnabled();
  await analyze.click();

  await expect(title(page, TITLE.confirm)).toBeVisible();
  await expect(page.getByText("3단계 중 2단계")).toBeAttached();
  // 내 계약서는 나이를 직접 골라야 한다 (샘플은 미리 골라져 있다)
  await expect(page.getByRole("radio", { name: "18세 이상이에요" })).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "18세 미만이에요" })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "나이를 골라 주세요 (필수)" })).toBeVisible();
});

test("내 계약서는 나이와 급여 확인을 마쳐야 점검되고, 결과에 저장 안내가 나온다", async ({ page }) => {
  await openUpload(page);
  await page.locator('input[type="file"]').setInputFiles(FILES.photo);
  await passMaskEditor(page);
  await page.getByRole("checkbox", { name: MASKED }).check();
  await page.getByRole("button", { name: "분석하기" }).click();
  await expect(title(page, TITLE.confirm)).toBeVisible();

  const check = page.getByRole("button", { name: "점검하기" });
  await page.getByRole("checkbox", { name: /계약서의 금액과 같아요/ }).check();
  await expect(check).toBeDisabled(); // 나이를 아직 안 골랐다
  await page.getByRole("radio", { name: "18세 이상이에요" }).check();
  await expect(check).toBeEnabled();
  await check.click();

  await expect(title(page, TITLE.result)).toBeVisible();
  // 샘플이 아니라서 샘플 안내 카드는 없다
  await expect(page.getByRole("heading", { name: "이제 내 계약서를 확인해 보세요" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "다른 샘플 보기" })).toHaveCount(0);
  // 로그인 전이라 저장하려면 로그인하라는 버튼이 나온다
  await expect(page.getByRole("link", { name: "카카오 로그인" })).toBeVisible();
});

test("사진을 빼면 가렸다는 체크가 풀린다", async ({ page }) => {
  await openUpload(page);
  const input = page.locator('input[type="file"]');
  await input.setInputFiles(FILES.photo);
  await passMaskEditor(page);
  await page.getByRole("checkbox", { name: MASKED }).check();
  await expect(page.getByRole("button", { name: "분석하기" })).toBeEnabled();

  // 한 장을 더 올리면 새 사진은 아직 확인하지 않았으니 체크가 풀린다
  await input.setInputFiles(FILES.photo);
  await passMaskEditor(page);
  await expect(page.getByRole("img", { name: "계약서 2장" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: MASKED })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "분석하기" })).toBeDisabled();

  await page.getByRole("button", { name: "2장 빼기" }).click();
  await expect(page.getByRole("img", { name: "계약서 2장" })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: MASKED })).not.toBeChecked();
});

test("PDF를 올리면 쪽마다 사진으로 바뀌고, pdf.js는 그때 처음 받는다", async ({ page }) => {
  // pdf.js는 1MB가 넘어서 PDF를 고를 때만 받는다(lib/pdf.ts의 동적 import).
  // 조각 파일 이름은 빌드마다 달라서, 받은 스크립트의 내용에 pdf.js의 오류 이름이 들어 있는지로 알아본다
  const pdfChunks: string[] = [];
  const pending: Promise<void>[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() !== "script") return;
    pending.push(
      response
        .text()
        .then((body) => {
          if (body.includes("InvalidPDFException")) pdfChunks.push(response.url());
        })
        .catch(() => {}),
    );
  });

  await openUpload(page);
  await page.locator('input[type="file"]').setInputFiles(FILES.photo);
  await passMaskEditor(page);
  await expect(page.getByRole("img", { name: "계약서 1장" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await Promise.all(pending);
  expect(pdfChunks, "사진만 올렸을 때는 pdf.js를 받지 않는다").toEqual([]);

  await page.locator('input[type="file"]').setInputFiles(FILES.pdf);
  await expect(page.getByRole("img", { name: "계약서 2장" })).toBeVisible();
  await passMaskEditor(page); // PDF 쪽도 사진처럼 가리기 화면을 거친다
  await Promise.all(pending);
  expect(pdfChunks.length, "PDF를 고르면 pdf.js를 받는다").toBeGreaterThan(0);
});
