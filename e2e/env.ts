// 화면 테스트 서버(playwright.config.ts)와 테스트가 같이 쓰는 값. 설정 파일이 읽으니 다른 코드를 가져오지 않는다.

// 테스트 서버만 쓰는 로그인 서명 키(32자 이상, lib/session.ts). 운영 키와 무관하다.
// 급여명세서 읽기(/api/payslip/extract)는 로그인 쿠키를 확인해서, 테스트가 이 키로 서명한 쿠키를 넣는다(support.ts의 addSessionCookie).
export const E2E_SESSION_SECRET = "e2e-only-session-secret-never-used-in-production";
