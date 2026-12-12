// GET /api/payslips 의 지금 응답을 고정한다 (S1).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async (original) => ({ ...(await original<typeof import("@/lib/db")>()), db: vi.fn() }));
vi.mock("@/lib/session", async (original) => ({ ...(await original<typeof import("@/lib/session")>()), getSessionUser: vi.fn() }));

import { db, DbError } from "@/lib/db";
import { summarizePayslip } from "@/lib/payslip-results";
import { getSessionUser } from "@/lib/session";
import { asJson, DB_ERROR, DB_UNAVAILABLE, errorShape, NO_STORE, payslipRow, shape, USER } from "../_test/helpers";
import { GET } from "./route";

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue(USER);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/payslips", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await GET())).toEqual(
      errorShape(401, NO_STORE, "LOGIN_REQUIRED", "로그인하면 저장한 계산 결과를 볼 수 있어요."),
    );
    expect(db).not.toHaveBeenCalled();
  });

  it("내 대조 결과 목록을 준다", async () => {
    vi.mocked(db).mockResolvedValueOnce([payslipRow()]);
    expect(await shape(await GET())).toEqual({
      status: 200,
      cache: NO_STORE,
      body: { data: { items: [asJson(summarizePayslip(payslipRow()))] } },
    });
    expect(vi.mocked(db).mock.calls[0][0]).toContain(`payslip_results?user_id=eq.${encodeURIComponent(USER.id)}`);
  });

  it("DB 설정이 없으면 503, 그 밖의 DB 오류는 500", async () => {
    vi.mocked(db).mockRejectedValueOnce(new DbError("UNCONFIGURED", "없음"));
    expect(await shape(await GET())).toEqual(DB_UNAVAILABLE);
    vi.mocked(db).mockRejectedValueOnce(new DbError("REQUEST_FAILED", "Supabase 500"));
    expect(await shape(await GET())).toEqual(DB_ERROR);
  });
});
