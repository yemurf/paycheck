// GET·DELETE /api/payslips/:id 의 지금 응답을 고정한다 (S1). /api/results/:id와 달리 모든 응답에 no-store가 붙는다.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async (original) => ({ ...(await original<typeof import("@/lib/db")>()), db: vi.fn() }));
vi.mock("@/lib/session", async (original) => ({ ...(await original<typeof import("@/lib/session")>()), getSessionUser: vi.fn() }));

import { db, DbError } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import {
  CONTRACT_ID,
  contractRow,
  DB_ERROR,
  DB_UNAVAILABLE,
  errorShape,
  getRequest,
  NO_STORE,
  paramsOf,
  PAYSLIP_ID,
  payslipRow,
  shape,
  USER,
} from "../../_test/helpers";
import { DELETE, GET } from "./route";

const PATH = `/api/payslips/${PAYSLIP_ID}`;
const LOGIN_REQUIRED = errorShape(401, NO_STORE, "LOGIN_REQUIRED", "로그인이 필요해요.");
const NOT_FOUND = errorShape(404, NO_STORE, "NOT_FOUND", "저장한 계산 결과를 찾지 못했어요.");

const get = (id = PAYSLIP_ID) => GET(getRequest(PATH), paramsOf(id));
const del = (id = PAYSLIP_ID) => DELETE(getRequest(PATH), paramsOf(id));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue(USER);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/payslips/:id", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await get())).toEqual(LOGIN_REQUIRED);
  });

  it("id가 uuid 모양이 아니면 DB를 부르지 않고 404", async () => {
    expect(await shape(await get("uuid-아님"))).toEqual(NOT_FOUND);
    expect(db).not.toHaveBeenCalled();
  });

  it("없거나 내 것이 아니면 404", async () => {
    vi.mocked(db).mockResolvedValueOnce([]);
    expect(await shape(await get())).toEqual(NOT_FOUND);
  });

  it("짝인 계약서가 없으면 404", async () => {
    vi.mocked(db).mockResolvedValueOnce([payslipRow()]).mockResolvedValueOnce([]);
    expect(await shape(await get())).toEqual(NOT_FOUND);
  });

  it("대조 결과와 어느 가게의 것인지를 준다", async () => {
    const contract = contractRow();
    vi.mocked(db)
      .mockResolvedValueOnce([payslipRow()])
      .mockResolvedValueOnce([{ created_at: contract.created_at, contract: contract.contract }]);
    const res = await shape(await get());
    expect(res).toMatchObject({
      status: 200,
      cache: NO_STORE,
      body: {
        data: {
          item: {
            id: PAYSLIP_ID,
            contractId: CONTRACT_ID,
            payMonth: "2023-08",
            contract: { workplace: "하루커피 성수점", createdAt: contract.created_at },
          },
        },
      },
    });
    expect(res.body.data.item.result.results.length).toBeGreaterThan(0);
  });

  it("DB 설정이 없으면 503, 그 밖의 DB 오류는 500", async () => {
    vi.mocked(db).mockRejectedValueOnce(new DbError("UNCONFIGURED", "없음"));
    expect(await shape(await get())).toEqual(DB_UNAVAILABLE);
    vi.mocked(db).mockRejectedValueOnce(new DbError("REQUEST_FAILED", "Supabase 500"));
    expect(await shape(await get())).toEqual(DB_ERROR);
  });
});

describe("DELETE /api/payslips/:id", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await del())).toEqual(LOGIN_REQUIRED);
  });

  it("id가 uuid 모양이 아니면 DB를 부르지 않고 404", async () => {
    expect(await shape(await del("uuid-아님"))).toEqual(NOT_FOUND);
    expect(db).not.toHaveBeenCalled();
  });

  it("지우면 200", async () => {
    vi.mocked(db).mockResolvedValueOnce([{ id: PAYSLIP_ID }]);
    expect(await shape(await del())).toEqual({ status: 200, cache: NO_STORE, body: { data: { deleted: true } } });
    const [path, init] = vi.mocked(db).mock.calls[0];
    expect(path).toContain(`payslip_results?id=eq.${PAYSLIP_ID}&user_id=eq.${encodeURIComponent(USER.id)}`);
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
