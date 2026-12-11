import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import robots from "../app/robots";
import sitemap from "../app/sitemap";
import { NEWS } from "./news";
import { PUBLIC_PATHS, SITE_URL } from "./site";

const pageFile = (path: string) => join(__dirname, "..", "app", path, "page.tsx");

describe("검색 노출 설정", () => {
  it("sitemap에는 실제로 있는 페이지만 적는다", () => {
    for (const path of PUBLIC_PATHS) expect(existsSync(pageFile(path)), path).toBe(true);
    expect(sitemap().map((entry) => entry.url)).toEqual([
      SITE_URL,
      `${SITE_URL}/check`,
      `${SITE_URL}/check/sample`,
      `${SITE_URL}/no-contract`,
      `${SITE_URL}/legal`,
      `${SITE_URL}/privacy`,
      `${SITE_URL}/news`,
      ...NEWS.map((item) => `${SITE_URL}/news/${item.slug}`),
    ]);
  });

  it("검색에서 빼기로 한 페이지는 sitemap에 넣지 않는다", () => {
    for (const path of PUBLIC_PATHS) expect(readFileSync(pageFile(path), "utf8"), path).not.toContain("index: false");
    // 개인 화면과 운영자 화면은 스스로 검색 제외를 달고 있어야 한다
    for (const path of ["/home", "/issues", "/my", "/my/settings", "/my/[id]", "/my/[id]/payslip", "/admin"]) {
      expect(readFileSync(pageFile(path), "utf8"), path).toContain("index: false");
      expect(PUBLIC_PATHS as readonly string[]).not.toContain(path);
    }
  });

  it("robots.txt는 API와 샘플 사진만 막고 sitemap 위치를 알린다", () => {
    const file = robots();
    expect(file.rules).toEqual({ userAgent: "*", allow: "/", disallow: ["/api/", "/samples/"] });
    expect(file.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
    // 누구나 읽는 파일이라 운영자 화면 주소는 적지 않는다
    expect(JSON.stringify(file)).not.toContain("admin");
  });
});
