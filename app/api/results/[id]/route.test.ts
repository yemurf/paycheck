// GET·PUT·DELETE /api/results/:id 의 지금 응답을 고정한다 (S1).
// 이 라우트는 다른 라우트와 달리 오류 응답과 PUT·DELETE 성공 응답에 Cache-Control: no-store가 없다.
// 의도인지는 아직 정하지 않았고(docs/plan-refactor-perf.md 질문 9), 정할 때까지 그대로 둔다. DB 오류 응답에만 붙는다.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async (original) => ({ ...(await original<typeof import("@/lib/db")>()), db: vi.fn() }));
vi.mock("@/lib/session", async (original) => ({ ...(await original<typeof import("@/lib/session")>()), getSessionUser: vi.fn() }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), isRateLimited: vi.fn() }));

import { db, DbError } from "@/lib/db";
import { MOCK_EXTRACTION } from "@/lib/mock-extraction";
import { isRateLimited } from "@/lib/rate-limit";
import { summarize } from "@/lib/saved-results";
import { getSessionUser } from "@/lib/session";
import {
  asJson,
  CONTRACT_ID,
  contractRow,
  DB_ERROR,
  DB_UNAVAILABLE,
  errorShape,
  getRequest,
  IP,
  jsonRequest,
  NO_HEADER,
  NO_STORE,
  paramsOf,
  shape,
  USER,
} from "../../_test/helpers";
import { DELETE, GET, PUT } from "./route";

const PATH = `/api/results/${CONTRACT_ID}`;
const LOGIN_REQUIRED = errorShape(401, NO_HEADER, "LOGIN_REQUIRED", "로그인이 필요해요.");
const NOT_FOUND = errorShape(404, NO_HEADER, "NOT_FOUND", "저장한 결과를 찾지 못했어요.");

const get = (id = CONTRACT_ID) => GET(getRequest(PATH), paramsOf(id));
const put = (body: unknown, id = CONTRACT_ID) => PUT(jsonRequest(PATH, "PUT", body), paramsOf(id));
const del = (id = CONTRACT_ID) => DELETE(getRequest(PATH), paramsOf(id));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue(USER);
  vi.mocked(isRateLimited).mockReturnValue(false);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/results/:id", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await get())).toEqual(LOGIN_REQUIRED);
  });

  it("id가 uuid 모양이 아니면 DB를 부르지 않고 404", async () => {
    expect(await shape(await get("1 or 1=1"))).toEqual(NOT_FOUND);
    expect(await shape(await get(`${CONTRACT_ID}x`))).toEqual(NOT_FOUND);
    expect(db).not.toHaveBeenCalled();
  });

  it("없거나 내 것이 아니면 404", async () => {
    vi.mocked(db).mockResolvedValueOnce([]);
    expect(await shape(await get())).toEqual(NOT_FOUND);
    expect(vi.mocked(db).mock.calls[0][0]).toContain(`user_id=eq.${encodeURIComponent(USER.id)}`);
  });

  it("계약 내용과 판정 결과를 준다 (no-store)", async () => {
    const row = contractRow();
    vi.mocked(db).mockResolvedValueOnce([row]);
    expect(await shape(await get())).toEqual({
      status: 200,
      cache: NO_STORE,
      body: {
        data: {
          item: asJson({ ...summarize(row), contract: row.contract, weeklyHours: null, minor: false, result: row.result }),
        },
      },
    });
  });

  it("대문자로 적은 id도 받는다", async () => {
    vi.mocked(db).mockResolvedValueOnce([contractRow()]);
    expect((await get(CONTRACT_ID.toUpperCase())).status).toBe(200);
  });

  it("DB 설정이 없으면 503, 그 밖의 DB 오류는 500", async () => {
    vi.mocked(db).mockRejectedValueOnce(new DbError("UNCONFIGURED", "없음"));
    expect(await shape(await get())).toEqual(DB_UNAVAILABLE);
    vi.mocked(db).mockRejectedValueOnce(new DbError("REQUEST_FAILED", "Supabase 500"));
    expect(await shape(await get())).toEqual(DB_ERROR);
  });
});

describe("PUT /api/results/:id", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await put({ contract: MOCK_EXTRACTION }))).toEqual(LOGIN_REQUIRED);
  });

  it("요청이 몰리면 429 (저장과 같은 묶음으로 세고, id 모양보다 먼저 본다)", async () => {
    vi.mocked(isRateLimited).mockReturnValue(true);
    expect(await shape(await put({ contract: MOCK_EXTRACTION }, "uuid-아님"))).toEqual(
      errorShape(429, NO_HEADER, "RATE_LIMITED", "잠시 후 다시 시도해 주세요."),
    );
    expect(isRateLimited).toHaveBeenCalledWith(`save:${IP}`);
  });

  it("id가 uuid 모양이 아니면 404", async () => {
    expect(await shape(await put({ contract: MOCK_EXTRACTION }, "uuid-아님"))).toEqual(NOT_FOUND);
    expect(db).not.toHaveBeenCalled();
  });

  it("모양이 틀린 본문은 400", async () => {
    const expected = errorShape(400, NO_HEADER, "BAD_REQUEST", "고친 내용을 다시 확인해 주세요.");
    expect(await shape(await put("JSON이 아님"))).toEqual(expected);
    expect(await shape(await put({ contract: MOCK_EXTRACTION, minor: "yes" }))).toEqual(expected);
    expect(db).not.toHaveBeenCalled();
  });

  it("있을 수 없는 값이면 400에 그 값의 안내 문구를 담는다", async () => {
    const contract = { ...MOCK_EXTRACTION, probation: { exists: true, months: 3, wage_rate: 90 } };
    expect(await shape(await put({ contract }))).toEqual(
      errorShape(400, NO_HEADER, "BAD_REQUEST", "수습 중 급여 비율은 0~100% 사이로 입력해 주세요."),
    );
  });

  it("고치면 200 (이 응답에는 Cache-Control이 없다). 주인은 바꾸지 않고 해결 표시를 비운다", async () => {
    vi.mocked(db).mockResolvedValueOnce([contractRow()]);
    expect(await shape(await put({ contract: MOCK_EXTRACTION, weeklyHours: 15 }))).toEqual({
      status: 200,
      cache: NO_HEADER,
      body: { data: { item: asJson(summarize(contractRow())) } },
    });
    const [path, init] = vi.mocked(db).mock.calls[0];
    expect(path).toBe(`check_results?id=eq.${CONTRACT_ID}&user_id=eq.${encodeURIComponent(USER.id)}`);
    expect(init).toMatchObject({ method: "PATCH", body: { weekly_hours: 15, resolved_rules: [] } });
    expect(init?.body).not.toHaveProperty("user_id");
  });

  it("없거나 내 것이 아니면 404", async () => {
    vi.mocked(db).mockResolvedValueOnce([]);
    expect(await shape(await put({ contract: MOCK_EXTRACTION }))).toEqual(NOT_FOUND);
  });

  it("DB 설정이 없으면 503, 그 밖의 DB 오류는 500", async () => {
    vi.mocked(db).mockRejectedValueOnce(new DbError("UNCONFIGURED", "없음"));
    expect(await shape(await put({ contract: MOCK_EXTRACTION }))).toEqual(DB_UNAVAILABLE);
    vi.mocked(db).mockRejectedValueOnce(new DbError("REQUEST_FAILED", "Supabase 500"));
    expect(await shape(await put({ contract: MOCK_EXTRACTION }))).toEqual(DB_ERROR);
  });
});

describe("DELETE /api/results/:id", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await del())).toEqual(LOGIN_REQUIRED);
  });

  it("id가 uuid 모양이 아니면 DB를 부르지 않고 404", async () => {
    expect(await shape(await del("uuid-아님"))).toEqual(NOT_FOUND);
    expect(db).not.toHaveBeenCalled();
  });

  it("지우면 200 (이 응답에는 Cache-Control이 없다)", async () => {
    vi.mocked(db).mockResolvedValueOnce([contractRow()]);
    expect(await shape(await del())).toEqual({ status: 200, cache: NO_HEADER, body: { data: { deleted: true } } });
    const [path, init] = vi.mocked(db).mock.calls[0];
    expect(path).toBe(`check_results?id=eq.${CONTRACT_ID}&user_id=eq.${encodeURIComponent(USER.id)}`);
    expect(init).toMatchObject({ method: "DELETE" });
  });

  it("지운 줄이 없으면(없거나 내 것이 아니면) 404", async () => {
    vi.mocked(db).mockResolvedValueOnce([]);
    expect(await shape(await del())).toEqual(NOT_FOUND);
  });

  it("DB 설정이 없으면 503, 그 밖의 DB 오류는 500", async () => {
    vi.mocked(db).mockRejectedValueOnce(new DbError("UNCONFIGURED", "없음"));
    expect(await shape(await del())).toEqual(DB_UNAVAILABLE);
    vi.mocked(db).mockRejectedValueOnce(new DbError("REQUEST_FAILED", "Supabase 500"));
    expect(await shape(await del())).toEqual(DB_ERROR);
  });
});
