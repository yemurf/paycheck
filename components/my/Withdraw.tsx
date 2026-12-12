"use client";

import { useState } from "react";
import { clearPayslipProgress } from "@/components/payslip-progress-clear";
import { clearPendingSave, withdraw } from "@/components/saved-results-api";

// 회원 탈퇴. 실수로 누르지 않게 로그아웃 아래에 회색 글씨로 두고, 누르면 확인 상자를 연다('지우기'와 같은 모양).
// 탈퇴하면 서버가 저장한 결과를 모두 지우고 카카오 연결을 끊고 로그아웃시킨다. 그 뒤 첫 화면에서 안내를 띄운다.
// 구글로 로그인한 사람은 연결을 끊지 못해서, 첫 화면 안내에서 구글 계정 설정에서 끊는 곳을 알린다.
// savedCount: 지워질 계약서 개수, payslipCount: 지워질 급여명세서 대조 결과 개수. 목록을 못 불러왔으면 null이라 개수 없이 안내한다.
// google: 구글로 로그인했으면 "카카오 연결도 끊어요"를 말하지 않는다.
export function Withdraw({
  savedCount,
  payslipCount,
  google,
}: {
  savedCount: number | null;
  payslipCount: number | null;
  google: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const res = await withdraw();
    if (!res.ok) {
      setError(res.message);
      setBusy(false);
      return;
    }
    clearPendingSave(); // 이 탭에 맡겨 둔 저장 대기 내용도 남기지 않는다
    clearPayslipProgress(); // 맡겨 둔 급여명세서 대조(읽은 값, "저장했어요" 표시)도 남기지 않는다
    // 페이지를 통째로 새로 연다(로그아웃과 같은 방식). cacheComponents가 켜져 있어 router로 이동하면
    // 전에 본 화면이 '로그인됨' 상태 그대로 되살아날 수 있다. replace라 뒤로 가기로 /my에 돌아오지 않는다.
    const notice =
      res.data.provider === "google"
        ? "withdrawn-google"
        : res.data.unlinked
          ? "withdrawn"
          : "withdrawn-still-linked";
    window.location.replace(`/?login=${notice}`);
  }

  // 목록은 계약서 최근 50개, 대조 결과 최근 100개까지만 불러온다(lib/saved-results.ts, lib/payslip-results.ts).
  // 한도만큼 있으면 더 있을 수 있어서 개수를 말하지 않는다. 대조 결과가 0개면 그 말은 뺀다.
  const contracts = savedCount && savedCount < 50 ? `저장한 계약서와 점검 결과 ${savedCount}개` : "저장한 계약서와 점검 결과";
  const payslips =
    payslipCount === 0 ? null : payslipCount && payslipCount < 100 ? `급여명세서 계산 결과 ${payslipCount}개` : "급여명세서 계산 결과";
  const what = payslips ? `${contracts}, ${payslips}가` : `${contracts}가`;

  return (
    <div className="text-center">
      {confirming ? (
        <div className="rounded-xl bg-zinc-50 p-3 text-left">
          <p className="text-body-sm text-zinc-700">
            탈퇴하면 {what} 모두 지워지고 되돌릴 수 없어요. {google ? "" : "카카오 연결도 끊어요. "}로그인하지 않아도
            점검은 계속 쓸 수 있어요.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={busy}
              className="min-h-11 rounded-xl border border-zinc-200 bg-white text-body-sm font-semibold text-zinc-800 active:bg-zinc-50"
            >
              취소
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={busy}
              className="min-h-11 rounded-xl bg-red-600 text-body-sm font-semibold text-white active:bg-red-700 disabled:bg-red-300"
            >
              {busy ? "탈퇴하고 있어요…" : "탈퇴하기"}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex min-h-11 items-center px-2 text-body-sm text-zinc-500 underline underline-offset-2 active:text-zinc-700"
        >
          회원 탈퇴
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
