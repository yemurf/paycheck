import { afterEach, describe, expect, it, vi } from "vitest";

// after는 요청 처리 중에만 쓸 수 있어서, 테스트에서는 맡긴 일을 모아 두었다가 직접 돌린다
const queued: (() => Promise<void>)[] = [];
vi.mock("next/server", () => ({ after: (task: () => Promise<void>) => queued.push(task) }));

import { deleteMember, recordSignup, registerMember } from "./members";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  queued.length = 0;
});

const USER = "kakao:12345";

type Call = { url: string; method: string; prefer: string | null; body: unknown };

// Supabase가 차례로 돌려줄 답(answers)을 정하고, 어떤 요청이 갔는지 calls에 모은다
function stubDb(answers: { status?: number; body: unknown }[]) {
  vi.stubEnv("SUPABASE_URL", "https://db.example");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_x");
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const answer = answers[Math.min(calls.length, answers.length - 1)];
    calls.push({
      url: decodeURIComponent(url),
      method: init.method ?? "GET",
      prefer: (init.headers as Record<string, string>).Prefer ?? null,
      body: init.body ? JSON.parse(init.body as string) : null,
    });
    // 204(본문 없음)에는 빈 글자도 본문으로 넣을 수 없다
    return new Response(answer.body == null ? null : JSON.stringify(answer.body), { status: answer.status ?? 200 });
  });
  return calls;
}

const runQueued = async () => {
  for (const task of queued.splice(0)) await task();
};

describe("회원 표: 등록", () => {
  it("처음 로그인한 사람이면 넣고 true를 돌려준다", async () => {
    const calls = stubDb([{ status: 201, body: [{ user_id: USER }] }]);
    expect(await registerMember(USER)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://db.example/rest/v1/members?on_conflict=user_id&select=user_id");
    expect(calls[0].method).toBe("POST");
    // 이미 있으면 아무것도 하지 않고, 넣은 줄만 돌려받는다
    expect(calls[0].prefer).toBe("resolution=ignore-duplicates,return=representation");
    expect(calls[0].body).toEqual({ user_id: USER });
  });

  it("이미 있는 사람이면 false를 돌려준다", async () => {
    stubDb([{ status: 200, body: [] }]);
    expect(await registerMember(USER)).toBe(false);
  });

  it("회원번호 말고는 아무것도 보내지 않는다 (닉네임 등)", async () => {
    const calls = stubDb([{ status: 201, body: [{ user_id: USER }] }]);
    await registerMember(USER);
    expect(Object.keys(calls[0].body as object)).toEqual(["user_id"]);
  });

  it("빈 id는 요청 전에 막는다", async () => {
    const calls = stubDb([{ body: [] }]);
    await expect(registerMember("")).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});

describe("회원 표: 삭제 (탈퇴)", () => {
  it("그 사람 줄만 지운다", async () => {
    const calls = stubDb([{ status: 204, body: null }]);
    await deleteMember(USER);
    expect(calls[0].url).toBe("https://db.example/rest/v1/members?user_id=eq.kakao:12345");
    expect(calls[0].method).toBe("DELETE");
  });

  it("빈 id는 요청 전에 막는다 (조건이 빠지면 표 전체가 지워진다)", async () => {
    const calls = stubDb([{ body: null }]);
    await expect(deleteMember("")).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});

describe("가입 기록", () => {
  it("처음 로그인이면 이용 기록에 signup을 한 줄 남긴다. 누구인지는 넣지 않는다", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    const calls = stubDb([{ status: 201, body: [{ user_id: USER }] }, { status: 201, body: null }]);
    recordSignup(USER);
    expect(calls).toHaveLength(0); // 응답을 보낸 뒤에 한다
    await runQueued();
    expect(calls).toHaveLength(2);
    expect(calls[1].url).toBe("https://db.example/rest/v1/usage_events");
    expect(calls[1].method).toBe("POST");
    expect(calls[1].body).toMatchObject({ env: "production", kind: "signup" });
    expect(JSON.stringify(calls[1].body)).not.toContain("12345");
  });

  it("이미 가입한 사람이 다시 로그인하면 남기지 않는다", async () => {
    const calls = stubDb([{ status: 200, body: [] }]);
    recordSignup(USER);
    await runQueued();
    expect(calls).toHaveLength(1);
  });

  it("DB 설정이 없으면 아무것도 하지 않는다", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    recordSignup(USER);
    await runQueued();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("회원 표가 없거나 DB가 실패해도 오류를 던지지 않는다 (로그인은 그대로 된다)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const calls = stubDb([{ status: 404, body: { message: "relation members does not exist" } }]);
    recordSignup(USER);
    await expect(runQueued()).resolves.toBeUndefined();
    expect(calls).toHaveLength(1); // 가입 기록은 남기지 않는다
  });
});
