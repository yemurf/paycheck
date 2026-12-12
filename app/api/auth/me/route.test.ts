// GET /api/auth/me 의 지금 응답을 고정한다 (S1).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", async (original) => ({ ...(await original<typeof import("@/lib/session")>()), getSessionUser: vi.fn() }));

import { getSessionUser } from "@/lib/session";
import { NO_STORE, shape, USER } from "../../_test/helpers";
import { GET } from "./route";

beforeEach(() => vi.resetAllMocks());

describe("GET /api/auth/me", () => {
  it("로그인한 사람을 준다", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(USER);
    expect(await shape(await GET())).toEqual({ status: 200, cache: NO_STORE, body: { data: { user: USER } } });
  });

  it("로그인 안 했으면 오류가 아니라 user: null", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await shape(await GET())).toEqual({ status: 200, cache: NO_STORE, body: { data: { user: null } } });
  });
});
