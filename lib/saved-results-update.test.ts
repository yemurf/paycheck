// 저장한 계약 내용 고치기 (updateResult). 저장·조회·삭제 테스트는 saved-results.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckRequestSchema } from "./contract-schema";
import { MOCK_EXTRACTION } from "./mock-extraction";
import { buildRow, updateResult } from "./saved-results";

const USER = "kakao:12345";
const ID = "5b1f6c1e-0000-4000-8000-000000000001";
type Call = { url: string; method: string; headers: Record<string, string>; body: Record<string, unknown> };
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

// 최저임금보다 낮은 시급으로 고친 계약
const lowWage = { ...MOCK_EXTRACTION, wage: { ...MOCK_EXTRACTION.wage, type: "hourly" as const, amount: 5000 } };
const row = (contract = MOCK_EXTRACTION) => ({
  ...buildRow(USER, { contract }),
  id: ID,
  created_at: "2026-11-06T01:00:00Z",
});

describe("저장한 계약 내용 고치기", () => {
  it("내 user_id와 결과 id로 거른 한 건만 고친다 (남의 결과는 못 고친다)", async () => {
    reply = [row()];
    await updateResult(USER, ID, { contract: MOCK_EXTRACTION });
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("PATCH");
    expect(calls[0].url).toBe(`https://test.supabase.co/rest/v1/check_results?id=eq.${ID}&user_id=eq.kakao%3A12345`);
    expect(calls[0].headers.Prefer).toBe("return=representation");
  });

  it("주인과 저장한 날짜는 바꾸지 않는다", async () => {
    reply = [row()];
    await updateResult(USER, ID, { contract: MOCK_EXTRACTION });
    expect(calls[0].body).not.toHaveProperty("user_id");
    expect(calls[0].body).not.toHaveProperty("created_at");
    expect(calls[0].body).not.toHaveProperty("id");
  });

  it("판정 결과는 받지 않고, 고친 내용으로 서버가 다시 판정해서 함께 바꾼다", async () => {
    reply = [row(lowWage)];
    const item = await updateResult(USER, ID, { contract: lowWage, weeklyHours: null, minor: true });
    const expected = buildRow(USER, { contract: lowWage, weeklyHours: null, minor: true });
    expect(calls[0].body.result).toEqual(JSON.parse(JSON.stringify(expected.result)));
    expect(calls[0].body.rules_version).toBe(expected.rules_version);
    expect(calls[0].body.minor).toBe(true);
    expect((calls[0].body.contract as { wage: { amount: number } }).wage.amount).toBe(5000);
    // 근거 문장은 고칠 때도 저장하지 않는다
    expect(calls[0].body.contract).not.toHaveProperty("evidence");
    expect(item?.wage.amount).toBe(5000);
  });

  it("다시 판정했으니 해결됐어요 표시를 비운다", async () => {
    reply = [row()];
    await updateResult(USER, ID, { contract: MOCK_EXTRACTION });
    expect(calls[0].body.resolved_rules).toEqual([]);
  });

  it("시급을 최저임금 아래로 고치면 판정이 달라진다", () => {
    const problems = (contract: typeof MOCK_EXTRACTION) =>
      buildRow(USER, { contract }).result.results.filter((r) => r.status === "problem").length;
    expect(problems(lowWage)).toBeGreaterThan(problems(MOCK_EXTRACTION));
  });

  it("내 결과가 아니거나 없으면 null", async () => {
    reply = [];
    expect(await updateResult(USER, ID, { contract: MOCK_EXTRACTION })).toBeNull();
  });
});

describe("점검·저장·고치기 요청 검사", () => {
  it("점검할 수 있는 계약 내용만 받는다", () => {
    expect(CheckRequestSchema.safeParse({ contract: MOCK_EXTRACTION, weeklyHours: null, minor: false }).success).toBe(true);
    expect(CheckRequestSchema.safeParse({ contract: { ...MOCK_EXTRACTION, wage: null } }).success).toBe(false);
    expect(CheckRequestSchema.safeParse({ contract: MOCK_EXTRACTION, weeklyHours: 500 }).success).toBe(false);
  });

  it("브라우저가 보낸 판정 결과는 버린다", () => {
    const parsed = CheckRequestSchema.parse({ contract: MOCK_EXTRACTION, result: { results: [] } });
    expect(parsed).not.toHaveProperty("result");
  });
});
