import { defineConfig, devices } from "@playwright/test";

// 화면 테스트(npm run test:e2e). 리팩토링 전후에 화면 흐름이 그대로인지 본다 (docs/plan-refactor-perf.md 3장).
// 운영 DB와 AI를 쓰지 않는다: 서버를 모의 AI로 띄우고(MOCK_AI=1), DB 설정을 비운다.
// 개발 서버(3000)와 겹치지 않게 3210번을 쓴다.
const PORT = 3210;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI, // test.only를 지우지 않고 올리면 CI에서 실패
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    trace: "retain-on-failure",
  },
  // 폰 화면 하나로만 본다. 화면이 한 단(max-w-md)이고, 사용자는 안드로이드 폰으로 확인한다
  projects: [{ name: "mobile", use: { ...devices["Pixel 7"] } }],
  webServer: {
    // 배포본과 같게 프로덕션 빌드로 돌린다 (Next 문서의 권고)
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: BASE_URL,
    timeout: 300_000,
    // 평소에는 서버를 새로 빌드해 띄운다(옛 빌드로 통과하는 일이 없게).
    // 테스트를 고치는 동안에만 E2E_REUSE_SERVER=1로 이미 떠 있는 3210번 서버를 다시 쓴다
    reuseExistingServer: !!process.env.E2E_REUSE_SERVER,
    env: {
      MOCK_AI: "1",
      // 빈 값으로 넘기면 .env.local의 값보다 우선한다(Next는 이미 있는 환경변수를 덮어쓰지 않는다).
      // DB 설정이 없으면 이용 기록을 남기지 않고(lib/usage.ts), 로그인도 되지 않는다(lib/session.ts)
      SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_URL: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      SUPABASE_SECRET_KEY: "",
      SESSION_SECRET: "",
    },
  },
});
