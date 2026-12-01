import type { MetadataRoute } from "next";
import { PUBLIC_PATHS, SITE_URL } from "../lib/site";

// /sitemap.xml — 검색 엔진에게 주는 페이지 목록. 검색에 나와도 되는 페이지만 적는다 (lib/site.ts).
// 페이지를 새로 만들면 PUBLIC_PATHS에 넣는다.
export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map((path) => ({ url: `${SITE_URL}${path === "/" ? "" : path}` }));
}
