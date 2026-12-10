import type { MetadataRoute } from "next";
import { NEWS } from "../lib/news";
import { PUBLIC_PATHS, SITE_URL } from "../lib/site";

// /sitemap.xml — 검색 엔진에게 주는 페이지 목록. 검색에 나와도 되는 페이지만 적는다 (lib/site.ts).
// 페이지를 새로 만들면 PUBLIC_PATHS에 넣는다.
// 알바 소식 상세(/news/:slug)는 lib/news.ts에 소식을 더하면 따라 늘어난다.
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [...PUBLIC_PATHS, ...NEWS.map((item) => `/news/${item.slug}`)];
  return paths.map((path) => ({ url: `${SITE_URL}${path === "/" ? "" : path}` }));
}
