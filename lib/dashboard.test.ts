import { afterEach, describe, expect, it, vi } from "vitest";
import { loadRows, periodStart, summarize, type Period, type UsageRow } from "./dashboard";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

// 지금: 한국 시간 2026-12-01 12:00
const NOW = new Date("2026-12-01T03:00:00Z");
const LIMITS = { read: 100, explain: 300 };

let nextId = 1;
// at: 한국 시간 "12/1 09:30" 같은 값 대신 UTC ISO 문자열로 적는다
function row(kind: string, at: string, extra: Partial<UsageRow> = {}): UsageRow {
  return {
    id: nextId++,
    created_at: at,
    kind,
    source: "direct",
    path: null,
    sample: null,
    outcome: kind === "visit" ? null : "ok",
    ms: null,
    model: null,
    input_tokens: null,
    output_tokens: null,
    statuses: null,
    ...extra,
  };
}

const sum = (rows: UsageRow[], period: Period = "7d") => summarize(rows, { period, now: NOW, limits: LIMITS });

describe("운영자 대시보드: 기간", () => {
  it("오늘을 포함해 한국 시간 자정부터 센다", () => {
    expect(periodStart("today", NOW).toISOString()).toBe("2026-11-30T15:00:00.000Z"); // 12/1 0시
    expect(periodStart("7d", NOW).toISOString()).toBe("2026-11-24T15:00:00.000Z"); // 11/25 0시
    expect(periodStart("30d", NOW).toISOString()).toBe("2026-11-01T15:00:00.000Z"); // 11/2 0시
  });

  it("기간 밖의 기록은 세지 않는다", () => {
    const rows = [row("visit", "2026-11-24T14:59:59Z"), row("visit", "2026-11-24T15:00:00Z"), row("visit", "이상한 날짜")];
    expect(sum(rows).counts.visits).toBe(1);
  });
});

describe("운영자 대시보드: 횟수", () => {
  it("읽기는 성공한 것만, 점검·저장은 모두 센다", () => {
    const at = "2026-12-01T01:00:00Z";
    const s = sum([
      row("visit", at),
      row("visit", at),
      row("extract", at),
      row("extract", at, { outcome: "NOT_CONTRACT" }),
      row("check", at),
      row("check", at, { outcome: "EXPLAIN_FAILED" }), // 설명만 실패했고 판정은 나갔다
      row("save", at),
      row("payslip_extract", at),
      row("payslip_extract", at, { outcome: "NOT_PAYSLIP" }),
      row("payslip_check", at),
    ]);
    expect(s.counts).toMatchObject({ visits: 2, contractReads: 1, contractChecks: 2, saves: 1, payslipReads: 1, payslipChecks: 1 });
  });

  it("샘플 체험을 따로 센다", () => {
    const at = "2026-12-01T01:00:00Z";
    const s = sum([
      row("extract", at, { sample: true }),
      row("extract", at, { sample: false }),
      row("check", at, { sample: true }),
      row("check", at, { sample: true }),
      row("check", at, { sample: false }),
    ]);
    expect(s.counts).toMatchObject({ contractReads: 2, sampleReads: 1, contractChecks: 3, sampleChecks: 2 });
  });
});

describe("운영자 대시보드: 추이", () => {
  it("7일은 한국 날짜별 7칸이고 오늘이 마지막 칸이다", () => {
    const s = sum([
      row("visit", "2026-11-24T15:00:00Z"), // 한국 11/25 00:00
      row("visit", "2026-11-30T14:59:59Z"), // 한국 11/30 23:59
      row("visit", "2026-11-30T15:00:00Z"), // 한국 12/1 00:00
      row("check", "2026-12-01T02:00:00Z"),
      row("payslip_check", "2026-12-01T02:30:00Z"),
    ]);
    expect(s.series.map((b) => b.label)).toEqual(["11/25", "11/26", "11/27", "11/28", "11/29", "11/30", "12/1"]);
    expect(s.series.map((b) => b.visits)).toEqual([1, 0, 0, 0, 0, 1, 1]);
    expect(s.series[6].checks).toBe(2);
  });

  it("오늘은 한국 시간별 24칸이다", () => {
    const s = sum([row("visit", "2026-11-30T15:10:00Z"), row("visit", "2026-12-01T02:59:00Z"), row("check", "2026-12-01T02:00:00Z")], "today");
    expect(s.series).toHaveLength(24);
    expect(s.series[0]).toEqual({ label: "0시", visits: 1, checks: 0 });
    expect(s.series[11]).toEqual({ label: "11시", visits: 1, checks: 1 });
  });

  it("30일은 30칸이다", () => {
    const s = sum([], "30d");
    expect(s.series).toHaveLength(30);
    expect(s.series[0].label).toBe("11/2");
    expect(s.series[29].label).toBe("12/1");
  });
});

describe("운영자 대시보드: 유입 경로", () => {
  it("방문이 많은 순으로 세우고 점검 횟수를 같이 센다", () => {
    const at = "2026-12-01T01:00:00Z";
    const s = sum([
      row("visit", at, { source: "instagram", path: "/" }),
      row("visit", at, { source: "instagram", path: "/check" }),
      row("visit", at, { source: "direct", path: "/" }),
      row("check", at, { source: "instagram" }),
      row("payslip_check", at, { source: "direct" }),
      row("save", at, { source: "kakao" }), // 방문도 점검도 아니면 줄을 만들지 않는다
    ]);
    expect(s.sources).toEqual([
      { source: "instagram", visits: 2, checks: 1 },
      { source: "direct", visits: 1, checks: 1 },
    ]);
    expect(s.otherSources).toBeNull();
    expect(s.paths).toEqual([
      { path: "/", visits: 2 },
      { path: "/check", visits: 1 },
    ]);
  });

  it("처음 들어온 페이지에서 저장한 계약서 번호는 :id로 모은다", () => {
    const at = "2026-12-01T01:00:00Z";
    const s = sum([
      row("visit", at, { path: "/my/d2ed9a3b-01b9-49c8-abca-eeb78d56392c/payslip" }),
      row("visit", at, { path: "/my/11111111-2222-3333-4444-555555555555/payslip" }),
      row("visit", at, { path: "/my" }),
    ]);
    expect(s.paths).toEqual([
      { path: "/my/:id/payslip", visits: 2 },
      { path: "/my", visits: 1 },
    ]);
  });

  it("8곳을 넘으면 나머지를 한 줄로 합친다", () => {
    const at = "2026-12-01T01:00:00Z";
    const rows = Array.from({ length: 10 }, (_, i) => [
      ...Array.from({ length: 10 - i }, () => row("visit", at, { source: `s${i}` })),
      row("check", at, { source: `s${i}` }),
    ]).flat();
    const s = sum(rows);
    expect(s.sources).toHaveLength(8);
    expect(s.sources[0]).toEqual({ source: "s0", visits: 10, checks: 1 });
    expect(s.otherSources).toEqual({ places: 2, visits: 3, checks: 2 }); // s8(2번) + s9(1번)
  });
});

describe("운영자 대시보드: AI 사용량", () => {
  it("모델별·종류별 토큰과 예상 비용을 더한다", () => {
    const at = "2026-12-01T01:00:00Z";
    const sonnet = { model: "anthropic/claude-sonnet-5.5" };
    const s = sum([
      row("extract", at, { ...sonnet, input_tokens: 10_000, output_tokens: 1_000 }), // $0.03
      row("extract", at, { ...sonnet, input_tokens: 20_000, output_tokens: 1_000 }), // $0.05
      row("check", at, { model: "claude-haiku-5-5", input_tokens: 10_000, output_tokens: 2_000 }), // $0.002
      row("check", at), // AI를 부르지 않은 점검 (MOCK_AI, 한도 초과)
    ]);
    expect(s.ai).toMatchObject({ calls: 3, inputTokens: 40_000, outputTokens: 4_000, unpricedCalls: 0 });
    expect(s.ai.costUsd).toBeCloseTo(0.082, 6);
    expect(s.ai.byModel.map((m) => [m.model, m.calls])).toEqual([
      ["claude-sonnet-5-5", 2],
      ["claude-haiku-5-5", 1],
    ]);
    expect(s.ai.byModel[0].costUsd).toBeCloseTo(0.08, 6);
    const extract = s.ai.byKind.find((k) => k.kind === "extract")!;
    expect(extract.calls).toBe(2);
    expect(extract.avgCostUsd).toBeCloseTo(0.04, 6);
    expect(s.ai.byKind.find((k) => k.kind === "check")!.avgCostUsd).toBeCloseTo(0.002, 6);
    expect(s.ai.byKind.find((k) => k.kind === "payslip_extract")).toMatchObject({ calls: 0, avgCostUsd: null });
  });

  it("단가를 모르는 모델은 비용에서 빼고 몇 번인지 알린다", () => {
    const at = "2026-12-01T01:00:00Z";
    const s = sum([
      row("extract", at, { model: "new-model", input_tokens: 1_000, output_tokens: 100 }),
      row("extract", at, { model: "claude-haiku-5-5", input_tokens: 10_000, output_tokens: 0 }), // $0.001
    ]);
    expect(s.ai.unpricedCalls).toBe(1);
    expect(s.ai.costUsd).toBeCloseTo(0.001, 6);
    expect(s.ai.byModel.find((m) => m.model === "new-model")!.costUsd).toBeNull();
    expect(s.ai.byKind.find((k) => k.kind === "extract")!.avgCostUsd).toBeCloseTo(0.001, 6); // 단가를 아는 1번의 평균
  });

  it("오늘 쓴 하루 한도는 한도 확인과 같은 기준으로 센다", () => {
    const today = "2026-12-01T01:00:00Z";
    const yesterday = "2026-11-30T10:00:00Z";
    const s = sum([
      row("extract", today),
      row("extract", today, { outcome: "NOT_CONTRACT" }), // AI를 불렀으니 센다
      row("extract", today, { outcome: "DAILY_LIMIT" }), // 한도에 막혀 부르지 않았다
      row("payslip_extract", today),
      row("extract", yesterday),
      row("check", today),
      row("check", today, { outcome: "EXPLAIN_SKIPPED" }),
      row("check", yesterday),
      row("payslip_check", today), // AI를 부르지 않는다
    ]);
    expect(s.today).toEqual({ reads: { used: 3, limit: 100 }, explains: { used: 1, limit: 300 } });
  });
});

describe("운영자 대시보드: 오류와 속도", () => {
  it("종류별 시도·성공과 응답 시간(가운데 값, 느린 5%)을 낸다", () => {
    const at = "2026-12-01T01:00:00Z";
    const s = sum([
      ...[1000, 2000, 3000, 4000, 10_000].map((ms) => row("extract", at, { ms })),
      row("extract", at, { outcome: "TIMEOUT", ms: 60_000 }), // 실패한 요청은 속도에 넣지 않는다
      row("extract", at, { outcome: "TIMEOUT", ms: 60_000 }),
      row("extract", at, { outcome: "NOT_CONTRACT", ms: 3000 }),
      row("check", at, { outcome: "EXPLAIN_FAILED" }),
    ]);
    expect(s.quality.find((q) => q.kind === "extract")).toEqual({ kind: "extract", attempts: 8, ok: 5, medianMs: 3000, p95Ms: 10_000 });
    expect(s.quality.find((q) => q.kind === "check")).toEqual({ kind: "check", attempts: 1, ok: 0, medianMs: null, p95Ms: null });
    expect(s.failures).toEqual([
      { kind: "extract", outcome: "TIMEOUT", count: 2 },
      { kind: "check", outcome: "EXPLAIN_FAILED", count: 1 },
      { kind: "extract", outcome: "NOT_CONTRACT", count: 1 },
    ]);
  });
});

describe("운영자 대시보드: 자주 걸리는 조항", () => {
  it("규칙별 판정을 세고, 샘플 체험은 뺀다", () => {
    const at = "2026-12-01T01:00:00Z";
    const s = sum([
      row("check", at, { sample: false, statuses: { R1: "problem", R4: "ok", R5: "check" } }),
      row("check", at, { sample: false, statuses: { R1: "ok", R4: "ok", R7: "problem" } }),
      row("check", at, { sample: true, statuses: { R1: "problem", R4: "problem" } }),
      row("payslip_check", at, { statuses: { P1: "check", P10: "ok", P2: "ok", X: "이상한 값" } }),
    ]);
    expect(s.rules).toEqual([
      { id: "R1", total: 2, problem: 1, check: 0, ok: 1 },
      { id: "R4", total: 2, problem: 0, check: 0, ok: 2 },
      { id: "R5", total: 1, problem: 0, check: 1, ok: 0 },
      { id: "R7", total: 1, problem: 1, check: 0, ok: 0 },
      { id: "P1", total: 1, problem: 0, check: 1, ok: 0 },
      { id: "P2", total: 1, problem: 0, check: 0, ok: 1 },
      { id: "P10", total: 1, problem: 0, check: 0, ok: 1 },
    ]);
  });
});

describe("운영자 대시보드: 기록 가져오기", () => {
  // Supabase가 묶음(batches)을 차례로 돌려준다고 치고, 어떤 주소로 물었는지 urls에 모은다
  function stubDb(batches: number[], urls: string[] = []) {
    vi.stubEnv("SUPABASE_URL", "https://db.example");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_x");
    let id = 100_000;
    let call = 0;
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(decodeURIComponent(url));
      const size = batches[Math.min(call++, batches.length - 1)];
      return new Response(JSON.stringify(Array.from({ length: size }, () => ({ id: id-- }))));
    });
    return urls;
  }

  it("환경과 기간으로 걸러 새것부터 받고, 빈 묶음이 오면 멈춘다", async () => {
    const urls = stubDb([1000, 3, 0]);
    const { rows, truncated } = await loadRows("production", new Date("2026-11-24T15:00:00Z"));
    expect(rows).toHaveLength(1003);
    expect(truncated).toBe(false);
    expect(urls).toHaveLength(3);
    expect(urls[0]).toContain("env=eq.production");
    expect(urls[0]).toContain("created_at=gte.2026-11-24T15:00:00.000Z");
    expect(urls[0]).toContain("order=id.desc");
    expect(urls[0]).not.toContain("id=lt.");
    // 다음 묶음은 앞에서 받은 마지막 번호보다 작은 것부터
    expect(urls[1]).toContain("id=lt.99001");
    expect(urls[2]).toContain("id=lt.98998");
  });

  it("3만 줄을 넘으면 멈추고 잘렸다고 알린다", async () => {
    const urls = stubDb([1000]);
    const { rows, truncated } = await loadRows("production", new Date("2026-11-01T15:00:00Z"));
    expect(rows).toHaveLength(30_000);
    expect(truncated).toBe(true);
    expect(urls).toHaveLength(30);
  });
});
