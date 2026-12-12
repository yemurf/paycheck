import { configDefaults, defineConfig } from "vitest/config";

// 단위 테스트(npm test)가 돌리지 않을 곳.
// - .claude: 작업용 worktree 사본. 빼지 않으면 사본마다 같은 테스트를 또 돌린다
// - e2e: 화면 테스트(Playwright, npm run test:e2e). 파일 이름이 *.spec.ts라 vitest의 기본 대상에 걸린다
export default defineConfig({
  // tsconfig.json의 paths("@/*")를 그대로 쓴다. 라우트 파일(app/api/**/route.ts)이 "@/lib/…"로 불러오므로
  // 라우트 테스트(route.test.ts)를 돌리려면 필요하다
  resolve: { tsconfigPaths: true },
  test: {
    exclude: [...configDefaults.exclude, ".claude/**", "e2e/**"],
  },
});
