// POST /api/payslip/extract 의 지금 응답을 고정한다 (S1). 이 라우트의 응답에는 Cache-Control이 없다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", async (original) => ({ ...(await original<typeof import("@/lib/session")>()), getSessionUser: vi.fn() }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), isRateLimited: vi.fn() }));
vi.mock("@/lib/usage", async (original) => ({ ...(await original<typeof import("@/lib/usage")>()), logUsage: vi.fn() }));
vi.mock("@/lib/daily-limit", async (original) => ({ ...(await original<typeof import("@/lib/daily-limit")>()), overDailyLimit: vi.fn() }));
vi.mock("@/lib/payslip-extract", async (original) => ({
  ...(await original<typeof import("@/lib/payslip-extract")>()),
  extractPayslip: vi.fn(),
}));

import { overDailyLimit } from "@/lib/daily-limit";
import { ExtractionError } from "@/lib/extract";
import { MOCK_PAYSLIP } from "@/lib/mock-payslip";
import { extractPayslip } from "@/lib/payslip-extract";
import { isRateLimited } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/session";
import { logUsage } from "@/lib/usage";
import { asJson, errorShape, imageFile, IP, NO_HEADER, shape, timerStarted, uploadRequest, USER } from "../../_test/helpers";
import { POST } from "./route";

const post = (files: File[] = [imageFile()]) => POST(uploadRequest("/api/payslip/extract", files));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue(USER);
  vi.mocked(isRateLimited).mockReturnValue(false);
  vi.mocked(overDailyLimit).mockResolvedValue(false);
  vi.mocked(extractPayslip).mockResolvedValue(MOCK_PAYSLIP);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("POST /api/payslip/extract", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await post())).toEqual(
      errorShape(401, NO_HEADER, "LOGIN_REQUIRED", "로그인하면 급여명세서를 확인할 수 있어요."),
    );
  });

  it("요청이 몰리면 429", async () => {
    vi.mocked(isRateLimited).mockReturnValue(true);
    expect(await shape(await post())).toEqual(errorShape(429, NO_HEADER, "RATE_LIMITED", "잠시 후 다시 시도해 주세요."));
    expect(isRateLimited).toHaveBeenCalledWith(`payslip-extract:${IP}`);
  });

  it("사진이 없거나 형식이 아니면 400", async () => {
    expect(await shape(await post([]))).toEqual(errorShape(400, NO_HEADER, "BAD_REQUEST", "급여명세서 사진을 1~30장 올려주세요."));
    expect(await shape(await post([imageFile("text/plain")]))).toEqual(
      errorShape(400, NO_HEADER, "INVALID_IMAGE", "사진을 열 수 없어요. 다른 사진으로 다시 올려주세요."),
    );
    expect(extractPayslip).not.toHaveBeenCalled();
  });

  it("읽은 명세서 내용을 주고 이용 기록을 남긴다", async () => {
    expect(await shape(await post())).toEqual({ status: 200, cache: NO_HEADER, body: { data: asJson(MOCK_PAYSLIP) } });
    expect(logUsage).toHaveBeenCalledWith(expect.objectContaining({ kind: "payslip_extract", outcome: "ok" }));
  });

  it("모의 AI(MOCK_AI=1)면 AI를 부르지 않고 1.5초 뒤 샘플 명세서를 준다", async () => {
    vi.stubEnv("MOCK_AI", "1");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const pending = post();
    await timerStarted();
    await vi.advanceTimersByTimeAsync(1500);
    expect(await shape(await pending)).toEqual({ status: 200, cache: NO_HEADER, body: { data: asJson(MOCK_PAYSLIP) } });
    expect(extractPayslip).not.toHaveBeenCalled();
  });

  it("하루 한도를 넘으면 429 DAILY_LIMIT (계약서 읽기와 합쳐서 센다)", async () => {
    vi.mocked(overDailyLimit).mockResolvedValueOnce(true);
    expect(await shape(await post())).toEqual(
      errorShape(429, NO_HEADER, "DAILY_LIMIT", "오늘 준비한 점검 횟수가 모두 찼어요. 내일 다시 시도해 주세요."),
    );
    expect(overDailyLimit).toHaveBeenCalledWith("read");
    expect(logUsage).toHaveBeenCalledWith(expect.objectContaining({ outcome: "DAILY_LIMIT" }));
  });

  it("급여명세서가 아니면 422", async () => {
    vi.mocked(extractPayslip).mockResolvedValueOnce({ ...MOCK_PAYSLIP, is_payslip: false });
    expect(await shape(await post())).toEqual(
      errorShape(422, NO_HEADER, "NOT_PAYSLIP", "급여명세서가 아닌 것 같아요. 명세서 전체가 나오게 다시 올려 주세요."),
    );
  });

  it("AI 호출이 실패하면 계약서 읽기와 같은 오류 응답을 준다", async () => {
    vi.mocked(extractPayslip).mockRejectedValueOnce(new ExtractionError("INCOMPLETE", "잘림"));
    expect(await shape(await post())).toEqual(
      errorShape(502, NO_HEADER, "INCOMPLETE", "분석이 늦어지고 있어요. 잠시 후 다시 눌러주세요."),
    );
    expect(logUsage).toHaveBeenCalledWith(expect.objectContaining({ outcome: "INCOMPLETE" }));
  });
});
