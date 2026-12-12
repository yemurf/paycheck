// POST /api/auth/withdraw 의 지금 응답을 고정한다 (S1).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async (original) => ({ ...(await original<typeof import("@/lib/db")>()), db: vi.fn(), dbConfigured: vi.fn() }));
vi.mock("@/lib/session", async (original) => ({ ...(await original<typeof import("@/lib/session")>()), getSessionUser: vi.fn() }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), isRateLimited: vi.fn() }));
vi.mock("@/lib/kakao", async (original) => ({ ...(await original<typeof import("@/lib/kakao")>()), unlinkKakaoUser: vi.fn() }));

import { db, dbConfigured, DbError } from "@/lib/db";
import { unlinkKakaoUser } from "@/lib/kakao";
import { isRateLimited } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/session";
import { DB_ERROR, DB_UNAVAILABLE, errorShape, IP, jsonRequest, NO_STORE, shape, USER } from "../../_test/helpers";
import { POST } from "./route";

const post = (body: unknown = { confirm: true }, contentType?: string) =>
  POST(jsonRequest("/api/auth/withdraw", "POST", body, contentType));

// 대조 결과 2개 → 점검 결과 1개 → 회원 줄 순서로 지워지는 DB
const stubDeletes = () =>
  vi.mocked(db).mockResolvedValueOnce([{ id: "p1" }, { id: "p2" }]).mockResolvedValueOnce([{ id: "c1" }]).mockResolvedValueOnce(null);

const clearsSession = (res: Response) => /pc_session=;.*Max-Age=0/i.test(res.headers.get("set-cookie") ?? "");

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue(USER);
  vi.mocked(isRateLimited).mockReturnValue(false);
  vi.mocked(dbConfigured).mockReturnValue(true);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/auth/withdraw", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await post())).toEqual(errorShape(401, NO_STORE, "LOGIN_REQUIRED", "로그인이 필요해요."));
  });

  it("요청이 몰리면 429", async () => {
    vi.mocked(isRateLimited).mockReturnValue(true);
    expect(await shape(await post())).toEqual(errorShape(429, NO_STORE, "RATE_LIMITED", "잠시 후 다시 시도해 주세요."));
    expect(isRateLimited).toHaveBeenCalledWith(`withdraw:${IP}`);
  });

  it("본문을 JSON으로만 받는다: Content-Type이 application/json이 아니거나 confirm이 true가 아니면 400", async () => {
    const expected = errorShape(400, NO_STORE, "BAD_REQUEST", "탈퇴 확인이 필요해요.");
    expect(await shape(await post({ confirm: true }, "text/plain"))).toEqual(expected);
    expect(await shape(await post({ confirm: "true" }))).toEqual(expected);
    expect(await shape(await post({}))).toEqual(expected);
    expect(await shape(await post("JSON이 아님"))).toEqual(expected);
    expect(db).not.toHaveBeenCalled();
    expect(unlinkKakaoUser).not.toHaveBeenCalled();
  });

  it("카카오 회원: 대조 결과 → 점검 결과 → 회원 줄 순서로 지우고, 연결을 끊고, 로그인 쿠키를 지운다", async () => {
    stubDeletes();
    const res = await post();
    expect(clearsSession(res)).toBe(true);
    expect(await shape(res)).toEqual({
      status: 200,
      cache: NO_STORE,
      body: { data: { withdrawn: true, deleted: 1, deletedPayslips: 2, provider: "kakao", unlinked: true } },
    });
    const user = `user_id=eq.${encodeURIComponent(USER.id)}`;
    expect(vi.mocked(db).mock.calls.map(([path, init]) => `${init?.method} ${path.split("&")[0]}`)).toEqual([
      `DELETE payslip_results?${user}`,
      `DELETE check_results?${user}`,
      `DELETE members?${user}`,
    ]);
    expect(unlinkKakaoUser).toHaveBeenCalledWith(USER.id);
  });

  it("카카오 연결을 끊지 못해도 탈퇴는 마친다 (unlinked: false)", async () => {
    stubDeletes();
    vi.mocked(unlinkKakaoUser).mockRejectedValueOnce(new Error("카카오 오류"));
    const res = await post();
    expect(clearsSession(res)).toBe(true);
    expect((await shape(res)).body.data).toMatchObject({ withdrawn: true, provider: "kakao", unlinked: false });
  });

  it("구글 회원은 연결을 끊지 않는다 (provider: google, unlinked: false)", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "google:900000000000000000001", name: null });
    stubDeletes();
    expect((await shape(await post())).body.data).toEqual({
      withdrawn: true,
      deleted: 1,
      deletedPayslips: 2,
      provider: "google",
      unlinked: false,
    });
    expect(unlinkKakaoUser).not.toHaveBeenCalled();
  });

  it("DB 설정이 없는 환경에서는 지울 것 없이 탈퇴를 마친다", async () => {
    vi.mocked(dbConfigured).mockReturnValue(false);
    const res = await post();
    expect(clearsSession(res)).toBe(true);
    expect((await shape(res)).body.data).toMatchObject({ withdrawn: true, deleted: 0, deletedPayslips: 0 });
    expect(db).not.toHaveBeenCalled();
  });

  it("지우다 실패하면 탈퇴를 멈춘다: 로그인은 그대로, 연결도 끊지 않는다", async () => {
    vi.mocked(db).mockResolvedValueOnce([]).mockRejectedValueOnce(new DbError("REQUEST_FAILED", "Supabase 500"));
    const failed = await post();
    expect(failed.headers.get("set-cookie")).toBeNull();
    expect(await shape(failed)).toEqual(DB_ERROR);

    vi.mocked(db).mockReset().mockRejectedValueOnce(new DbError("UNCONFIGURED", "없음"));
    expect(await shape(await post())).toEqual(DB_UNAVAILABLE);
    expect(unlinkKakaoUser).not.toHaveBeenCalled();
  });
});
