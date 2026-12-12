// GET·POST /api/results 의 지금 응답을 고정한다 (S1).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async (original) => ({ ...(await original<typeof import("@/lib/db")>()), db: vi.fn() }));
vi.mock("@/lib/session", async (original) => ({ ...(await original<typeof import("@/lib/session")>()), getSessionUser: vi.fn() }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), isRateLimited: vi.fn() }));
vi.mock("@/lib/usage", async (original) => ({ ...(await original<typeof import("@/lib/usage")>()), logUsage: vi.fn() }));

import { db, DbError } from "@/lib/db";
import { MOCK_EXTRACTION } from "@/lib/mock-extraction";
import { isRateLimited } from "@/lib/rate-limit";
import { summarize } from "@/lib/saved-results";
import { getSessionUser } from "@/lib/session";
import { logUsage } from "@/lib/usage";
import {
  asJson,
  contractRow,
  DB_ERROR,
  DB_UNAVAILABLE,
  errorShape,
  IP,
  jsonRequest,
  NO_HEADER,
  NO_STORE,
  shape,
  USER,
} from "../_test/helpers";
import { GET, POST } from "./route";

const post = (body: unknown) => POST(jsonRequest("/api/results", "POST", body));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue(USER);
  vi.mocked(isRateLimited).mockReturnValue(false);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/results", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await GET())).toEqual(errorShape(401, NO_STORE, "LOGIN_REQUIRED", "로그인하면 저장한 결과를 볼 수 있어요."));
    expect(db).not.toHaveBeenCalled();
  });

  it("내 결과 목록을 준다", async () => {
    vi.mocked(db).mockResolvedValueOnce([contractRow()]);
    expect(await shape(await GET())).toEqual({
      status: 200,
      cache: NO_STORE,
      body: { data: { items: [asJson(summarize(contractRow()))] } },
    });
    expect(vi.mocked(db).mock.calls[0][0]).toContain(`user_id=eq.${encodeURIComponent(USER.id)}`);
  });

  it("DB 설정이 없으면 503, 그 밖의 DB 오류는 500", async () => {
    vi.mocked(db).mockRejectedValueOnce(new DbError("UNCONFIGURED", "없음"));
    expect(await shape(await GET())).toEqual(DB_UNAVAILABLE);
    vi.mocked(db).mockRejectedValueOnce(new DbError("REQUEST_FAILED", "Supabase 500"));
    expect(await shape(await GET())).toEqual(DB_ERROR);
  });
});

describe("POST /api/results", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await post({ contract: MOCK_EXTRACTION }))).toEqual(
      errorShape(401, NO_STORE, "LOGIN_REQUIRED", "로그인하면 결과를 저장할 수 있어요."),
    );
  });

  it("요청이 몰리면 429 (IP별로, 고치기와 같은 묶음으로 센다)", async () => {
    vi.mocked(isRateLimited).mockReturnValue(true);
    expect(await shape(await post({ contract: MOCK_EXTRACTION }))).toEqual(
      errorShape(429, NO_STORE, "RATE_LIMITED", "잠시 후 다시 시도해 주세요."),
    );
    expect(isRateLimited).toHaveBeenCalledWith(`save:${IP}`);
    expect(db).not.toHaveBeenCalled();
  });

  it("모양이 틀린 본문은 400", async () => {
    const expected = errorShape(400, NO_STORE, "BAD_REQUEST", "저장할 내용을 다시 확인해 주세요.");
    expect(await shape(await post("JSON이 아님"))).toEqual(expected);
    expect(await shape(await post({ contract: { ...MOCK_EXTRACTION, wage: null } }))).toEqual(expected);
    expect(await shape(await post({ contract: MOCK_EXTRACTION, weeklyHours: 500 }))).toEqual(expected);
    expect(db).not.toHaveBeenCalled();
  });

  it("있을 수 없는 값이면 400에 그 값의 안내 문구를 담는다", async () => {
    const contract = { ...MOCK_EXTRACTION, wage: { ...MOCK_EXTRACTION.wage, amount: -1 } };
    expect(await shape(await post({ contract }))).toEqual(errorShape(400, NO_STORE, "BAD_REQUEST", "급여 금액을 다시 확인해 주세요."));
  });

  it("저장하면 201 (이 응답에는 Cache-Control이 없다), 이용 기록을 남긴다", async () => {
    vi.mocked(db).mockResolvedValueOnce([contractRow()]);
    expect(await shape(await post({ contract: MOCK_EXTRACTION }))).toEqual({
      status: 201,
      cache: NO_HEADER,
      body: { data: { item: asJson(summarize(contractRow())) } },
    });
    const [path, init] = vi.mocked(db).mock.calls[0];
    expect(path).toBe("check_results");
    expect(init).toMatchObject({ method: "POST", body: { user_id: USER.id } });
    expect(logUsage).toHaveBeenCalledWith({ kind: "save", source: null, outcome: "ok" });
  });

  it("DB 설정이 없으면 503, 그 밖의 DB 오류는 500 (이용 기록은 남기지 않는다)", async () => {
    vi.mocked(db).mockRejectedValueOnce(new DbError("UNCONFIGURED", "없음"));
    expect(await shape(await post({ contract: MOCK_EXTRACTION }))).toEqual(DB_UNAVAILABLE);
    vi.mocked(db).mockRejectedValueOnce(new Error("연결 끊김"));
    expect(await shape(await post({ contract: MOCK_EXTRACTION }))).toEqual(DB_ERROR);
    expect(logUsage).not.toHaveBeenCalled();
  });
});
