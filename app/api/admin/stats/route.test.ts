// GET /api/admin/stats 의 지금 응답을 고정한다 (S1).
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async (original) => ({ ...(await original<typeof import("@/lib/db")>()), db: vi.fn() }));
vi.mock("@/lib/session", async (original) => ({ ...(await original<typeof import("@/lib/session")>()), getSessionUser: vi.fn() }));

import { db, DbError } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { errorShape, NO_STORE, shape, USER } from "../../_test/helpers";
import { GET } from "./route";

const get = (query = "") => GET(new NextRequest(`https://paycheck.test/api/admin/stats${query}`));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("ADMIN_USER_IDS", USER.id);
  vi.mocked(getSessionUser).mockResolvedValue(USER);
  vi.mocked(db).mockResolvedValue([]);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/admin/stats", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await get())).toEqual(errorShape(401, NO_STORE, "LOGIN_REQUIRED", "운영자 계정으로 로그인해 주세요."));
  });

  it("운영자가 아니면 이런 주소가 없는 것처럼 404", async () => {
    vi.stubEnv("ADMIN_USER_IDS", "kakao:999");
    expect(await shape(await get())).toEqual(errorShape(404, NO_STORE, "NOT_FOUND", "페이지를 찾을 수 없어요."));
    expect(db).not.toHaveBeenCalled();
  });

  it("기본은 최근 7일, 운영 환경", async () => {
    const res = await shape(await get());
    expect(res).toMatchObject({ status: 200, cache: NO_STORE, body: { data: { period: "7d", env: "production", truncated: false } } });
    expect(Object.keys(res.body.data)).toEqual(expect.arrayContaining(["since", "until", "generatedAt", "daily"]));
    expect(vi.mocked(db).mock.calls[0][0]).toContain("env=eq.production");
  });

  it("기간과 환경을 고를 수 있고, 목록에 없는 값이면 기본값을 쓴다", async () => {
    expect((await shape(await get("?period=last_month&env=preview"))).body.data).toMatchObject({ period: "last_month", env: "preview" });
    expect((await shape(await get("?period=1y&env=staging"))).body.data).toMatchObject({ period: "7d", env: "production" });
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
