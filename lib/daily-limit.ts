// 하루 AI 호출 한도. 누군가 반복해서 불러 AI 요금이 불어나는 것을 막는다.
// IP당 분당 제한(lib/rate-limit.ts)은 서버 한 대의 메모리에서만 세고 IP를 바꾸면 피할 수 있어서, 전체 횟수를 따로 막는다.
// 새 표를 만들지 않고 이용 기록(usage_events)에서 오늘 횟수를 센다. 하루는 한국 시간 자정에 바뀐다.
// 기록은 응답을 보낸 뒤에 남으니, 동시에 몰리면 한도를 몇 번 넘길 수 있다 (요금을 막는 용도라 그 정도는 괜찮다).
import { db, dbConfigured } from "./db";

// 사진 읽기(계약서 + 급여명세서) 하루 한도. 환경변수 AI_DAILY_LIMIT으로 바꾼다 (본선 시연 날처럼 사람이 몰릴 때).
const DEFAULT_READ_LIMIT = 100;
// 쉬운 설명(/api/check)은 값을 고쳐 다시 점검할 때마다 부르니 읽기보다 넉넉하게 둔다.
const EXPLAINS_PER_READ = 3;

const KINDS = { read: ["extract", "payslip_extract"], explain: ["check"] } as const;
// 한도를 넘겼을 때 남기는 outcome. 실제로 AI를 부르지 않은 기록이라 오늘 횟수에서 뺀다.
const SKIPPED = { read: "DAILY_LIMIT", explain: "EXPLAIN_SKIPPED" } as const;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type AiCall = keyof typeof KINDS;

// 이 기록이 하루 한도에 들어가는지. 아래 overDailyLimit이 DB에 묻는 조건과 같다 (운영자 대시보드가 오늘 쓴 횟수를 셀 때 쓴다).
// outcome이 비어 있는 기록은 DB 조건(neq)에서도 빠진다.
export function countsTowardLimit(what: AiCall, kind: string, outcome: string | null): boolean {
  return (KINDS[what] as readonly string[]).includes(kind) && outcome != null && outcome !== SKIPPED[what];
}

export const DAILY_LIMIT_FAILURE = {
  status: 429,
  code: "DAILY_LIMIT",
  message: "오늘 준비한 점검 횟수가 모두 찼어요. 내일 다시 시도해 주세요.",
} as const;

export function dailyLimit(what: AiCall, raw = process.env.AI_DAILY_LIMIT): number {
  const n = raw == null || raw.trim() === "" ? NaN : Number(raw);
  const reads = Number.isInteger(n) && n >= 0 ? n : DEFAULT_READ_LIMIT;
  return what === "read" ? reads : reads * EXPLAINS_PER_READ;
}

// 한국 시간으로 오늘 0시
export function kstDayStart(now = new Date()): Date {
  return new Date(Math.floor((now.getTime() + KST_OFFSET_MS) / DAY_MS) * DAY_MS - KST_OFFSET_MS);
}

// 오늘 한도를 다 썼는지. DB가 없거나 응답이 없으면 막지 않는다: 한도 확인이 고장 났다고 점검까지 멈추면 안 된다.
export async function overDailyLimit(what: AiCall, now = new Date()): Promise<boolean> {
  if (!dbConfigured()) return false;
  const limit = dailyLimit(what);
  if (limit === 0) return true;
  // 개수만 필요해서 id를 한도만큼만 받아 센다. env는 이용 기록(lib/usage.ts toRow)과 같은 값이라 로컬 테스트가 실제 서비스 한도를 쓰지 않는다.
  const query = [
    "select=id",
    `env=eq.${process.env.VERCEL_ENV ?? "development"}`,
    `kind=in.(${KINDS[what].join(",")})`,
    `outcome=neq.${SKIPPED[what]}`,
    `created_at=gte.${encodeURIComponent(kstDayStart(now).toISOString())}`,
    `limit=${limit}`,
  ].join("&");
  try {
    const rows = await db<{ id: number }[]>(`usage_events?${query}`, { timeoutMs: 2000 });
    return rows.length >= limit;
  } catch (e) {
    console.error("daily limit check failed:", e instanceof Error ? e.message : e);
    return false;
  }
}
