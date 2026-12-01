import type { MetadataRoute } from "next";
import { SITE_URL } from "../lib/site";

// /robots.txt — 검색 엔진 로봇에게 "어디는 읽어도 되고 어디는 읽지 말라"고 알리는 안내문.
// - /api/: 화면이 아니라 서버 기능이라 읽을 것이 없다.
// - /samples/: 샘플 계약서 사진. 체험 화면에서만 쓰고, 이미지 검색에 따로 뜨지 않게 한다.
// /my와 /admin은 여기에 적지 않는다. 여기서 막으면 로봇이 페이지를 열지 못해 그 페이지의 "검색 제외" 표시를 볼 수 없고,
// 누구나 읽는 이 파일에 운영자 화면 주소를 적어 두는 셈이 된다.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/samples/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
