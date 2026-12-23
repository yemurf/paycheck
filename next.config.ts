import type { NextConfig } from "next";

// 브라우저가 우리 사이트 말고는 스크립트를 받지도, 데이터를 보내지도 못하게 막는 헤더(CSP, Content Security Policy).
// 계약서 사진을 브라우저에서 다루기 때문에 둔다: 외부 스크립트가 섞여 들어와도 사진을 밖으로 보내지 못하게 한다.
// 분석 도구, 외부 폰트·이미지, 다른 서버를 부르는 코드를 넣으면 여기에 걸린다. 주소를 허용하기 전에 사진이 새어 나갈 길이 되지 않는지 먼저 본다.
// - script-src의 'unsafe-inline': Next가 화면을 이어 그리는 스크립트를 HTML 안에 넣는다. 요청마다 번호(nonce)를 붙이는 더 엄한 방식은
//   미리 그려 두는 화면(cacheComponents)과 같이 쓸 수 없다(node_modules/next/dist/docs의 content-security-policy.md).
// - 'unsafe-eval'은 개발 서버에서만 필요하다(React의 오류 추적).
// - upgrade-insecure-requests는 넣지 않는다. 같은 와이파이로 폰을 시험할 때(http://192.168…) 깨진다.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:", // blob: 올린 사진의 미리보기, data: globals.css의 무늬
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'", // pdf.js (lib/pdf.ts)
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  async headers() {
    return [{ source: "/(.*)", headers: [{ key: "Content-Security-Policy", value: CSP }] }];
  },
  // 예전 샘플 체험 주소(/check?sample=1)는 샘플 고르기 주소로 보낸다
  async redirects() {
    return [
      {
        source: "/check",
        has: [{ type: "query", key: "sample", value: "1" }],
        destination: "/check/sample",
        permanent: false,
      },
    ];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
