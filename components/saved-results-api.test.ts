import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepPendingSave, readPendingSave, savePending, type SaveInput } from "./saved-results-api";

const input = { contract: { workplace: "○○카페" }, weeklyHours: null, minor: false } as unknown as SaveInput;

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const respond = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

describe("로그인하고 돌아와서 저장하기", () => {
  beforeEach(() => {
    vi.stubGlobal("sessionStorage", fakeStorage());
    keepPendingSave(input);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("맡겨 둔 값이 없으면 아무것도 하지 않는다", async () => {
    vi.stubGlobal("sessionStorage", fakeStorage());
    const fetchMock = respond(201, {});
    vi.stubGlobal("fetch", fetchMock);
    expect(await savePending()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("서버 저장이 성공한 뒤에 지운다", async () => {
    vi.stubGlobal("fetch", respond(201, { data: { item: { id: "1" } } }));
    const res = await savePending();
    expect(res?.ok).toBe(true);
    expect(readPendingSave()).toBeNull();
  });

  it("서버 오류로 실패하면 남겨 두고, 다시 시도하면 저장된다", async () => {
    vi.stubGlobal("fetch", respond(500, { error: { code: "DB_ERROR", message: "잠시 후 다시 시도해 주세요." } }));
    expect((await savePending())?.ok).toBe(false);
    expect(readPendingSave()).toEqual(input);

    vi.stubGlobal("fetch", respond(201, { data: { item: { id: "1" } } }));
    expect((await savePending())?.ok).toBe(true);
    expect(readPendingSave()).toBeNull();
  });

  it("인터넷이 끊겨 실패해도 남겨 둔다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    expect((await savePending())?.ok).toBe(false);
    expect(readPendingSave()).toEqual(input);
  });

  it("내용이 잘못돼 다시 보내도 안 되는 실패(400)는 지운다", async () => {
    vi.stubGlobal("fetch", respond(400, { error: { code: "BAD_REQUEST", message: "저장할 내용을 다시 확인해 주세요." } }));
    expect((await savePending())?.ok).toBe(false);
    expect(readPendingSave()).toBeNull();
  });
});
