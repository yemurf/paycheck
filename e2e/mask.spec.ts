import type { Page } from "@playwright/test";
import { cafe, IDS } from "./fixtures";
import { expect, FILES, maskEditor, passMaskEditor, signIn, test, title, TITLE } from "./support";

// 앱 안에서 가리기: 사진을 고르면 가리기 화면이 열리고, 모든 장을 거쳐야 분석할 수 있다.
// 가장 중요한 것은 서버로 가는 사진이다. 실제로 보내는 요청에서 사진을 꺼내 가린 자리의 픽셀을 본다.

type Area = { x: number; y: number; w: number; h: number }; // 사진 안의 자리(0~1)
type UploadFile = string | { name: string; mimeType: string; buffer: Buffer };

// 샘플 계약서에서 글자가 있는 두 자리
const TOP: Area = { x: 0.1, y: 0.1, w: 0.6, h: 0.08 };
const BOTTOM: Area = { x: 0.1, y: 0.72, w: 0.6, h: 0.1 };

async function openUpload(page: Page) {
  // 서버로 보내는 사진을 따로 모아 둔다. 요청 본문의 파일은 Playwright가 읽을 수 없어서 보내는 자리(fetch)에서 본다
  await page.addInitScript(() => {
    const sent: Blob[] = [];
    Object.assign(window, { sent });
    const send = window.fetch;
    window.fetch = (input, init) => {
      if (init?.body instanceof FormData) sent.push(...(init.body.getAll("images") as Blob[]));
      return send(input, init);
    };
  });
  await page.goto("/check");
  await page.getByRole("button", { name: /^근로계약서 점검/ }).click();
  await page.getByRole("button", { name: "내 계약서 확인하기" }).click();
  await expect(title(page, TITLE.upload)).toBeVisible();
}

const pick = (page: Page, files: UploadFile | UploadFile[]) =>
  page.locator('input[type="file"]').setInputFiles(files as string | string[]);
const analyze = (page: Page) => page.getByRole("button", { name: "분석하기" });
const checkbox = (page: Page) => page.getByRole("checkbox", { name: "개인정보를 모두 가렸어요" });
const done = (page: Page) => maskEditor(page).getByRole("button", { name: "가리기 완료" });
const boxes = (page: Page) => maskEditor(page).locator("[data-mask-box]");

// 사진 위를 끌어 검은 상자를 하나 그린다
async function draw(page: Page, area: Area) {
  const before = await boxes(page).count();
  const image = maskEditor(page).getByRole("img");
  await image.evaluate((el: HTMLImageElement) => el.decode());
  // 화면이 올라오는 움직임이 끝난 뒤의 자리를 잰다
  await maskEditor(page).evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  const at = (await image.boundingBox())!;
  await page.mouse.move(at.x + area.x * at.width, at.y + area.y * at.height);
  await page.mouse.down();
  await page.mouse.move(at.x + (area.x + area.w) * at.width, at.y + (area.y + area.h) * at.height, { steps: 4 });
  await page.mouse.up();
  await expect(boxes(page)).toHaveCount(before + 1);
}

// 서버로 보낸 사진마다, 각 자리에서 가장 밝은 픽셀과 가장 어두운 픽셀. 가린 자리는 가장 밝은 것도 검다
async function sentPixels(page: Page, areas: Area[]) {
  return page.evaluate(async (areas) => {
    const { sent } = window as unknown as { sent: Blob[] };
    return Promise.all(
      sent.map(async (blob) => {
        const bitmap = await createImageBitmap(blob);
        const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
        ctx.drawImage(bitmap, 0, 0);
        return areas.map((a) => {
          const x = Math.ceil(a.x * bitmap.width) + 2;
          const y = Math.ceil(a.y * bitmap.height) + 2;
          const { data } = ctx.getImageData(x, y, Math.floor(a.w * bitmap.width) - 4, Math.floor(a.h * bitmap.height) - 4);
          let max = 0;
          let min = 255;
          for (let i = 0; i < data.length; i++) {
            if (i % 4 === 3) continue;
            max = Math.max(max, data[i]);
            min = Math.min(min, data[i]);
          }
          return { max, min };
        });
      }),
    );
  }, areas);
}

const BLACK = 24; // JPEG로 압축하며 조금 밝아지는 것까지 검은색으로 본다

async function send(page: Page) {
  await checkbox(page).check();
  await analyze(page).click();
  await expect(title(page, TITLE.confirm)).toBeVisible();
}

test("가린 자리가 검게 칠해진 사진만 서버로 간다", async ({ page }) => {
  await openUpload(page);
  await pick(page, [FILES.photo, FILES.photo]);

  await expect(maskEditor(page).getByText("2장 중 1장")).toBeVisible();
  await draw(page, TOP);
  await done(page).click();
  await expect(maskEditor(page).getByText("2장 중 2장")).toBeVisible();
  await expect(boxes(page)).toHaveCount(0); // 앞 장의 상자가 따라오지 않는다
  await draw(page, BOTTOM);
  await done(page).click();
  await expect(maskEditor(page)).toHaveCount(0);

  await send(page);
  const sent = await sentPixels(page, [TOP, BOTTOM]);
  expect(sent, "보낸 사진 수").toHaveLength(2);
  expect(sent[0][0].max, "1장의 가린 자리").toBeLessThan(BLACK);
  expect(sent[1][1].max, "2장의 가린 자리").toBeLessThan(BLACK);
  // 가리지 않은 자리는 그대로다
  expect(sent[0][1].max).toBeGreaterThan(230);
  expect(sent[1][0].max).toBeGreaterThan(230);
});

test("장이 많아 더 줄여 보낼 때도 가린 자리는 검다", async ({ page }) => {
  await openUpload(page);
  // 잘 압축되지 않는 사진 넷. 합계가 한도(4MB)를 넘어 보내기 직전에 다시 줄인다(fitPhotosToBudget)
  const noise = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(1600, 1600);
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(1600, 1600);
    for (let i = 0; i < image.data.length; i++) image.data[i] = i % 4 === 3 ? 255 : Math.random() * 255;
    ctx.putImageData(image, 0, 0);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.95 })).arrayBuffer());
    let text = "";
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(text);
  });
  const file = { name: "noise.jpg", mimeType: "image/jpeg", buffer: Buffer.from(noise, "base64") };
  await pick(page, [file, file, file, file]);
  for (let i = 1; i <= 4; i++) {
    await expect(maskEditor(page).getByText(`4장 중 ${i}장`)).toBeVisible();
    await draw(page, TOP);
    await done(page).click();
  }
  await expect(maskEditor(page)).toHaveCount(0);
  // 지금부터 JPEG를 다시 만들면 보내기 직전에 줄이는 것이다. 그 횟수를 센다
  await page.evaluate(() => {
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    Object.assign(window, { shrunk: 0 });
    HTMLCanvasElement.prototype.toBlob = function (...args) {
      (window as unknown as { shrunk: number }).shrunk++;
      return toBlob.apply(this, args);
    };
  });

  await send(page);
  expect(await page.evaluate(() => (window as unknown as { shrunk: number }).shrunk), "더 줄여 보냈다").toBeGreaterThanOrEqual(4);
  const sent = await sentPixels(page, [TOP]);
  expect(sent).toHaveLength(4);
  for (const [top] of sent) expect(top.max).toBeLessThan(BLACK);
});

test("도중에 닫으면 남은 장을 가려야 분석할 수 있고, 누르면 이어서 가린다", async ({ page }) => {
  await openUpload(page);
  await pick(page, [FILES.photo, FILES.photo, FILES.photo]);
  await done(page).click();
  await expect(maskEditor(page).getByText("3장 중 2장")).toBeVisible();
  await page.goBack(); // 폰의 뒤로 가기는 가리기 화면만 닫는다

  await expect(maskEditor(page)).toHaveCount(0);
  await expect(title(page, TITLE.upload)).toBeVisible();
  await expect(page.getByRole("button", { name: "계약서 1장 더 가리기" })).toBeVisible();
  await expect(page.getByRole("button", { name: "계약서 2장 가리기" })).toBeVisible();
  await expect(checkbox(page)).toBeDisabled();
  await expect(analyze(page)).toBeDisabled();

  await page.getByRole("button", { name: "계약서 3장 가리기" }).click();
  await passMaskEditor(page, 2); // 3장, 이어서 2장
  await expect(checkbox(page)).toBeEnabled();
  await expect(checkbox(page)).not.toBeChecked();
  await checkbox(page).check();
  await expect(analyze(page)).toBeEnabled();
});

test("되돌리고, 마친 뒤에도 더 가릴 수 있다", async ({ page }) => {
  await openUpload(page);
  await pick(page, FILES.photo);
  const undo = maskEditor(page).getByRole("button", { name: "되돌리기" });
  await expect(undo).toHaveCount(0);
  await draw(page, TOP);
  await draw(page, BOTTOM);
  await undo.click();
  await expect(boxes(page)).toHaveCount(1);
  await done(page).click();
  await checkbox(page).check();

  // 더 가리면 새 사진이라 체크가 풀린다
  await page.getByRole("button", { name: "계약서 1장 더 가리기" }).click();
  await draw(page, BOTTOM);
  await done(page).click();
  await expect(maskEditor(page)).toHaveCount(0);
  await expect(checkbox(page)).not.toBeChecked();

  await send(page);
  const sent = await sentPixels(page, [TOP, BOTTOM]);
  expect(sent).toHaveLength(1);
  expect(sent[0][0].max, "먼저 가린 자리").toBeLessThan(BLACK);
  expect(sent[0][1].max, "더 가린 자리").toBeLessThan(BLACK);
});

test("사진을 더하면 새 사진만 가리기 화면에 나온다. PDF도 가릴 수 있다", async ({ page }) => {
  await openUpload(page);
  await pick(page, FILES.photo);
  await passMaskEditor(page);
  await pick(page, FILES.pdf);
  await expect(maskEditor(page)).toBeVisible();
  await expect(maskEditor(page).getByText(/장 중/)).toHaveCount(0); // 새로 올린 PDF 한 쪽뿐이다
  await draw(page, TOP);
  await done(page).click();
  await expect(maskEditor(page)).toHaveCount(0);

  await send(page);
  const sent = await sentPixels(page, [TOP]);
  expect(sent).toHaveLength(2);
  expect(sent[1][0].max).toBeLessThan(BLACK);
});

test("화면을 떠나면 아직 가리지 않은 사진은 버린다", async ({ page }) => {
  await openUpload(page);
  await pick(page, [FILES.photo, FILES.photo]);
  await done(page).click();
  await maskEditor(page).getByRole("button", { name: "뒤로" }).click();
  const unmasked = await page.getByRole("img", { name: "계약서 2장" }).getAttribute("src");

  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(title(page, TITLE.start)).toBeVisible();
  await page.getByRole("link", { name: "홈", exact: true }).click();
  await expect(page).toHaveURL("/home");
  const opens = await page.evaluate(
    (src) =>
      new Promise<boolean>((resolve) => {
        const image = new Image();
        image.onload = () => resolve(true);
        image.onerror = () => resolve(false);
        image.src = src;
      }),
    unmasked!,
  );
  expect(opens, "가리기 전 사진의 주소가 아직 열린다").toBe(false);

  await page.goBack();
  await page.getByRole("button", { name: "내 계약서 확인하기" }).click();
  await expect(page.getByRole("button", { name: "계약서 1장 더 가리기" })).toBeVisible();
  await expect(page.getByRole("img", { name: "계약서 2장" })).toHaveCount(0);
});

test("급여명세서도 가리기 화면을 거치고, 뒤로 가기는 그 화면만 닫는다", async ({ page, api }) => {
  await signIn(api, { contracts: [cafe()], payslips: [] });
  await page.goto(`/my/${IDS.cafe}`);
  await page.getByRole("link", { name: "급여명세서 확인하기" }).click();
  await expect(title(page, "급여명세서 사진 올리기")).toBeVisible();
  await pick(page, FILES.photo);
  await expect(maskEditor(page)).toBeVisible();
  await page.goBack();

  await expect(maskEditor(page)).toHaveCount(0);
  await expect(page).toHaveURL(`/my/${IDS.cafe}/payslip`);
  await page.getByRole("button", { name: "급여명세서 1장 가리기" }).click();
  await passMaskEditor(page);
  await expect(checkbox(page)).toBeEnabled();
});

test("샘플 체험에서는 가리기 화면이 열리지 않는다", async ({ page }) => {
  await page.goto("/check/sample");
  await page.getByRole("button", { name: "카페 알바 계약서 고르기" }).click();
  await expect(analyze(page)).toBeEnabled();
  await expect(maskEditor(page)).toHaveCount(0);
  await expect(checkbox(page)).toHaveCount(0);
});
