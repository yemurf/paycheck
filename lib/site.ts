// 서비스 주소. 링크 미리보기 이미지(app/layout.tsx), robots.txt, sitemap.xml이 같이 쓴다.
// 주소(도메인)를 바꾸면 여기만 고친다.
export const SITE_URL = "https://paycheck-pi.vercel.app";

// 검색에 나와도 되는 페이지. sitemap.xml에 이 순서로 적는다.
// 사람마다 다른 화면(/my)과 운영자 화면(/admin)은 넣지 않는다. 그 페이지들은 스스로 "검색 제외"(robots: index false)를 달고 있다.
export const PUBLIC_PATHS = ["/", "/check", "/check/sample", "/no-contract", "/legal", "/privacy", "/news"] as const;
