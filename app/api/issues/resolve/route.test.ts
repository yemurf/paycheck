// POST /api/issues/resolve 의 지금 응답을 고정한다 (S1).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async (original) => ({ ...(await original<typeof import("@/lib/db")>()), db: vi.fn() }));
vi.mock("@/lib/session", async (original) => ({ ...(await original<typeof import("@/lib/session")>()), getSessionUser: vi.fn() }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), isRateLimited: vi.fn() }));

import { db, DbError } from "@/lib/db";
import { isRateLimited } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/session";
import {
  CONTRACT_ID,
  contractRow,
  DB_ERROR,
  DB_UNAVAILABLE,
  errorShape,
  IP,
  jsonRequest,
  NO_STORE,
  PAYSLIP_ID,
  payslipRow,
  shape,
  USER,
} from "../../_test/helpers";
import { POST } from "./route";

const BAD_REQUEST = errorShape(400, NO_STORE, "BAD_REQUEST", "어떤 항목인지 알 수 없어요.");
const NOT_FOUND = errorShape(404, NO_STORE, "NOT_FOUND", "이 항목을 찾지 못했어요.");

const post = (body: unknown, contentType?: string) => POST(jsonRequest("/api/issues/resolve", "POST", body, contentType));

// 사장님께 말할 것에 나오는 규칙("기준과 달라요"나 "확인이 필요해요")과 나오지 않는 규칙("문제 없어요")
const OPEN_RULE = contractRow().result.results.find((r) => r.status !== "ok")!.id;
const PAYSLIP_RULE = payslipRow().results.find((r) => r.status !== "ok")!.id;
const PAYSLIP_OK_RULE = payslipRow().results.find((r) => r.status === "ok")!.id;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue(USER);
  vi.mocked(isRateLimited).mockReturnValue(false);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/issues/resolve", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await post({ key: `${CONTRACT_ID}-${OPEN_RULE}`, resolved: true }))).toEqual(
      errorShape(401, NO_STORE, "LOGIN_REQUIRED", "로그인이 필요해요."),
    );
  });

  it("요청이 몰리면 429", async () => {
    vi.mocked(isRateLimited).mockReturnValue(true);
    expect(await shape(await post({ key: `${CONTRACT_ID}-${OPEN_RULE}`, resolved: true }))).toEqual(
      errorShape(429, NO_STORE, "RATE_LIMITED", "잠시 후 다시 시도해 주세요."),
    );
    expect(isRateLimited).toHaveBeenCalledWith(`resolve:${IP}`);
  });

  it("본문을 JSON으로만 받는다: Content-Type이 application/json이 아니면 400", async () => {
    const body = { key: `${CONTRACT_ID}-${OPEN_RULE}`, resolved: true };
    expect(await shape(await post(body, "text/plain"))).toEqual(BAD_REQUEST);
    expect(await shape(await post(body, "application/x-www-form-urlencoded"))).toEqual(BAD_REQUEST);
    expect(db).not.toHaveBeenCalled();
  });

  it("Content-Type은 대소문자와 charset을 가리지 않는다", async () => {
    vi.mocked(db).mockResolvedValueOnce([contractRow()]).mockResolvedValueOnce([{ id: CONTRACT_ID }]);
    const res = await post({ key: `${CONTRACT_ID}-${OPEN_RULE}`, resolved: true }, "Application/JSON; charset=utf-8");
    expect(res.status).toBe(200);
  });

  it("본문이나 key 모양이 틀리면 400", async () => {
    expect(await shape(await post("JSON이 아님"))).toEqual(BAD_REQUEST);
    expect(await shape(await post({ key: `${CONTRACT_ID}-${OPEN_RULE}` }))).toEqual(BAD_REQUEST);
    expect(await shape(await post({ key: `${CONTRACT_ID}-${OPEN_RULE}`, resolved: "true" }))).toEqual(BAD_REQUEST);
    expect(await shape(await post({ key: "R2", resolved: true }))).toEqual(BAD_REQUEST);
    expect(await shape(await post({ key: `${CONTRACT_ID}-X1`, resolved: true }))).toEqual(BAD_REQUEST);
    expect(db).not.toHaveBeenCalled();
  });

  it("계약서 항목을 해결로 바꾼다. key는 받은 그대로 돌려준다", async () => {
    vi.mocked(db).mockResolvedValueOnce([contractRow()]).mockResolvedValueOnce([{ id: CONTRACT_ID }]);
    const key = `${CONTRACT_ID.toUpperCase()}-${OPEN_RULE}`;
    expect(await shape(await post({ key, resolved: true }))).toEqual({
      status: 200,
      cache: NO_STORE,
      body: { data: { key, resolved: true } },
    });
    const [path, init] = vi.mocked(db).mock.calls[1];
    expect(path).toContain(`check_results?id=eq.${CONTRACT_ID}&user_id=eq.${encodeURIComponent(USER.id)}`);
    expect(init).toMatchObject({ method: "PATCH", body: { resolved_rules: [OPEN_RULE] } });
  });

  it("급여명세서 항목은 대조 결과 표에서 바꾼다 (해결 취소)", async () => {
    vi.mocked(db)
      .mockResolvedValueOnce([payslipRow({ resolved_rules: [PAYSLIP_RULE] })])
      .mockResolvedValueOnce([{ id: PAYSLIP_ID }]);
    const key = `${PAYSLIP_ID}-${PAYSLIP_RULE}`;
    expect(await shape(await post({ key, resolved: false }))).toEqual({
      status: 200,
      cache: NO_STORE,
      body: { data: { key, resolved: false } },
    });
    const [path, init] = vi.mocked(db).mock.calls[1];
    expect(path).toContain(`payslip_results?id=eq.${PAYSLIP_ID}`);
    expect(init).toMatchObject({ method: "PATCH", body: { resolved_rules: [] } });
  });

  it("서류가 없거나, 그 규칙이 '문제 없어요'이거나 결과에 없으면 404", async () => {
    vi.mocked(db).mockResolvedValueOnce([]);
    expect(await shape(await post({ key: `${CONTRACT_ID}-${OPEN_RULE}`, resolved: true }))).toEqual(NOT_FOUND);
    vi.mocked(db).mockResolvedValueOnce([payslipRow()]);
    expect(await shape(await post({ key: `${PAYSLIP_ID}-${PAYSLIP_OK_RULE}`, resolved: true }))).toEqual(NOT_FOUND);
    vi.mocked(db).mockResolvedValueOnce([contractRow()]);
    expect(await shape(await post({ key: `${CONTRACT_ID}-R99`, resolved: true }))).toEqual(NOT_FOUND);
  });

  it("DB 설정이 없으면 503, 그 밖의 DB 오류는 500", async () => {
    vi.mocked(db).mockRejectedValueOnce(new DbError("UNCONFIGURED", "없음"));
    expect(await shape(await post({ key: `${CONTRACT_ID}-${OPEN_RULE}`, resolved: true }))).toEqual(DB_UNAVAILABLE);
    vi.mocked(db).mockRejectedValueOnce(new DbError("REQUEST_FAILED", "Supabase 500"));
    expect(await shape(await post({ key: `${CONTRACT_ID}-${OPEN_RULE}`, resolved: true }))).toEqual(DB_ERROR);
  });
});
