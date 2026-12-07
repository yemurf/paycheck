import type { NextRequest } from "next/server";
import { isAdmin } from "@/lib/admin";
import { KRW_PER_USD } from "@/lib/ai-cost";
import { dailyLimit } from "@/lib/daily-limit";
import { DATA_ENVS, PERIODS, loadRows, periodRange, summarize } from "@/lib/dashboard";
import { DbError } from "@/lib/db";
import { EXPORT_FORMATS, EXPORT_KINDS, dailyCsv, eventsCsv, exportFilename } from "@/lib/export";
import { getSessionUser } from "@/lib/session";

// 운영자 대시보드 내보내기 (/admin 화면의 내려받기 버튼이 연다). 운영자(ADMIN_USER_IDS, lib/admin.ts)만 받을 수 있다.
// GET /api/admin/export?kind=daily|events&format=csv|json&period=today|7d|30d|this_month|last_month&env=production|preview|development
//   kind=daily  → 날짜별 기록 (화면의 표와 같은 숫자)
//   kind=events → 원본 이용 기록 (usage_events 그대로, 오래된 것부터)
// 성공하면 파일로 내려받게 응답한다(Content-Disposition: attachment).
// 로그인 안 했으면 401, 운영자가 아니면 404, DB 설정이 없으면 503 (/api/admin/stats와 같다).
// 이용 기록에는 누가 했는지 알 수 있는 값이 없어서, 파일에도 개인정보가 들어가지 않는다.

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
  const kind = pick(EXPORT_KINDS, params.get("kind"), "daily");
  const format = pick(EXPORT_FORMATS, params.get("format"), "csv");
  const period = pick(PERIODS, params.get("period"), "7d");
  const env = pick(DATA_ENVS, params.get("env"), "production");
  const now = new Date();
  const { start, end } = periodRange(period, now);

  try {
    const { rows, truncated } = await loadRows(env, start, end);
    const meta = {
      kind,
      period,
      env,
      since: start.toISOString(),
      until: end.toISOString(), // 포함하지 않는 끝
      generatedAt: now.toISOString(),
      truncated, // 기록이 3만 줄을 넘어 오래된 것이 빠졌는지
    };

    let body: string;
    if (kind === "daily") {
      const { daily } = summarize(rows, { period, now, limits: { read: dailyLimit("read"), explain: dailyLimit("explain") } });
      body = format === "csv" ? dailyCsv(daily) : JSON.stringify({ ...meta, krwPerUsd: KRW_PER_USD, daily }, null, 2);
    } else {
      const events = [...rows].reverse(); // 새것부터 받았으니 오래된 것부터로 뒤집는다
      body = format === "csv" ? eventsCsv(events) : JSON.stringify({ ...meta, events }, null, 2);
    }

    return new Response(body, {
      headers: {
        "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFilename({ kind, env, start, end, format })}"`,
        "Cache-Control": "no-store",
        "X-Truncated": truncated ? "1" : "0",
      },
    });
  } catch (e) {
    console.error("admin export", e instanceof Error ? e.message : e);
    return e instanceof DbError && e.code === "UNCONFIGURED"
      ? fail(503, "DB_UNAVAILABLE", "데이터베이스가 연결되지 않았어요. SUPABASE_URL과 비밀 키를 확인해 주세요.")
      : fail(500, "DB_ERROR", "이용 기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
  }
}
