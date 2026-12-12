// POST /api/extract 의 지금 응답을 고정한다 (S1). 이 라우트의 응답에는 Cache-Control이 없다.
import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), isRateLimited: vi.fn() }));
vi.mock("@/lib/usage", async (original) => ({ ...(await original<typeof import("@/lib/usage")>()), logUsage: vi.fn() }));
vi.mock("@/lib/daily-limit", async (original) => ({ ...(await original<typeof import("@/lib/daily-limit")>()), overDailyLimit: vi.fn() }));
vi.mock("@/lib/extract", async (original) => ({ ...(await original<typeof import("@/lib/extract")>()), extractContract: vi.fn() }));

import { overDailyLimit } from "@/lib/daily-limit";
import { extractContract, ExtractionError } from "@/lib/extract";
import { MOCK_EXTRACTION } from "@/lib/mock-extraction";
import { isRateLimited } from "@/lib/rate-limit";
import { logUsage } from "@/lib/usage";
import { asJson, errorShape, imageFile, IP, NO_HEADER, shape, timerStarted, uploadRequest } from "../_test/helpers";
import { POST } from "./route";

const SLOW = "분석이 늦어지고 있어요. 잠시 후 다시 눌러주세요.";
const UNREADABLE = "사진을 열 수 없어요. 다른 사진으로 다시 올려주세요.";

const post = (files: File[] = [imageFile()]) => POST(uploadRequest("/api/extract", files));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(isRateLimited).mockReturnValue(false);
  vi.mocked(overDailyLimit).mockResolvedValue(false);
  vi.mocked(extractContract).mockResolvedValue(MOCK_EXTRACTION);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("POST /api/extract", () => {
  it("요청이 몰리면 429", async () => {
    vi.mocked(isRateLimited).mockReturnValue(true);
    expect(await shape(await post())).toEqual(errorShape(429, NO_HEADER, "RATE_LIMITED", "잠시 후 다시 시도해 주세요."));
    expect(isRateLimited).toHaveBeenCalledWith(`extract:${IP}`);
    expect(logUsage).not.toHaveBeenCalled();
  });

  it("사진 묶음이 아니거나 장수가 맞지 않으면 400 BAD_REQUEST", async () => {
    const notForm = new Request("https://paycheck.test/api/extract", { method: "POST", body: "사진 아님" });
    expect(await shape(await POST(notForm))).toEqual(errorShape(400, NO_HEADER, "BAD_REQUEST", UNREADABLE));
    const count = errorShape(400, NO_HEADER, "BAD_REQUEST", "계약서 사진을 1~30장 올려주세요.");
    expect(await shape(await post([]))).toEqual(count);
    expect(await shape(await post(Array.from({ length: 31 }, () => imageFile())))).toEqual(count);
    expect(extractContract).not.toHaveBeenCalled();
  });

  it("사진 형식이 아니면 400 INVALID_IMAGE", async () => {
    expect(await shape(await post([imageFile("application/pdf")]))).toEqual(errorShape(400, NO_HEADER, "INVALID_IMAGE", UNREADABLE));
  });

  it("읽은 계약 내용을 주고 이용 기록을 남긴다", async () => {
    expect(await shape(await post())).toEqual({ status: 200, cache: NO_HEADER, body: { data: asJson(MOCK_EXTRACTION) } });
    expect(vi.mocked(extractContract).mock.calls[0][0]).toEqual([{ mediaType: "image/jpeg", data: "AQID" }]);
    expect(logUsage).toHaveBeenCalledWith(expect.objectContaining({ kind: "extract", outcome: "ok" }));
  });

  it("모의 AI(MOCK_AI=1)면 AI를 부르지 않고 1.5초 뒤 샘플 계약서를 준다", async () => {
    vi.stubEnv("MOCK_AI", "1");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let settled = false;
    const pending = post().finally(() => (settled = true));
    await timerStarted();
    await vi.advanceTimersByTimeAsync(1499);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await shape(await pending)).toEqual({ status: 200, cache: NO_HEADER, body: { data: asJson(MOCK_EXTRACTION) } });
    expect(extractContract).not.toHaveBeenCalled();
  });

  it("하루 한도를 넘으면 429 DAILY_LIMIT", async () => {
    vi.mocked(overDailyLimit).mockResolvedValueOnce(true);
    expect(await shape(await post())).toEqual(
      errorShape(429, NO_HEADER, "DAILY_LIMIT", "오늘 준비한 점검 횟수가 모두 찼어요. 내일 다시 시도해 주세요."),
    );
    expect(overDailyLimit).toHaveBeenCalledWith("read");
    expect(extractContract).not.toHaveBeenCalled();
    expect(logUsage).toHaveBeenCalledWith(expect.objectContaining({ outcome: "DAILY_LIMIT" }));
  });

  it("근로계약서가 아니면 422", async () => {
    vi.mocked(extractContract).mockResolvedValueOnce({ ...MOCK_EXTRACTION, is_contract: false });
    expect(await shape(await post())).toEqual(
      errorShape(422, NO_HEADER, "NOT_CONTRACT", "근로계약서가 아닌 것 같아요. 계약서 전체가 나오게 다시 찍어주세요."),
    );
    expect(logUsage).toHaveBeenCalledWith(expect.objectContaining({ outcome: "NOT_CONTRACT" }));
  });

  it("AI 호출이 실패하면 원인에 따라 502·503·504·500", async () => {
    const cases: [unknown, ReturnType<typeof errorShape>][] = [
      [new ExtractionError("REFUSED", "거절"), errorShape(502, NO_HEADER, "REFUSED", SLOW)],
      [new Anthropic.RateLimitError(429, undefined, "busy", new Headers()), errorShape(503, NO_HEADER, "UPSTREAM_BUSY", "잠시 후 다시 시도해 주세요.")],
      [new Anthropic.APIConnectionTimeoutError(), errorShape(504, NO_HEADER, "TIMEOUT", SLOW)],
      [new Anthropic.InternalServerError(500, undefined, "down", new Headers()), errorShape(502, NO_HEADER, "UPSTREAM_ERROR", SLOW)],
      [new Error("API 키 없음"), errorShape(500, NO_HEADER, "SERVER_ERROR", SLOW)],
    ];
    for (const [error, expected] of cases) {
      vi.mocked(extractContract).mockRejectedValueOnce(error);
      expect(await shape(await post())).toEqual(expected);
      expect(logUsage).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: expected.body.error.code }));
    }
  });
});
