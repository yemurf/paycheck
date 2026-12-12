// POST /api/check 의 지금 응답을 고정한다 (S1). 이 라우트의 응답에는 Cache-Control이 없다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), isRateLimited: vi.fn() }));
vi.mock("@/lib/usage", async (original) => ({ ...(await original<typeof import("@/lib/usage")>()), logUsage: vi.fn() }));
vi.mock("@/lib/daily-limit", async (original) => ({ ...(await original<typeof import("@/lib/daily-limit")>()), overDailyLimit: vi.fn() }));
vi.mock("@/lib/explain", async (original) => ({ ...(await original<typeof import("@/lib/explain")>()), addExplanations: vi.fn() }));

import { overDailyLimit } from "@/lib/daily-limit";
import { addExplanations } from "@/lib/explain";
import { MOCK_EXTRACTION } from "@/lib/mock-extraction";
import { isRateLimited } from "@/lib/rate-limit";
import { logUsage } from "@/lib/usage";
import { checkContract } from "@/rules";
import { asJson, errorShape, IP, jsonRequest, NO_HEADER, shape } from "../_test/helpers";
import { POST } from "./route";

const post = (body: unknown) => POST(jsonRequest("/api/check", "POST", body));
const checked = () => asJson(checkContract({ contract: MOCK_EXTRACTION }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("MOCK_AI", "1");
  vi.mocked(isRateLimited).mockReturnValue(false);
  vi.mocked(overDailyLimit).mockResolvedValue(false);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/check", () => {
  it("요청이 몰리면 429", async () => {
    vi.mocked(isRateLimited).mockReturnValue(true);
    expect(await shape(await post({ contract: MOCK_EXTRACTION }))).toEqual(
      errorShape(429, NO_HEADER, "RATE_LIMITED", "잠시 후 다시 시도해 주세요."),
    );
    expect(isRateLimited).toHaveBeenCalledWith(`check:${IP}`);
  });

  it("모양이 틀린 본문은 400", async () => {
    const expected = errorShape(400, NO_HEADER, "BAD_REQUEST", "입력한 내용을 다시 확인해 주세요.");
    expect(await shape(await post("JSON이 아님"))).toEqual(expected);
    expect(await shape(await post({ contract: MOCK_EXTRACTION, weeklyHours: 169 }))).toEqual(expected);
    expect(logUsage).not.toHaveBeenCalled();
  });

  it("있을 수 없는 값이면 400에 그 값의 안내 문구를 담는다", async () => {
    const contract = { ...MOCK_EXTRACTION, contract_period: { start: "2026-02-30", end: null, indefinite: null } };
    expect(await shape(await post({ contract }))).toEqual(
      errorShape(400, NO_HEADER, "BAD_REQUEST", "계약 시작일이 달력에 없는 날짜예요. 다시 확인해 주세요."),
    );
  });

  it("규칙 코드의 판정을 주고 이용 기록을 남긴다 (모의 AI: 설명을 붙이지 않는다)", async () => {
    expect(await shape(await post({ contract: MOCK_EXTRACTION }))).toEqual({ status: 200, cache: NO_HEADER, body: { data: checked() } });
    expect(addExplanations).not.toHaveBeenCalled();
    expect(logUsage).toHaveBeenCalledWith(expect.objectContaining({ kind: "check", outcome: "ok", usage: null, sample: false }));
  });

  it("AI 설명이 붙으면 그 결과를 준다", async () => {
    vi.stubEnv("MOCK_AI", "");
    vi.mocked(addExplanations).mockImplementation(async (results) => results.map((r) => ({ ...r, explanation: "쉬운 설명" })));
    const res = await shape(await post({ contract: MOCK_EXTRACTION }));
    expect(res.status).toBe(200);
    expect(res.body.data.results.every((r: { explanation?: string }) => r.explanation === "쉬운 설명")).toBe(true);
    expect(logUsage).toHaveBeenCalledWith(expect.objectContaining({ outcome: "ok" }));
  });

  it("하루 한도를 넘거나 AI 설명이 실패해도 판정은 그대로 200으로 준다", async () => {
    vi.stubEnv("MOCK_AI", "");
    vi.mocked(overDailyLimit).mockResolvedValueOnce(true);
    expect(await shape(await post({ contract: MOCK_EXTRACTION }))).toEqual({ status: 200, cache: NO_HEADER, body: { data: checked() } });
    expect(addExplanations).not.toHaveBeenCalled();
    expect(logUsage).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: "EXPLAIN_SKIPPED" }));

    vi.mocked(addExplanations).mockRejectedValueOnce(new Error("AI 오류"));
    expect(await shape(await post({ contract: MOCK_EXTRACTION }))).toEqual({ status: 200, cache: NO_HEADER, body: { data: checked() } });
    expect(logUsage).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: "EXPLAIN_FAILED" }));
  });
});
