// IP당 분당 30회. 서버 인스턴스 메모리에만 두는 간이 제한이라
// Vercel에서 인스턴스가 여러 개 뜨면 인스턴스마다 따로 센다.
// PRD 8장은 5회였지만, 행사장 와이파이처럼 여러 사람이 IP 하나를 함께 쓰면 1분에 6번째 사람부터 막혀서 올렸다.
// 요금은 하루 한도(lib/daily-limit.ts)가 막는다.
const WINDOW_MS = 60_000;
const LIMIT = 30;

const hits = new Map<string, number[]>();

// key는 "extract:1.2.3.4"처럼 라우트별로 따로 센다.
export function isRateLimited(key: string, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  return false;
}

export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
}
