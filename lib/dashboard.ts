// 운영자 대시보드 (/admin). 이용 기록(usage_events)을 읽어 화면에 보여 줄 숫자로 센다.
// 새 표나 DB 함수를 만들지 않는다: 기간 안의 기록을 가져와 서버에서 센다 (summarize는 DB 없이 테스트한다).
// 내보내기(/api/admin/export, lib/export.ts)도 같은 집계를 쓴다. 화면의 표와 파일의 숫자가 같아야 한다.
// 이용 기록에는 누가 했는지가 없어서, 숫자는 사람 수가 아니라 횟수다.
// 신규 가입만 사람 수다: 처음 로그인했을 때 한 번만 signup 줄이 남는다 (lib/members.ts).
import { costUsd, modelKey } from "./ai-cost";
import { countsTowardLimit, kstDayStart } from "./daily-limit";
import { db } from "./db";

export const PERIODS = ["today", "7d", "30d", "this_month", "last_month"] as const;
export type Period = (typeof PERIODS)[number];
// 이용 기록의 env (lib/usage.ts toRow). 실제 서비스 숫자와 개발 중 기록을 섞지 않는다.
export const DATA_ENVS = ["production", "preview", "development"] as const;
export type DataEnv = (typeof DATA_ENVS)[number];

export type UsageRow = {
  id: number;
  created_at: string;
  kind: string;
  source: string | null;
  path: string | null;
  sample: boolean | null;
  outcome: string | null;
  ms: number | null;
  model: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  statuses: Record<string, string> | null;
};

export type StatusCounts = { problem: number; check: number; ok: number };
export type AiKind = "extract" | "check" | "payslip_extract";

export type DailyRow = {
  date: string; // 한국 날짜 "2026-12-01"
  visits: number;
  signups: number; // 처음 로그인한 사람 수
  contractReads: number; // 성공한 것만 (counts와 같은 기준)
  contractChecks: number;
  saves: number;
  payslipReads: number;
  payslipChecks: number;
  aiCalls: number; // AI를 부른 횟수 (모델이 적힌 기록)
  costUsd: number; // 단가를 아는 호출만 더한 값
};

export type Summary = {
  counts: {
    visits: number;
    signups: number; // 처음 로그인한 사람 수 (회원 표를 만든 뒤부터 센다)
    contractReads: number; // 계약서 읽기 성공
    contractChecks: number;
    saves: number;
    payslipReads: number; // 급여명세서 읽기 성공
    payslipChecks: number;
    sampleReads: number; // contractReads 중 샘플 체험
    sampleChecks: number; // contractChecks 중 샘플 체험
  };
  // 오늘은 시간별 24칸, 그 밖에는 날짜별. checks는 계약서 점검 + 급여명세서 대조
  series: { label: string; visits: number; checks: number }[];
  // 날짜별 기록 (표와 내보내기). 한국 날짜마다 한 줄이고 오늘만 보면 한 줄이다. 줄의 합은 counts와 같다
  daily: DailyRow[];
  sources: { source: string; visits: number; checks: number }[]; // 방문 많은 순 8곳
  otherSources: { places: number; visits: number; checks: number } | null; // 나머지를 합친 줄
  paths: { path: string; visits: number }[]; // 처음 들어온 페이지 5곳
  ai: {
    calls: number;
    inputTokens: number;
    outputTokens: number;
    costUsd: number; // 단가를 아는 호출만 더한 값
    unpricedCalls: number; // 단가를 모르는 모델로 부른 횟수
    byModel: { model: string; calls: number; inputTokens: number; outputTokens: number; costUsd: number | null }[];
    byKind: { kind: AiKind; calls: number; inputTokens: number; outputTokens: number; avgCostUsd: number | null }[];
  };
  // 오늘 쓴 하루 한도 (lib/daily-limit.ts). 고른 기간과 상관없이 오늘 기준
  today: { reads: { used: number; limit: number }; explains: { used: number; limit: number } };
  quality: { kind: AiKind; attempts: number; ok: number; medianMs: number | null; p95Ms: number | null }[];
  failures: { kind: AiKind; outcome: string; count: number }[]; // 많은 순
  rules: ({ id: string; total: number } & StatusCounts)[]; // 계약서(R) → 급여명세서(P), 번호순. 샘플 체험 제외
};

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const PERIOD_DAYS = { today: 1, "7d": 7, "30d": 30 } as const; // 오늘부터 거꾸로 세는 기간
const AI_KINDS: AiKind[] = ["extract", "check", "payslip_extract"];
const TOP_SOURCES = 8;
const TOP_PATHS = 5;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

// 한국 시간으로 그 달 1일 0시. monthOffset이 -1이면 지난달, 1이면 다음 달
function kstMonthStart(now: Date, monthOffset = 0): Date {
  const kst = new Date(now.getTime() + KST_OFFSET_MS); // 한국 시간을 UTC 자리에 놓고 읽는다
  return new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() + monthOffset, 1) - KST_OFFSET_MS);
}

// 기간의 시작과 끝. 끝은 포함하지 않는다. 날짜는 모두 한국 시간 자정에서 가른다.
//   오늘·7일·30일: 오늘을 포함해 거꾸로 센다 (7일 = 오늘 + 앞의 6일)
//   이번 달: 1일부터 오늘까지.  지난 달: 지난달 1일부터 말일까지
export function periodRange(period: Period, now = new Date()): { start: Date; end: Date } {
  const today = kstDayStart(now).getTime();
  const tomorrow = new Date(today + DAY_MS);
  if (period === "this_month") return { start: kstMonthStart(now), end: tomorrow };
  if (period === "last_month") return { start: kstMonthStart(now, -1), end: kstMonthStart(now) };
  return { start: new Date(today - (PERIOD_DAYS[period] - 1) * DAY_MS), end: tomorrow };
}

export function periodStart(period: Period, now = new Date()): Date {
  return periodRange(period, now).start;
}

// 한국 날짜 "2026-12-01"
export function kstDate(at: Date): string {
  return new Date(at.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

function emptySeries(period: Period, start: number, days: number): Summary["series"] {
  if (period === "today") {
    return Array.from({ length: 24 }, (_, hour) => ({ label: `${hour}시`, visits: 0, checks: 0 }));
  }
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(start + i * DAY_MS + KST_OFFSET_MS); // 한국 시간을 UTC 자리에 놓고 읽는다
    return { label: `${day.getUTCMonth() + 1}/${day.getUTCDate()}`, visits: 0, checks: 0 };
  });
}

function emptyDaily(start: number, days: number): DailyRow[] {
  return Array.from({ length: days }, (_, i) => ({
    date: kstDate(new Date(start + i * DAY_MS)),
    visits: 0,
    signups: 0,
    contractReads: 0,
    contractChecks: 0,
    saves: 0,
    payslipReads: 0,
    payslipChecks: 0,
    aiCalls: 0,
    costUsd: 0,
  }));
}

// 작은 값부터 줄 세웠을 때 p 지점의 값 (p=0.5면 가운데 값)
function percentile(sorted: number[], p: number): number | null {
  return sorted.length === 0 ? null : sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
}

// R1, R2, … P1, P2 순
function ruleOrder(a: string, b: string): number {
  const group = (id: string) => (id.startsWith("R") ? 0 : id.startsWith("P") ? 1 : 2);
  return group(a) - group(b) || a.localeCompare(b, "en", { numeric: true });
}

export function summarize(
  rows: UsageRow[],
  { period, now, limits }: { period: Period; now: Date; limits: { read: number; explain: number } },
): Summary {
  const range = periodRange(period, now);
  const start = range.start.getTime();
  const end = range.end.getTime();
  const days = Math.round((end - start) / DAY_MS);
  const todayStart = kstDayStart(now).getTime();
  const bucketMs = period === "today" ? HOUR_MS : DAY_MS;

  const counts: Summary["counts"] = {
    visits: 0,
    signups: 0,
    contractReads: 0,
    contractChecks: 0,
    saves: 0,
    payslipReads: 0,
    payslipChecks: 0,
    sampleReads: 0,
    sampleChecks: 0,
  };
  const series = emptySeries(period, start, days);
  const daily = emptyDaily(start, days);
  const sources = new Map<string, { visits: number; checks: number }>();
  const paths = new Map<string, number>();
  const models = new Map<string, { calls: number; inputTokens: number; outputTokens: number; costUsd: number | null }>();
  const kinds = new Map(
    AI_KINDS.map((kind) => [
      kind,
      { calls: 0, inputTokens: 0, outputTokens: 0, cost: 0, priced: 0, attempts: 0, ok: 0, ms: [] as number[] },
    ]),
  );
  const failures = new Map<string, { kind: AiKind; outcome: string; count: number }>();
  const rules = new Map<string, StatusCounts>();
  const today = { reads: 0, explains: 0 };
  const ai = { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, unpricedCalls: 0 };

  for (const row of rows) {
    const at = Date.parse(row.created_at);
    if (!(at >= start && at < end)) continue; // 기간 밖이거나 날짜를 못 읽은 기록

    const ok = row.outcome === "ok";
    const isCheck = row.kind === "check" || row.kind === "payslip_check";
    const bucket = series[Math.floor((at - start) / bucketMs)];
    const day = daily[Math.floor((at - start) / DAY_MS)];
    if (row.kind === "signup") {
      // 가입은 카카오에서 돌아오는 길에 남겨서 유입 경로가 없다. 횟수만 세고 넘어간다
      counts.signups++;
      if (day) day.signups++;
      continue;
    }

    const source = sources.get(row.source ?? "unknown") ?? { visits: 0, checks: 0 };
    sources.set(row.source ?? "unknown", source);

    if (row.kind === "visit") {
      counts.visits++;
      source.visits++;
      if (bucket) bucket.visits++;
      if (day) day.visits++;
      if (row.path) {
        // 저장한 계약서 번호는 사람마다 달라서 한 줄로 모은다: /my/3f2a…/payslip → /my/:id/payslip
        const path = row.path.replace(UUID, ":id");
        paths.set(path, (paths.get(path) ?? 0) + 1);
      }
    }
    if (isCheck) {
      source.checks++;
      if (bucket) bucket.checks++;
    }
    if (row.kind === "extract" && ok) {
      counts.contractReads++;
      if (row.sample) counts.sampleReads++;
      if (day) day.contractReads++;
    }
    if (row.kind === "check") {
      counts.contractChecks++;
      if (row.sample) counts.sampleChecks++;
      if (day) day.contractChecks++;
    }
    if (row.kind === "save") {
      counts.saves++;
      if (day) day.saves++;
    }
    if (row.kind === "payslip_extract" && ok) {
      counts.payslipReads++;
      if (day) day.payslipReads++;
    }
    if (row.kind === "payslip_check") {
      counts.payslipChecks++;
      if (day) day.payslipChecks++;
    }

    if (at >= todayStart) {
      if (countsTowardLimit("read", row.kind, row.outcome)) today.reads++;
      if (countsTowardLimit("explain", row.kind, row.outcome)) today.explains++;
    }

    const kind = kinds.get(row.kind as AiKind);
    if (kind) {
      kind.attempts++;
      if (ok) {
        kind.ok++;
        if (row.ms != null) kind.ms.push(row.ms);
      } else if (row.outcome) {
        const key = `${row.kind}:${row.outcome}`;
        const failure = failures.get(key) ?? { kind: row.kind as AiKind, outcome: row.outcome, count: 0 };
        failure.count++;
        failures.set(key, failure);
      }
      if (row.model) {
        const input = row.input_tokens ?? 0;
        const output = row.output_tokens ?? 0;
        const cost = costUsd(row.model, input, output);
        const name = modelKey(row.model);
        const model = models.get(name) ?? { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: cost == null ? null : 0 };
        model.calls++;
        model.inputTokens += input;
        model.outputTokens += output;
        if (cost != null && model.costUsd != null) model.costUsd += cost;
        models.set(name, model);

        kind.calls++;
        kind.inputTokens += input;
        kind.outputTokens += output;
        ai.calls++;
        ai.inputTokens += input;
        ai.outputTokens += output;
        if (day) day.aiCalls++;
        if (cost == null) {
          ai.unpricedCalls++;
        } else {
          ai.costUsd += cost;
          kind.cost += cost;
          kind.priced++;
          if (day) day.costUsd += cost;
        }
      }
    }

    // 자주 걸리는 조항. 샘플 계약서는 일부러 문제가 들어 있어서 뺀다.
    if (isCheck && row.statuses && row.sample !== true) {
      for (const [id, status] of Object.entries(row.statuses)) {
        if (status !== "problem" && status !== "check" && status !== "ok") continue;
        const rule = rules.get(id) ?? { problem: 0, check: 0, ok: 0 };
        rule[status]++;
        rules.set(id, rule);
      }
    }
  }

  const ranked = [...sources.entries()]
    .map(([source, n]) => ({ source, ...n }))
    .filter((s) => s.visits > 0 || s.checks > 0)
    .sort((a, b) => b.visits - a.visits || b.checks - a.checks || a.source.localeCompare(b.source));
  const rest = ranked.slice(TOP_SOURCES);

  return {
    counts,
    series,
    daily,
    sources: ranked.slice(0, TOP_SOURCES),
    otherSources:
      rest.length === 0
        ? null
        : {
            places: rest.length,
            visits: rest.reduce((sum, s) => sum + s.visits, 0),
            checks: rest.reduce((sum, s) => sum + s.checks, 0),
          },
    paths: [...paths.entries()]
      .map(([path, visits]) => ({ path, visits }))
      .sort((a, b) => b.visits - a.visits || a.path.localeCompare(b.path))
      .slice(0, TOP_PATHS),
    ai: {
      ...ai,
      byModel: [...models.entries()].map(([model, m]) => ({ model, ...m })).sort((a, b) => b.calls - a.calls),
      byKind: AI_KINDS.map((kind) => {
        const k = kinds.get(kind)!;
        return {
          kind,
          calls: k.calls,
          inputTokens: k.inputTokens,
          outputTokens: k.outputTokens,
          avgCostUsd: k.priced === 0 ? null : k.cost / k.priced,
        };
      }),
    },
    today: {
      reads: { used: today.reads, limit: limits.read },
      explains: { used: today.explains, limit: limits.explain },
    },
    quality: AI_KINDS.map((kind) => {
      const k = kinds.get(kind)!;
      const sorted = [...k.ms].sort((a, b) => a - b);
      return { kind, attempts: k.attempts, ok: k.ok, medianMs: percentile(sorted, 0.5), p95Ms: percentile(sorted, 0.95) };
    }),
    failures: [...failures.values()].sort((a, b) => b.count - a.count || a.outcome.localeCompare(b.outcome)),
    rules: [...rules.entries()]
      .sort(([a], [b]) => ruleOrder(a, b))
      .map(([id, s]) => ({ id, total: s.problem + s.check + s.ok, ...s })),
  };
}

const COLUMNS = "id,created_at,kind,source,path,sample,outcome,ms,model,input_tokens,output_tokens,statuses";
const PAGE = 1000; // Supabase가 한 번에 돌려주는 기본 최대 줄 수
const MAX_PAGES = 30;

// since 이후(until을 주면 그 전까지)의 이용 기록을 새것부터 가져온다. 한 번에 1,000줄까지라 나눠서 받고, 빈 묶음이 오면 끝이다.
// 3만 줄을 넘으면 오래된 기록부터 잘리고 truncated가 켜진다 (화면에 알린다).
export async function loadRows(env: DataEnv, since: Date, until?: Date): Promise<{ rows: UsageRow[]; truncated: boolean }> {
  const rows: UsageRow[] = [];
  let before: number | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = [
      `select=${COLUMNS}`,
      `env=eq.${env}`,
      `created_at=gte.${encodeURIComponent(since.toISOString())}`,
      ...(until ? [`created_at=lt.${encodeURIComponent(until.toISOString())}`] : []),
      ...(before == null ? [] : [`id=lt.${before}`]),
      "order=id.desc",
      `limit=${PAGE}`,
    ].join("&");
    const batch: UsageRow[] = await db<UsageRow[]>(`usage_events?${query}`);
    if (batch.length === 0) return { rows, truncated: false };
    rows.push(...batch);
    before = batch[batch.length - 1].id;
  }
  return { rows, truncated: true };
}
