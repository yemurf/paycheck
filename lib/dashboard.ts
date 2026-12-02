// 운영자 대시보드 (/admin). 이용 기록(usage_events)을 읽어 화면에 보여 줄 숫자로 센다.
// 새 표나 DB 함수를 만들지 않는다: 기간 안의 기록을 가져와 서버에서 센다 (summarize는 DB 없이 테스트한다).
// 이용 기록에는 누가 했는지가 없어서, 모든 숫자는 사람 수가 아니라 횟수다.
import { costUsd, modelKey } from "./ai-cost";
import { countsTowardLimit, kstDayStart } from "./daily-limit";
import { db } from "./db";

export const PERIODS = ["today", "7d", "30d"] as const;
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

export type Summary = {
  counts: {
    visits: number;
    contractReads: number; // 계약서 읽기 성공
    contractChecks: number;
    saves: number;
    payslipReads: number; // 급여명세서 읽기 성공
    payslipChecks: number;
    sampleReads: number; // contractReads 중 샘플 체험
    sampleChecks: number; // contractChecks 중 샘플 체험
  };
  // 오늘은 시간별 24칸, 7일·30일은 날짜별. checks는 계약서 점검 + 급여명세서 대조
  series: { label: string; visits: number; checks: number }[];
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
const PERIOD_DAYS: Record<Period, number> = { today: 1, "7d": 7, "30d": 30 };
const AI_KINDS: AiKind[] = ["extract", "check", "payslip_extract"];
const TOP_SOURCES = 8;
const TOP_PATHS = 5;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

// 기간의 시작. 오늘을 포함해 한국 시간 자정부터 센다 (7일 = 오늘 + 앞의 6일).
export function periodStart(period: Period, now = new Date()): Date {
  return new Date(kstDayStart(now).getTime() - (PERIOD_DAYS[period] - 1) * DAY_MS);
}

function emptySeries(period: Period, start: number): Summary["series"] {
  if (period === "today") {
    return Array.from({ length: 24 }, (_, hour) => ({ label: `${hour}시`, visits: 0, checks: 0 }));
  }
  return Array.from({ length: PERIOD_DAYS[period] }, (_, i) => {
    const day = new Date(start + i * DAY_MS + KST_OFFSET_MS); // 한국 시간을 UTC 자리에 놓고 읽는다
    return { label: `${day.getUTCMonth() + 1}/${day.getUTCDate()}`, visits: 0, checks: 0 };
  });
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
  const start = periodStart(period, now).getTime();
  const todayStart = kstDayStart(now).getTime();
  const bucketMs = period === "today" ? HOUR_MS : DAY_MS;

  const counts: Summary["counts"] = {
    visits: 0,
    contractReads: 0,
    contractChecks: 0,
    saves: 0,
    payslipReads: 0,
    payslipChecks: 0,
    sampleReads: 0,
    sampleChecks: 0,
  };
  const series = emptySeries(period, start);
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
    if (!(at >= start)) continue; // 기간 밖이거나 날짜를 못 읽은 기록

    const ok = row.outcome === "ok";
    const isCheck = row.kind === "check" || row.kind === "payslip_check";
    const bucket = series[Math.floor((at - start) / bucketMs)];
    const source = sources.get(row.source ?? "unknown") ?? { visits: 0, checks: 0 };
    sources.set(row.source ?? "unknown", source);

    if (row.kind === "visit") {
      counts.visits++;
      source.visits++;
      if (bucket) bucket.visits++;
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
    }
    if (row.kind === "check") {
      counts.contractChecks++;
      if (row.sample) counts.sampleChecks++;
    }
    if (row.kind === "save") counts.saves++;
    if (row.kind === "payslip_extract" && ok) counts.payslipReads++;
    if (row.kind === "payslip_check") counts.payslipChecks++;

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
        if (cost == null) {
          ai.unpricedCalls++;
        } else {
          ai.costUsd += cost;
          kind.cost += cost;
          kind.priced++;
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

// since 이후의 이용 기록을 새것부터 가져온다. 한 번에 1,000줄까지라 나눠서 받고, 빈 묶음이 오면 끝이다.
// 3만 줄을 넘으면 오래된 기록부터 잘리고 truncated가 켜진다 (화면에 알린다).
export async function loadRows(env: DataEnv, since: Date): Promise<{ rows: UsageRow[]; truncated: boolean }> {
  const rows: UsageRow[] = [];
  let before: number | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = [
      `select=${COLUMNS}`,
      `env=eq.${env}`,
      `created_at=gte.${encodeURIComponent(since.toISOString())}`,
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
