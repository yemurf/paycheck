// POST /api/payslip/check 의 지금 응답을 고정한다 (S1).
// 오류 응답에는 Cache-Control이 없고, 성공 응답과 DB 오류 응답에만 no-store가 붙는다.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async (original) => ({ ...(await original<typeof import("@/lib/db")>()), db: vi.fn() }));
vi.mock("@/lib/session", async (original) => ({ ...(await original<typeof import("@/lib/session")>()), getSessionUser: vi.fn() }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), isRateLimited: vi.fn() }));
vi.mock("@/lib/usage", async (original) => ({ ...(await original<typeof import("@/lib/usage")>()), logUsage: vi.fn() }));

import { db, DbError } from "@/lib/db";
import { MOCK_EXTRACTION } from "@/lib/mock-extraction";
import { MOCK_PAYSLIP } from "@/lib/mock-payslip";
import { isRateLimited } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/session";
import { logUsage } from "@/lib/usage";
import { checkPayslip } from "@/rules/payslip";
import {
  asJson,
  CONTRACT_ID,
  contractRow,
  DB_ERROR,
  DB_UNAVAILABLE,
  errorShape,
  IP,
  jsonRequest,
  NO_HEADER,
  NO_STORE,
  PAYSLIP_ID,
  payslipRow,
  shape,
  USER,
} from "../../_test/helpers";
import { POST } from "./route";

const post = (body: unknown = { contractId: CONTRACT_ID, payslip: MOCK_PAYSLIP }) =>
  POST(jsonRequest("/api/payslip/check", "POST", body));
const checked = () => asJson(checkPayslip({ contract: MOCK_EXTRACTION, weeklyHours: null, payslip: MOCK_PAYSLIP }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue(USER);
  vi.mocked(isRateLimited).mockReturnValue(false);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/payslip/check", () => {
  it("로그인 안 했으면 401", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await post())).toEqual(
      errorShape(401, NO_HEADER, "LOGIN_REQUIRED", "로그인하면 급여명세서를 확인할 수 있어요."),
    );
  });

  it("요청이 몰리면 429", async () => {
    vi.mocked(isRateLimited).mockReturnValue(true);
    expect(await shape(await post())).toEqual(errorShape(429, NO_HEADER, "RATE_LIMITED", "잠시 후 다시 시도해 주세요."));
    expect(isRateLimited).toHaveBeenCalledWith(`payslip-check:${IP}`);
  });

  it("본문 모양이 틀리거나 계약서 id가 uuid 모양이 아니면 400", async () => {
    const expected = errorShape(400, NO_HEADER, "BAD_REQUEST", "입력한 내용을 다시 확인해 주세요.");
    expect(await shape(await post("JSON이 아님"))).toEqual(expected);
    expect(await shape(await post({ contractId: "uuid-아님", payslip: MOCK_PAYSLIP }))).toEqual(expected);
    expect(await shape(await post({ contractId: CONTRACT_ID }))).toEqual(expected);
    expect(db).not.toHaveBeenCalled();
  });

  it("있을 수 없는 값이면 400에 그 값의 안내 문구를 담는다", async () => {
    const payslip = { ...MOCK_PAYSLIP, work_month: { year: 2026, month: 13 } };
    expect(await shape(await post({ contractId: CONTRACT_ID, payslip }))).toEqual(
      errorShape(400, NO_HEADER, "BAD_REQUEST", "일한 달은 1~12월로 입력해 주세요."),
    );
  });

  it("저장한 계약서가 없거나 내 것이 아니면 404", async () => {
    vi.mocked(db).mockResolvedValueOnce([]);
    expect(await shape(await post())).toEqual(errorShape(404, NO_HEADER, "NOT_FOUND", "저장한 계약서를 찾지 못했어요."));
    expect(logUsage).not.toHaveBeenCalled();
  });

  it("계약서를 읽다 DB 오류가 나면 503·500", async () => {
    vi.mocked(db).mockRejectedValueOnce(new DbError("UNCONFIGURED", "없음"));
    expect(await shape(await post())).toEqual(DB_UNAVAILABLE);
    vi.mocked(db).mockRejectedValueOnce(new DbError("REQUEST_FAILED", "Supabase 500"));
    expect(await shape(await post())).toEqual(DB_ERROR);
  });

  it("DB에서 꺼낸 내 계약서와 대조하고, 결과를 저장한다 (no-store)", async () => {
    vi.mocked(db).mockResolvedValueOnce([contractRow()]).mockResolvedValueOnce([payslipRow()]);
    expect(await shape(await post())).toEqual({
      status: 200,
      cache: NO_STORE,
      body: { data: { ...checked(), saved: { status: "saved", id: PAYSLIP_ID, payMonth: "2023-08" } } },
    });
    const [path, init] = vi.mocked(db).mock.calls[1];
    expect(path).toContain("payslip_results?on_conflict=");
    expect(init).toMatchObject({ method: "POST", body: { user_id: USER.id, contract_id: CONTRACT_ID, pay_month: "2023-08" } });
    expect(logUsage).toHaveBeenCalledWith(expect.objectContaining({ kind: "payslip_check", outcome: "ok" }));
  });

  it("일한 달을 모르면 저장하지 않고, 저장이 실패해도 대조 결과는 그대로 준다", async () => {
    vi.mocked(db).mockResolvedValueOnce([contractRow()]);
    const noMonth = await shape(await post({ contractId: CONTRACT_ID, payslip: { ...MOCK_PAYSLIP, work_month: { year: null, month: 8 } } }));
    expect(noMonth).toMatchObject({ status: 200, cache: NO_STORE, body: { data: { saved: { status: "no-month" } } } });
    expect(db).toHaveBeenCalledTimes(1);

    vi.mocked(db).mockResolvedValueOnce([contractRow()]).mockRejectedValueOnce(new DbError("REQUEST_FAILED", "Supabase 500"));
    expect(await shape(await post())).toEqual({
      status: 200,
      cache: NO_STORE,
      body: { data: { ...checked(), saved: { status: "failed" } } },
    });
  });
});
