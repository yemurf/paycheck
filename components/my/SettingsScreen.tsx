"use client";

import { useEffect, useState } from "react";
import { LoginButtons, LogoutButton, useAuth } from "@/components/AuthArea";
import { listPayslips } from "@/components/payslip-results-api";
import { listResults } from "@/components/saved-results-api";
import { ScreenHeader } from "@/components/ui";
import { providerOf } from "./summary";
import { Withdraw } from "./Withdraw";

// 탈퇴 확인 상자에 적을 개수. 불러오는 중이거나 못 불러왔으면 null이라 개수 없이 안내한다.
type Counts = { saved: number | null; payslips: number | null };

// /my/settings: 마이 오른쪽 위 톱니바퀴로 온다. 하단 탭은 두지 않는다(‹ 로 마이에 돌아간다).
// 알림 받기(준비 중) 아래, 맨 끝에 로그아웃과 회원 탈퇴를 둔다. 12/11까지는 마이 맨 아래에 있었다.
// 로그인 수단은 마이의 프로필("구글로 로그인했어요")에만 두고 여기에는 다시 적지 않는다.
export function SettingsScreen() {
  const auth = useAuth();
  const user = auth.status === "ready" ? auth.user : null;
  const userId = user?.id;
  const [counts, setCounts] = useState<Counts>({ saved: null, payslips: null });

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    Promise.all([listResults(), listPayslips()]).then(([saved, payslips]) => {
      if (!alive) return;
      setCounts({
        saved: saved.ok ? saved.data.items.length : null,
        payslips: payslips.ok ? payslips.data.items.length : null,
      });
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  return (
    <div className="flex flex-1 flex-col">
      <ScreenHeader title="설정" backHref="/my" />

      {auth.status === "loading" ? (
        <p role="status" className="py-12 text-center text-body-sm text-zinc-500">
          불러오고 있어요…
        </p>
      ) : !user ? (
        <section className="squircle-3xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
          <p className="text-body text-zinc-700">로그인하면 설정을 볼 수 있어요.</p>
          <div className="mt-4">
            <LoginButtons next="/my/settings" />
          </div>
        </section>
      ) : (
        <>
          {/* 누를 수 있는 줄이 아니라서 › 는 두지 않는다 */}
          <dl className="space-y-4">
            <div>
              <dt className="text-headline">알림 받기</dt>
              <dd className="mt-1 text-body-sm text-zinc-500">준비 중이에요</dd>
            </div>
          </dl>

          <div className="flex-1" />
          {/* 드물게 쓰거나 되돌릴 수 없는 행동이라 맨 아래에 밑줄 회색 글씨로 둔다(DESIGN.md 5장) */}
          <div className="mt-8 border-t border-zinc-100 pt-4">
            <div className="flex justify-center">
              <LogoutButton />
            </div>
            <Withdraw savedCount={counts.saved} payslipCount={counts.payslips} google={providerOf(user.id) === "google"} />
          </div>
        </>
      )}
    </div>
  );
}
