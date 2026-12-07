// 회원 표 (supabase/schema.sql의 members). 처음 로그인한 사람인지 가리는 데만 쓴다.
// 운영자 대시보드의 "신규 가입"은 이 표가 아니라 이용 기록의 signup 줄을 센다.
// 이용 기록에는 지금처럼 누구인지 남기지 않고, 이 표는 화면에도 내보내기에도 나가지 않는다.
// 표에는 회원번호와 가입한 때만 둔다 (닉네임은 넣지 않는다). 탈퇴하면 지운다.
import { after } from "next/server";
import { db, dbConfigured, eq } from "./db";
import { toRow } from "./usage";

// 처음 로그인한 사람이면 표에 넣고 true, 이미 있으면 아무것도 하지 않고 false.
// "있는지 보고 → 넣기"를 따로 하면 동시에 온 두 요청이 둘 다 새 회원으로 셀 수 있어서,
// 한 번의 INSERT … ON CONFLICT DO NOTHING으로 하고 실제로 넣은 줄이 돌아왔는지로 가린다.
export async function registerMember(userId: string): Promise<boolean> {
  if (!userId) throw new Error("registerMember: userId가 비었어요.");
  const rows = await db<{ user_id: string }[] | null>("members?on_conflict=user_id&select=user_id", {
    method: "POST",
    body: { user_id: userId },
    prefer: "resolution=ignore-duplicates,return=representation",
  });
  return (rows?.length ?? 0) > 0;
}

// 탈퇴할 때 지운다. user_id 조건이 빠지면 표 전체가 지워지므로, 빈 id는 요청 전에 막는다.
export async function deleteMember(userId: string): Promise<void> {
  if (!userId) throw new Error("deleteMember: userId가 비었어요.");
  await db(`members?user_id=${eq(userId)}`, { method: "DELETE", prefer: "return=minimal" });
}

// 로그인에 성공했을 때 부른다. 처음 로그인이면 이용 기록에 '가입'을 한 줄 남긴다.
// 응답을 보낸 뒤에 하고, 실패해도 로그인에는 영향을 주지 않는다 (회원 표를 아직 안 만들었어도 로그인은 된다).
// 그때 못 남긴 가입은 다음 로그인 때 남는다(회원 표에 없으므로).
export function recordSignup(userId: string): void {
  if (!dbConfigured()) return;
  after(async () => {
    try {
      if (!(await registerMember(userId))) return;
      await db("usage_events", { method: "POST", body: toRow({ kind: "signup" }), prefer: "return=minimal" });
    } catch (e) {
      console.error("signup log failed:", e instanceof Error ? e.message : e);
    }
  });
}
