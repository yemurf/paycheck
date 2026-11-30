import { afterEach, describe, expect, it, vi } from "vitest";
import { dailyLimit, kstDayStart, overDailyLimit } from "./daily-limit";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

// Supabase가 rows개를 돌려준다고 치고, 어떤 주소로 물었는지 urls에 모은다
function stubDb(rows: number | "down", urls: string[] = []) {
  vi.stubEnv("SUPABASE_URL", "https://db.example");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_x");
  vi.stubGlobal("fetch", async (url: string) => {
    urls.push(decodeURIComponent(url));
    if (rows === "down") throw new Error("timeout");
    return new Response(JSON.stringify(Array.from({ length: rows }, (_, id) => ({ id }))));
  });
  return urls;
}

describe("하루 AI 호출 한도", () => {
  it("기본은 읽기 100번, 설명은 그 3배", () => {
    expect(dailyLimit("read", undefined)).toBe(100);
    expect(dailyLimit("explain", undefined)).toBe(300);
  });

  it("환경변수로 바꿀 수 있고, 이상한 값이면 기본값을 쓴다", () => {
    expect(dailyLimit("read", "250")).toBe(250);
    expect(dailyLimit("explain", "250")).toBe(750);
    expect(dailyLimit("read", "0")).toBe(0);
    for (const bad of ["", " ", "abc", "-5", "1.5"]) expect(dailyLimit("read", bad)).toBe(100);
  });

  it("하루는 한국 시간 자정에 바뀐다", () => {
    // 한국 11/30 08:59 → 오늘 0시는 UTC로 11/29 15:00
    expect(kstDayStart(new Date("2026-11-29T23:59:00Z")).toISOString()).toBe("2026-11-29T15:00:00.000Z");
    // 한국 11/30 23:59 → 같은 날
    expect(kstDayStart(new Date("2026-11-30T14:59:59Z")).toISOString()).toBe("2026-11-29T15:00:00.000Z");
    // 한국 12/1 00:00 → 다음 날
    expect(kstDayStart(new Date("2026-11-30T15:00:00Z")).toISOString()).toBe("2026-11-30T15:00:00.000Z");
  });

  it("오늘 횟수가 한도에 못 미치면 통과, 다 찼으면 막는다", async () => {
    stubDb(99);
    expect(await overDailyLimit("read")).toBe(false);
    stubDb(100);
    expect(await overDailyLimit("read")).toBe(true);
  });

  it("오늘, 이 환경에서 실제로 AI를 부른 읽기만 센다", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    const urls = stubDb(0);
    await overDailyLimit("read", new Date("2026-11-30T03:00:00Z"));
    expect(urls[0]).toContain("usage_events?");
    expect(urls[0]).toContain("env=eq.production");
    expect(urls[0]).toContain("kind=in.(extract,payslip_extract)");
    expect(urls[0]).toContain("outcome=neq.DAILY_LIMIT");
    expect(urls[0]).toContain("created_at=gte.2026-11-29T15:00:00.000Z");
    expect(urls[0]).toContain("limit=100");
  });

  it("설명은 점검 기록으로 따로 센다", async () => {
    const urls = stubDb(300);
    expect(await overDailyLimit("explain")).toBe(true);
    expect(urls[0]).toContain("kind=in.(check)");
    expect(urls[0]).toContain("outcome=neq.EXPLAIN_SKIPPED");
    expect(urls[0]).toContain("limit=300");
  });

  it("DB가 없거나 응답이 없으면 막지 않는다", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    expect(await overDailyLimit("read")).toBe(false);
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubDb("down");
    expect(await overDailyLimit("read")).toBe(false);
  });

  it("한도를 0으로 두면 DB를 묻지 않고 막는다", async () => {
    vi.stubEnv("AI_DAILY_LIMIT", "0");
    const urls = stubDb(0);
    expect(await overDailyLimit("read")).toBe(true);
    expect(urls).toHaveLength(0);
  });
});
