// cases.ts의 시험 명세서를 PNG로 그린다. 크롬이 설치되어 있어야 한다.
// 사용법: npm run payslip-type-images
// 앱이 사진을 긴 변 1,600px로 줄여 보내니, 같은 크기(1131×1600)로 만든다. (scripts/wage-types/make-images.ts와 같은 방식)
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { CASES } from "./cases";

const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const outDir = join(import.meta.dirname, "images");
const work = mkdtempSync(join(tmpdir(), "payslip-types-"));
mkdirSync(outDir, { recursive: true });

for (const c of CASES) {
  const htmlPath = join(work, `${c.id}.html`);
  const pngPath = join(outDir, `${c.id}.png`);
  writeFileSync(htmlPath, c.html);
  execFileSync(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-device-scale-factor=1.425",
      "--window-size=794,1123",
      `--user-data-dir=${join(work, "profile")}`,
      `--screenshot=${pngPath}`,
      pathToFileURL(htmlPath).href,
    ],
    { stdio: "ignore" },
  );
  console.log(pngPath);
}
rmSync(work, { recursive: true, force: true });
