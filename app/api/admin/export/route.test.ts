// GET /api/admin/export 의 지금 응답을 고정한다 (S1). 성공하면 JSON 응답이 아니라 내려받는 파일이다.
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async (original) => ({ ...(await original<typeof import("@/lib/db")>()), db: vi.fn() }));
vi.mock("@/lib/session", async (original) => ({ ...(await original<typeof import("@/lib/session")>()), getSessionUser: vi.fn() }));

import { db, DbError } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { errorShape, NO_STORE, shape, USER } from "../../_test/helpers";
import { GET } from "./route";

const get = (query = "") => GET(new NextRequest(`https://paycheck.test/api/admin/export${query}`));

const EVENT = {
  id: 7,
  created_at: "2026-12-10T03:00:00Z",
  kind: "visit",
  source: "kakao",
  path: "/",
  sample: null,
  outcome: null,
  ms: null,
  model: null,
  input_tokens: null,
  output_tokens: null,
  statuses: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("ADMIN_USER_IDS", USER.id);
  vi.mocked(getSessionUser).mockResolvedValue(USER);
  vi.mocked(db).mockResolvedValue([]);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/admin/export", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await get())).toEqual(errorShape(401, NO_STORE, "LOGIN_REQUIRED", "운영자 계정으로 로그인해 주세요."));
  });

  it("운영자가 아니면 이런 주소가 없는 것처럼 404", async () => {
    vi.stubEnv("ADMIN_USER_IDS", "");
    expect(await shape(await get())).toEqual(errorShape(404, NO_STORE, "NOT_FOUND", "페이지를 찾을 수 없어요."));
    expect(db).not.toHaveBeenCalled();
  });

  it("기본은 날짜별 기록 CSV (최근 7일, 운영 환경)를 파일로 준다", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toMatch(
      /^attachment; filename="paycheck-daily-production-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    expect(res.headers.get("cache-control")).toBe(NO_STORE);
    expect(res.headers.get("x-truncated")).toBe("0");
    expect((await res.text()).split("\n").length).toBeGreaterThan(1);
  });

  it("원본 이용 기록을 JSON으로 고르면 오래된 것부터 담는다", async () => {
    vi.mocked(db).mockResolvedValueOnce([{ ...EVENT, id: 8 }, EVENT]).mockResolvedValueOnce([]);
    const res = await get("?kind=events&format=json&period=30d&env=preview");
    expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(res.headers.get("content-disposition")).toMatch(/filename="paycheck-events-preview-.*\.json"$/);
    expect(res.headers.get("cache-control")).toBe(NO_STORE);
    const body = await res.json();
    expect(body).toMatchObject({ kind: "events", period: "30d", env: "preview", truncated: false });
    expect(body.events.map((e: { id: number }) => e.id)).toEqual([7, 8]);
  });

  it("목록에 없는 값이면 기본값을 쓴다", async () => {
    const res = await get("?kind=all&format=xlsx&period=1y&env=staging");
    expect(res.headers.get("content-disposition")).toMatch(/filename="paycheck-daily-production-.*\.csv"$/);
  });

  it("DB 설정이 없으면 503, 그 밖의 DB 오류는 500", async () => {
    vi.mocked(db).mockRejectedValueOnce(new DbError("UNCONFIGURED", "없음"));
    expect(await shape(await get())).toEqual(
      errorShape(503, NO_STORE, "DB_UNAVAILABLE", "데이터베이스가 연결되지 않았어요. SUPABASE_URL과 비밀 키를 확인해 주세요."),
    );
    vi.mocked(db).mockRejectedValueOnce(new DbError("REQUEST_FAILED", "Supabase 500"));
    expect(await shape(await get())).toEqual(
      errorShape(500, NO_STORE, "DB_ERROR", "이용 기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요."),
    );
  });
});
