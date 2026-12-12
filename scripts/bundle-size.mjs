// 페이지를 처음 열 때 받는 자바스크립트 크기를 잰다. 번들을 고치기 전후에 돌려 PR 설명에 적는다.
//
//   npm run build && npm run size          표로 보기
//   npm run size -- --json > before.json   나중에 비교할 수 있게 저장
//
// 재는 방법: 빌드가 미리 그려 둔 페이지(.next/server/app/**/*.html)에서 그 페이지가 쓰는 조각 파일
// (/_next/static/chunks/*.js)을 모두 찾아 원본 크기와 gzip 크기를 더한다. <script> 태그뿐 아니라
// 클라이언트 컴포넌트가 쓰는 조각(HTML 안의 RSC 데이터에 적혀 있다)까지 들어간다.
// 누르거나 골라야 받는 조각(예: PDF를 고를 때의 pdf.js)은 HTML에 없어서 들어가지 않는다.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const NEXT_DIR = path.resolve(process.argv.find((a) => a.startsWith("--dir="))?.slice(6) ?? ".next");
const APP_DIR = path.join(NEXT_DIR, "server", "app");
const STATIC_DIR = path.join(NEXT_DIR, "static");
const asJson = process.argv.includes("--json");

if (!existsSync(APP_DIR)) {
  console.error(`${APP_DIR} 가 없어요. 먼저 npm run build를 돌려 주세요.`);
  process.exit(1);
}

// 빌드가 적어 둔 페이지 목록에서 잴 페이지를 고른다: 주소 → 그 주소의 HTML 파일.
// /news/[slug]처럼 주소만 다른 같은 화면은 미리 그려 둔 것 가운데 하나만 재고, [slug] 이름으로 적는다.
function pageFiles() {
  const manifest = JSON.parse(readFileSync(path.join(NEXT_DIR, "prerender-manifest.json"), "utf8"));
  const htmlOf = (route) => path.join(APP_DIR, `${route === "/" ? "/index" : route}.html`);
  const filled = (route) => existsSync(htmlOf(route)) && readFileSync(htmlOf(route), "utf8").length > 0;
  const files = new Map();
  for (const [route, info] of Object.entries(manifest.routes).sort(([a], [b]) => a.localeCompare(b))) {
    const name = info.srcRoute ?? route;
    if (name.startsWith("/_") || files.has(name) || !filled(route)) continue; // 오류 화면, 아이콘 같은 파일은 뺀다
    files.set(name, htmlOf(route));
  }
  // 미리 그려 둔 주소가 없는 화면(/my/[id] 같은 것)은 빈 틀만 그려져 있다
  for (const route of Object.keys(manifest.dynamicRoutes ?? {})) {
    if (!files.has(route) && filled(route)) files.set(route, htmlOf(route));
  }
  return [...files].sort(([a], [b]) => a.localeCompare(b));
}

const sizes = new Map(); // 조각 파일 → { raw, gzip }
function sizeOf(chunk) {
  if (!sizes.has(chunk)) {
    const file = path.join(STATIC_DIR, chunk);
    const body = existsSync(file) ? readFileSync(file) : null;
    sizes.set(chunk, body ? { raw: body.length, gzip: gzipSync(body).length } : { raw: 0, gzip: 0 });
  }
  return sizes.get(chunk);
}
const total = (chunks) =>
  chunks.reduce((sum, c) => ({ raw: sum.raw + sizeOf(c).raw, gzip: sum.gzip + sizeOf(c).gzip }), { raw: 0, gzip: 0 });

const found = (html, ext) => [...new Set([...html.matchAll(new RegExp(`/_next/static/(chunks/[^"'\\\\ ]+\\.${ext})`, "g"))].map((m) => m[1]))];

const pages = pageFiles().map(([route, file]) => {
  const html = readFileSync(file, "utf8");
  const js = found(html, "js");
  // 구형 브라우저만 받는 조각(<script nomodule>). 요즘 브라우저는 받지 않는다
  const legacy = [...html.matchAll(/<script[^>]*\bnoModule\b[^>]*>/gi)].flatMap((m) => found(m[0], "js"));
  return { route, js, legacy, css: found(html, "css") };
});

const shared = pages.length ? pages[0].js.filter((c) => pages.every((p) => p.js.includes(c))) : [];
const kb = (bytes) => `${(bytes / 1024).toFixed(1)}KB`;

const report = {
  shared: { files: shared.length, ...total(shared), legacyGzip: total(shared.filter((c) => pages[0].legacy.includes(c))).gzip },
  pages: pages.map((p) => {
    const own = p.js.filter((c) => !shared.includes(c));
    return { route: p.route, files: p.js.length, ...total(p.js), ownGzip: total(own).gzip, cssGzip: total(p.css).gzip };
  }),
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const rows = [
    ["페이지", "파일", "원본", "gzip", "이 페이지만(gzip)", "CSS(gzip)"],
    ...report.pages.map((p) => [p.route, String(p.files), kb(p.raw), kb(p.gzip), kb(p.ownGzip), kb(p.cssGzip)]),
  ];
  // 한글은 두 칸을 차지한다
  const width = (text) => [...text].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => width(r[i]))));
  for (const row of rows) {
    console.log(row.map((cell, i) => (i === 0 ? cell + " ".repeat(widths[i] - width(cell)) : " ".repeat(widths[i] - width(cell)) + cell)).join("  "));
  }
  console.log(`\n모든 페이지 공통: 파일 ${report.shared.files}개, 원본 ${kb(report.shared.raw)}, gzip ${kb(report.shared.gzip)}`);
  console.log(`  이 가운데 ${kb(report.shared.legacyGzip)}(gzip)는 구형 브라우저만 받는 조각이에요(<script nomodule>).`);
}
