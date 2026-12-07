import type { NextRequest } from "next/server";
import { isAdmin } from "@/lib/admin";
import { dailyLimit } from "@/lib/daily-limit";
import { DATA_ENVS, PERIODS, loadRows, periodRange, summarize, type DataEnv, type Period, type Summary } from "@/lib/dashboard";
import { DbError } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

// 운영자 대시보드 (/admin 화면이 부른다). 운영자(ADMIN_USER_IDS, lib/admin.ts)만 볼 수 있다.
// GET /api/admin/stats?period=today|7d|30d|this_month|last_month&env=production|preview|development
//   → { data: Summary + { period, env, since, until, generatedAt, truncated } }
// 로그인 안 했으면 401, 운영자가 아니면 404(이런 주소가 없는 것처럼), DB 설정이 없으면 503.
// 이용 기록에는 개인정보가 없지만, 방문 수와 비용은 밖에 보일 숫자가 아니라서 막는다.
export type StatsResponse = Summary & {
  period: Period;
  env: DataEnv;
  since: string; // 기간 시작 (ISO)
  until: string; // 기간 끝 (ISO, 포함하지 않음). 지난 달이 아니면 오늘이 끝나는 자정
  generatedAt: string;
  truncated: boolean; // 기록이 너무 많아 오래된 것이 빠졌는지
};

const fail = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });

// 목록에 있는 값이면 그 값을, 아니면 기본값을 쓴다
const pick = <T extends string>(allowed: readonly T[], value: string | null, fallback: T): T =>
  allowed.find((v) => v === value) ?? fallback;

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return fail(401, "LOGIN_REQUIRED", "운영자 계정으로 로그인해 주세요.");
  if (!isAdmin(user)) return fail(404, "NOT_FOUND", "페이지를 찾을 수 없어요.");

  const params = request.nextUrl.searchParams;
  const period = pick(PERIODS, params.get("period"), "7d");
  const env = pick(DATA_ENVS, params.get("env"), "production");
  const now = new Date();
  const { start: since, end: until } = periodRange(period, now);

  try {
    const { rows, truncated } = await loadRows(env, since, until);
    const summary = summarize(rows, { period, now, limits: { read: dailyLimit("read"), explain: dailyLimit("explain") } });
    const data: StatsResponse = {
      ...summary,
      period,
      env,
      since: since.toISOString(),
      until: until.toISOString(),
      generatedAt: now.toISOString(),
      truncated,
    };
    return Response.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("admin stats", e instanceof Error ? e.message : e);
    return e instanceof DbError && e.code === "UNCONFIGURED"
      ? fail(503, "DB_UNAVAILABLE", "데이터베이스가 연결되지 않았어요. SUPABASE_URL과 비밀 키를 확인해 주세요.")
      : fail(500, "DB_ERROR", "이용 기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
  }
}
