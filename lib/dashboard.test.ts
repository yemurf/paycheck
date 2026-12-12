import { afterEach, describe, expect, it, vi } from "vitest";
import { kstDate, loadRows, periodRange, summarize, type Period, type UsageRow } from "./dashboard";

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

const sum = (rows: UsageRow[], period: Period = "7d", now = NOW) => summarize(rows, { period, now, limits: LIMITS });

describe("운영자 대시보드: 기간", () => {
  it("오늘을 포함해 한국 시간 자정부터 센다", () => {
    expect(periodRange("today", NOW).start.toISOString()).toBe("2026-11-30T15:00:00.000Z"); // 12/1 0시
    expect(periodRange("7d", NOW).start.toISOString()).toBe("2026-11-24T15:00:00.000Z"); // 11/25 0시
    expect(periodRange("30d", NOW).start.toISOString()).toBe("2026-11-01T15:00:00.000Z"); // 11/2 0시
  });

  it("기간 밖의 기록은 세지 않는다", () => {
    const rows = [row("visit", "2026-11-24T14:59:59Z"), row("visit", "2026-11-24T15:00:00Z"), row("visit", "이상한 날짜")];
    expect(sum(rows).counts.visits).toBe(1);
  });
});

describe("운영자 대시보드: 이번 달과 지난 달", () => {
  const iso = (period: Period, now: Date) => {
    const { start, end } = periodRange(period, now);
    return [start.toISOString(), end.toISOString()];
  };

  it("이번 달은 한국 시간 1일 0시부터 오늘 끝까지다", () => {
    // 한국 12/1 12:00 → 12/1 0시 ~ 12/2 0시
    expect(iso("this_month", NOW)).toEqual(["2026-11-30T15:00:00.000Z", "2026-12-01T15:00:00.000Z"]);
    // 한국 12/7 18:00 → 12/1 0시 ~ 12/8 0시
    expect(iso("this_month", new Date("2026-12-07T09:00:00Z"))).toEqual(["2026-11-30T15:00:00.000Z", "2026-12-07T15:00:00.000Z"]);
  });

  it("지난 달은 지난달 1일 0시부터 이번 달 1일 0시 전까지다", () => {
    expect(iso("last_month", NOW)).toEqual(["2026-10-31T15:00:00.000Z", "2026-11-30T15:00:00.000Z"]);
  });

  it("해가 바뀌어도 맞는다", () => {
    // 한국 2027-01-15 12:00
    const now = new Date("2027-01-15T03:00:00Z");
    expect(iso("last_month", now)).toEqual(["2026-11-30T15:00:00.000Z", "2026-12-31T15:00:00.000Z"]);
    expect(iso("this_month", now)).toEqual(["2026-12-31T15:00:00.000Z", "2027-01-15T15:00:00.000Z"]);
  });

  it("달은 UTC가 아니라 한국 시간으로 가른다", () => {
    // UTC로는 아직 12/31 16:00이지만 한국은 2027-01-01 01:00
    const now = new Date("2026-12-31T16:00:00Z");
    expect(iso("this_month", now)).toEqual(["2026-12-31T15:00:00.000Z", "2027-01-01T15:00:00.000Z"]);
    expect(iso("last_month", now)[0]).toBe("2026-11-30T15:00:00.000Z");
  });

  it("오늘·7일·30일의 끝은 오늘이 끝나는 자정이다", () => {
    expect(iso("today", NOW)).toEqual(["2026-11-30T15:00:00.000Z", "2026-12-01T15:00:00.000Z"]);
    expect(iso("7d", NOW)[1]).toBe("2026-12-01T15:00:00.000Z");
    expect(iso("30d", NOW)[1]).toBe("2026-12-01T15:00:00.000Z");
  });

  it("지난 달에는 이번 달 기록을 세지 않는다", () => {
    const s = sum(
      [
        row("visit", "2026-10-31T14:59:59Z"), // 한국 10/31 23:59 (지지난 달)
        row("visit", "2026-10-31T15:00:00Z"), // 한국 11/1 00:00
        row("visit", "2026-11-30T14:59:59Z"), // 한국 11/30 23:59
        row("visit", "2026-11-30T15:00:00Z"), // 한국 12/1 00:00 (이번 달)
      ],
      "last_month",
    );
    expect(s.counts.visits).toBe(2);
    expect(s.series).toHaveLength(30); // 11월은 30일
    expect(s.series[0]).toMatchObject({ label: "11/1", visits: 1 });
    expect(s.series[29]).toMatchObject({ label: "11/30", visits: 1 });
  });

  it("달의 날 수만큼 칸을 만든다", () => {
    // 한국 2027-03-10: 지난 달은 2월(28일), 이번 달은 10일까지
    const now = new Date("2027-03-10T03:00:00Z");
    expect(sum([], "last_month", now).series).toHaveLength(28);
    expect(sum([], "this_month", now).series.map((b) => b.label)).toEqual(
      ["3/1", "3/2", "3/3", "3/4", "3/5", "3/6", "3/7", "3/8", "3/9", "3/10"],
    );
    // 한국 2027-02-01: 지난 달은 1월(31일)
    expect(sum([], "last_month", new Date("2027-02-01T03:00:00Z")).series).toHaveLength(31);
  });
});

describe("운영자 대시보드: 날짜별 기록", () => {
  it("한국 날짜를 2026-12-01 모양으로 적는다", () => {
    expect(kstDate(new Date("2026-11-30T15:00:00Z"))).toBe("2026-12-01");
    expect(kstDate(new Date("2026-11-30T14:59:59Z"))).toBe("2026-11-30");
  });

  it("날짜마다 한 줄이고 오늘이 마지막 줄이다", () => {
    const s = sum([]);
    expect(s.daily.map((d) => d.date)).toEqual([
      "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01",
    ]);
    expect(s.daily[0]).toEqual({
      date: "2026-11-25",
      visits: 0,
      signups: 0,
      contractReads: 0,
      contractChecks: 0,
      saves: 0,
      payslipReads: 0,
      payslipChecks: 0,
      aiCalls: 0,
      costUsd: 0,
    });
  });

  it("오늘만 보면 한 줄이다", () => {
    const s = sum([row("visit", "2026-12-01T01:00:00Z")], "today");
    expect(s.daily).toEqual([expect.objectContaining({ date: "2026-12-01", visits: 1 })]);
  });

  it("그날 한 일을 종류별로 센다 (읽기는 성공한 것만)", () => {
    const d30 = "2026-11-30T03:00:00Z"; // 한국 11/30
    const d1 = "2026-12-01T01:00:00Z"; // 한국 12/1
    const s = sum([
      row("visit", d30),
      row("visit", d30),
      row("extract", d30),
      row("extract", d30, { outcome: "NOT_CONTRACT" }),
      row("check", d30),
      row("save", d30),
      row("visit", d1),
      row("payslip_extract", d1),
      row("payslip_extract", d1, { outcome: "NOT_PAYSLIP" }),
      row("payslip_check", d1),
      row("payslip_check", d1),
    ]);
    expect(s.daily[5]).toMatchObject({ date: "2026-11-30", visits: 2, contractReads: 1, contractChecks: 1, saves: 1, payslipReads: 0, payslipChecks: 0 });
    expect(s.daily[6]).toMatchObject({ date: "2026-12-01", visits: 1, contractReads: 0, contractChecks: 0, saves: 0, payslipReads: 1, payslipChecks: 2 });
  });

  it("처음 로그인(가입)을 날짜별로 센다. 유입 경로 줄은 만들지 않는다", () => {
    const s = sum([
      row("signup", "2026-11-30T03:00:00Z", { source: null, outcome: null }), // 한국 11/30
      row("signup", "2026-12-01T01:00:00Z", { source: null, outcome: null }), // 한국 12/1
      row("signup", "2026-12-01T02:00:00Z", { source: null, outcome: null }),
      row("signup", "2026-11-24T14:59:59Z", { source: null, outcome: null }), // 기간 밖
      row("visit", "2026-12-01T01:00:00Z"),
    ]);
    expect(s.counts.signups).toBe(3);
    expect(s.daily.map((d) => d.signups)).toEqual([0, 0, 0, 0, 0, 1, 2]);
    expect(s.counts.visits).toBe(1);
    expect(s.sources).toEqual([{ source: "direct", visits: 1, checks: 0 }]);
  });

  it("날짜별 합은 전체 횟수와 같다", () => {
    const kinds = ["visit", "signup", "extract", "check", "save", "payslip_extract", "payslip_check"];
    const rows = Array.from({ length: 60 }, (_, i) =>
      // 11/25 0시(한국)부터 3시간마다 하나씩
      row(kinds[i % kinds.length], new Date(Date.parse("2026-11-24T15:00:00Z") + i * 3 * 3600_000).toISOString(), {
        outcome: kinds[i % kinds.length] === "visit" ? null : i % 5 === 0 ? "TIMEOUT" : "ok",
      }),
    );
    const s = sum(rows);
    const total = (pick: (d: (typeof s.daily)[number]) => number) => s.daily.reduce((n, d) => n + pick(d), 0);
    expect(total((d) => d.visits)).toBe(s.counts.visits);
    expect(total((d) => d.signups)).toBe(s.counts.signups);
    expect(s.counts.signups).toBeGreaterThan(0);
    expect(total((d) => d.contractReads)).toBe(s.counts.contractReads);
    expect(total((d) => d.contractChecks)).toBe(s.counts.contractChecks);
    expect(total((d) => d.saves)).toBe(s.counts.saves);
    expect(total((d) => d.payslipReads)).toBe(s.counts.payslipReads);
    expect(total((d) => d.payslipChecks)).toBe(s.counts.payslipChecks);
    expect(s.counts.visits).toBeGreaterThan(0);
  });

  it("그날의 AI 호출 수와 예상 비용을 더한다 (단가를 모르는 모델은 호출 수만)", () => {
    const d1 = "2026-12-01T01:00:00Z";
    const s = sum([
      row("extract", d1, { model: "claude-haiku-5-5", input_tokens: 1_000_000, output_tokens: 0 }),
      row("check", d1, { model: "claude-haiku-5-5", input_tokens: 0, output_tokens: 1_000_000 }),
      row("extract", d1, { model: "처음 보는 모델", input_tokens: 1000, output_tokens: 1000 }),
      row("extract", d1, { outcome: "DAILY_LIMIT" }), // AI를 부르지 않은 기록
    ]);
    expect(s.daily[6].aiCalls).toBe(3);
    expect(s.daily[6].costUsd).toBeCloseTo(s.ai.costUsd, 10);
    expect(s.daily[6].costUsd).toBeGreaterThan(0);
    expect(s.daily[5]).toMatchObject({ aiCalls: 0, costUsd: 0 });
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

  it("끝을 주면 그 전까지만 받는다 (지난 달)", async () => {
    const urls = stubDb([2, 0]);
    await loadRows("production", new Date("2026-10-31T15:00:00Z"), new Date("2026-11-30T15:00:00Z"));
    expect(urls[0]).toContain("created_at=gte.2026-10-31T15:00:00.000Z");
    expect(urls[0]).toContain("created_at=lt.2026-11-30T15:00:00.000Z");
  });

  it("3만 줄을 넘으면 멈추고 잘렸다고 알린다", async () => {
    const urls = stubDb([1000]);
    const { rows, truncated } = await loadRows("production", new Date("2026-11-01T15:00:00Z"));
    expect(rows).toHaveLength(30_000);
    expect(truncated).toBe(true);
    expect(urls).toHaveLength(30);
  });
});
