import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dbHeaders } from "./db";
import { MOCK_EXTRACTION } from "./mock-extraction";
import {
  buildRow,
  deleteAllResults,
  deleteResult,
  getResult,
  listResults,
  saveResult,
  setResolved,
  summarize,
  toSavedContract,
} from "./saved-results";

const USER = "kakao:12345";
type Call = { url: string; method: string; headers: Record<string, string>; body?: unknown };
let calls: Call[];
let reply: unknown;

beforeEach(() => {
  calls = [];
  reply = [];
  vi.stubEnv("SUPABASE_URL", "https://test.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_test");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: init.method ?? "GET",
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(init.body as string) : undefined,
    });
    return new Response(JSON.stringify(reply), { status: 200 });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const row = () => ({
  ...buildRow(USER, { contract: MOCK_EXTRACTION }),
  id: "5b1f6c1e-0000-4000-8000-000000000001",
  created_at: "2026-11-06T01:00:00Z",
});

describe("저장하는 계약 내용", () => {
  it("근거 문장과 흐릿한 항목 목록은 빼고 저장한다", () => {
    const saved = toSavedContract(MOCK_EXTRACTION);
    expect(saved).not.toHaveProperty("evidence");
    expect(saved).not.toHaveProperty("low_confidence_fields");
    expect(saved.wage).toEqual(MOCK_EXTRACTION.wage);
  });

  it("판정은 서버의 규칙 코드로 다시 한다", () => {
    const built = buildRow(USER, { contract: MOCK_EXTRACTION, minor: true });
    expect(built.result.ruleset.applied).toContain("R7");
    expect(built.rules_version).toBe(built.result.ruleset.version);
    expect(built.result.results.every((r) => r.explanation === undefined)).toBe(true);
  });
});

describe("Supabase 요청", () => {
  it("새 비밀 키는 apikey만, 예전 JWT 키는 Authorization도 보낸다", () => {
    expect(dbHeaders("sb_secret_x")).not.toHaveProperty("Authorization");
    expect(dbHeaders("eyJhbGciOi.x.y").Authorization).toBe("Bearer eyJhbGciOi.x.y");
  });

  it("저장하면 로그인한 사용자 id로 넣는다", async () => {
    reply = [row()];
    const item = await saveResult(USER, { contract: MOCK_EXTRACTION });
    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe("https://test.supabase.co/rest/v1/check_results");
    expect((calls[0].body as { user_id: string }).user_id).toBe(USER);
    expect(calls[0].headers.apikey).toBe("sb_secret_test");
    expect(item.counts.problem + item.counts.check + item.counts.ok).toBe(5);
  });

  it("목록, 조회, 삭제는 항상 내 user_id로 거른다 (남의 결과를 못 본다)", async () => {
    reply = [row()];
    await listResults(USER);
    await getResult(USER, "5b1f6c1e-0000-4000-8000-000000000001");
    await deleteResult(USER, "5b1f6c1e-0000-4000-8000-000000000001");
    for (const c of calls) expect(c.url).toContain("user_id=eq.kakao%3A12345");
    expect(calls[2].method).toBe("DELETE");
  });

  it("탈퇴하면 내 user_id의 결과만 모두 지운다", async () => {
    reply = [{ id: "a" }, { id: "b" }];
    expect(await deleteAllResults(USER)).toBe(2);
    expect(calls[0].method).toBe("DELETE");
    expect(calls[0].url).toContain("check_results?user_id=eq.kakao%3A12345");
  });

  it("user_id가 비었으면 표 전체를 지우지 않게 요청하지 않는다", async () => {
    await expect(deleteAllResults("")).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });

  it("없는 결과는 null, 지운 게 없으면 false", async () => {
    reply = [];
    expect(await getResult(USER, "5b1f6c1e-0000-4000-8000-000000000002")).toBeNull();
    expect(await deleteResult(USER, "5b1f6c1e-0000-4000-8000-000000000002")).toBe(false);
  });

  it("DB 설정이 없으면 UNCONFIGURED 오류", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    await expect(listResults(USER)).rejects.toMatchObject({ code: "UNCONFIGURED" });
  });
});

describe("목록 요약의 급여명세서 대조 기준", () => {
  it("요일·시간이 정해진 계약은 일정에서 주 근로시간을 구하고, 수습 조건을 같이 준다", () => {
    const summary = summarize(row());
    expect(summary.weeklyMinutes).toBe(15 * 60); // 월·수·금 10:00~15:00
    expect(summary.probation).toEqual(MOCK_EXTRACTION.probation);
    expect(summary.wage).toEqual(MOCK_EXTRACTION.wage);
  });

  it("스케줄 근무는 점검할 때 직접 입력한 주 근로시간을 쓴다", () => {
    const contract = { ...MOCK_EXTRACTION, schedule: [], schedule_fixed: false };
    const built = { ...row(), ...buildRow(USER, { contract, weeklyHours: 12.5 }) };
    expect(summarize(built).weeklyMinutes).toBe(750);
  });

  it("주 근로시간을 알 수 없으면 null", () => {
    const contract = { ...MOCK_EXTRACTION, schedule: [], schedule_fixed: false };
    const built = { ...row(), ...buildRow(USER, { contract }) };
    expect(summarize(built).weeklyMinutes).toBeNull();
  });

  it("목록을 읽을 때 직접 입력한 주 근로시간(weekly_hours)도 같이 읽는다", async () => {
    reply = [row()];
    const [item] = await listResults(USER);
    expect(calls[0].url).toContain("weekly_hours");
    expect(item.weeklyMinutes).toBe(15 * 60);
  });
});

describe("해결됐어요 (계약서 점검 항목)", () => {
  it("목록을 읽을 때 해결 표시(resolved_rules)도 같이 읽어 resolved로 준다", async () => {
    reply = [{ ...row(), resolved_rules: ["R2"] }];
    const [item] = await listResults(USER);
    expect(calls[0].url).toContain("resolved_rules");
    expect(item.resolved).toEqual(["R2"]);
  });

  it("해결 표시가 없는 줄은 빈 목록", () => {
    expect(summarize(row()).resolved).toEqual([]);
  });

  it("내 user_id와 계약서 id로 읽은 뒤, 그 규칙을 더해 PATCH한다", async () => {
    const built = row();
    const problem = built.result.results.find((r) => r.status !== "ok")!;
    reply = [{ result: built.result, resolved_rules: [] }];
    expect(await setResolved(USER, built.id, problem.id, true)).toEqual([problem.id]);
    expect(calls).toHaveLength(2);
    for (const c of calls) expect(c.url).toContain(`id=eq.${built.id}&user_id=eq.kakao%3A12345`);
    expect(calls[1].method).toBe("PATCH");
    expect(calls[1].body).toEqual({ resolved_rules: [problem.id] });
  });

  it("되돌리면 그 규칙이 빠진다", async () => {
    const built = row();
    const problem = built.result.results.find((r) => r.status !== "ok")!;
    reply = [{ result: built.result, resolved_rules: [problem.id] }];
    expect(await setResolved(USER, built.id, problem.id, false)).toEqual([]);
    expect(calls[1].body).toEqual({ resolved_rules: [] });
  });

  it("문제 없어요 항목이나 없는 계약서는 null이고 쓰지 않는다", async () => {
    const built = row();
    // 샘플 계약서에는 문제 없어요 항목이 없어서 첫 항목을 문제 없어요로 바꿔 둔다
    const results = built.result.results.map((r, i) => (i === 0 ? { ...r, status: "ok" as const } : r));
    reply = [{ result: { ...built.result, results }, resolved_rules: [] }];
    expect(await setResolved(USER, built.id, results[0].id, true)).toBeNull();
    reply = [];
    expect(await setResolved(USER, built.id, "R2", true)).toBeNull();
    expect(calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
  });
});

describe("목록 요약의 사장님께 말할 것", () => {
  it("기준과 달라요·확인이 필요해요 항목만, 판정 결과의 제목과 요약 그대로 준다", () => {
    const built = row();
    const summary = summarize(built);
    const expected = built.result.results
      .filter((r) => r.status !== "ok")
      .map((r) => ({
        ruleId: r.id,
        status: r.status,
        title: r.title,
        summary: r.summary,
        ...(r.request && { request: r.request }),
        ...(r.missing?.length ? { missing: r.missing } : {}),
      }));
    expect(expected.length).toBeGreaterThan(0); // 샘플 계약서에는 기준과 다른 조항이 있다
    expect(summary.issues).toEqual(expected);
    expect(summary.issues.length).toBe(summary.counts.problem + summary.counts.check);
  });

  it("문제 없어요 항목은 넣지 않는다", () => {
    const built = row();
    const allOk = { ...built, result: { ...built.result, results: built.result.results.map((r) => ({ ...r, status: "ok" as const })) } };
    expect(summarize(allOk).issues).toEqual([]);
  });
});

// F 묶음(전체 문장 복사, docs/plan-copy-all.md F-1): 목록이 문장을 모을 수 있게 요약 항목에 사장님께 보낼 문장을 싣는다
describe("목록 요약의 사장님께 보낼 문장", () => {
  // 문장이 생기기 전(D 묶음 전)에 저장한 계약서처럼 "확인이 필요해요"의 문장을 지운다. 휴게시간(R4)·필수 기재사항(R5)은 그전에도 있었다
  const beforeAsks = () => {
    const built = row();
    return {
      ...built,
      result: {
        ...built.result,
        results: built.result.results.map((r) => (r.status === "check" && r.id !== "R4" && r.id !== "R5" ? { ...r, request: undefined } : r)),
      },
    };
  };

  it("문장이 있는 항목은 판정 결과의 문장을 그대로 싣는다", () => {
    const built = row();
    const issues = summarize(built).issues;
    for (const issue of issues) {
      expect(issue.request).toBe(built.result.results.find((r) => r.id === issue.ruleId)!.request);
    }
    expect(issues.filter((i) => i.request).length).toBeGreaterThan(1);
  });

  it("문장이 없는 항목에는 request 칸이 없다", () => {
    const built = row();
    // 다시 판정해도 요약이 다르면 채우지 않으므로, 요약을 바꿔 문장이 없는 항목을 만든다
    const results = built.result.results.map((r) =>
      r.id === "R1" ? { ...r, summary: "예전 규칙의 요약", request: undefined } : r,
    );
    const issue = summarize({ ...built, result: { ...built.result, results } }).issues.find((i) => i.ruleId === "R1")!;
    expect(issue).toBeDefined();
    expect("request" in issue).toBe(false);
  });

  it("문장이 생기기 전에 저장한 계약서도 요약에는 문장이 있다 (상세와 같은 refreshRequests)", () => {
    const old = beforeAsks();
    expect(old.result.results.some((r) => r.status === "check" && !r.request)).toBe(true);
    expect(summarize(old).issues).toEqual(summarize(row()).issues);
  });

  it("문장을 채워도 판정(상태·제목·요약·개수)과 해결 표시는 저장한 그대로다", () => {
    const old = beforeAsks();
    const summary = summarize({ ...old, resolved_rules: ["R1"] });
    const withoutRequest = summary.issues.map(({ ruleId, status, title, summary }) => ({ ruleId, status, title, summary }));
    expect(withoutRequest).toEqual(
      old.result.results.filter((r) => r.status !== "ok").map((r) => ({ ruleId: r.id, status: r.status, title: r.title, summary: r.summary })),
    );
    expect(summary.counts).toEqual(summarize(old).counts);
    expect(summary.resolved).toEqual(["R1"]);
  });

  it("다시 판정하지 못하는 예전 모양의 계약 내용이어도 던지지 않고 저장한 그대로 요약한다", () => {
    const old = beforeAsks();
    // 임금 칸이 없는 예전 모양: 다시 판정(checkContract)하다가 던진다
    const broken = { ...old, contract: { ...old.contract, wage: undefined as unknown as typeof old.contract.wage } };
    const summary = summarize(broken);
    expect(summary.issues.length).toBe(old.result.results.filter((r) => r.status !== "ok").length);
    expect(summary.issues.find((i) => i.ruleId === "R1")!.request).toBeUndefined();
  });

  it("목록을 읽을 때 18세 미만 여부(minor)도 같이 읽는다 (다시 판정할 때 필요하다)", async () => {
    reply = [row()];
    await listResults(USER);
    expect(calls[0].url).toMatch(/select=[^&]*\bminor\b/);
  });

  it("계약서 50개를 요약해도 금방 끝난다 (계산만 하고 DB·AI는 부르지 않는다)", () => {
    const rows = Array.from({ length: 50 }, beforeAsks);
    const started = performance.now();
    rows.forEach(summarize);
    expect(performance.now() - started).toBeLessThan(500);
    expect(calls).toEqual([]);
  });
});
