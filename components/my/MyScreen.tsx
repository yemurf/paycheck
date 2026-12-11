"use client";

import { Check, ChevronRight, User as UserIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AppLogo } from "@/components/AppLogo";
import { LoginButtons, LoginNotice, LogoutButton, useAuth, type User } from "@/components/AuthArea";
import { PRIMARY_FILL } from "@/components/button-styles";
import { storeNames } from "@/components/issues/collect";
import { NewCheckLink } from "@/components/NewCheckLink";
import { listPayslips, type SavedPayslipSummary } from "@/components/payslip-results-api";
import {
  clearPendingSave,
  listResults,
  readPendingSave,
  savePending,
  type SavedSummary,
} from "@/components/saved-results-api";
import { SecondaryButton } from "@/components/ui";
import { PayslipHistory } from "./PayslipHistory";
import { initialOf, PROVIDER_NAME, providerOf } from "./summary";
import { Withdraw } from "./Withdraw";

type ListState =
  | { status: "loading" }
  // payslips: 급여명세서 대조 결과. 불러오지 못했으면 null(지난 급여명세서 구역을 두지 않는다)
  | { status: "ok"; items: SavedSummary[]; payslips: SavedPayslipSummary[] | null }
  | { status: "error"; message: string; preparing: boolean };

type SaveNote = { ok: boolean; text: string; retry?: boolean };

// 맡겨 둔 결과를 저장하고 띄울 안내를 돌려준다. 맡겨 둔 값이 없으면 null.
// 실패했는데 맡겨 둔 값이 남아 있으면 다시 저장할 수 있다(retry).
async function savePendingNote(): Promise<SaveNote | null> {
  const res = await savePending();
  if (!res) return null;
  return res.ok
    ? { ok: true, text: "방금 점검한 결과를 저장했어요." }
    : { ok: false, text: `방금 점검한 결과를 저장하지 못했어요. ${res.message}`, retry: readPendingSave() != null };
}

async function fetchList(): Promise<ListState> {
  const [res, payslips] = await Promise.all([listResults(), listPayslips()]);
  return res.ok
    ? { status: "ok", items: res.data.items, payslips: payslips.ok ? payslips.data.items : null }
    : { status: "error", message: res.message, preparing: res.status === 503 };
}

// 저장한 계약서가 없을 때의 안내. 가운데 정렬이라, 의미 단위(묶음) 사이에서만 줄이 바뀌게 한다.
const WHY_EMPTY = ["계약서를 점검하고 저장해 두면,", "급여명세서를 받을 때마다", "계약서대로 받았는지 확인할 수 있어요."];

// 마이(/my): 프로필 → 내 계약서 → 지난 급여명세서 → 설정 → 로그아웃 · 회원 탈퇴 (시안 "17 마이", docs/plan-home.md 4단계·6-12).
// 계약서는 한 줄씩만 보여 주고, 누르면 그 계약서 화면(/my/:id)으로 간다. 대조 조건, 수정, 지우기, 급여명세서 확인은 거기에 있다.
// 결과 화면에서 로그인 전에 저장을 누르면, 맡겨 둔 값(pc_pending_save)을 여기서 저장한다.
// 저장에 실패하면 맡겨 둔 값을 남겨 두고 "다시 저장하기"를 보여준다 (다시 분석하지 않아도 되게).
// 지난 급여명세서는 저장한 급여명세서 대조 결과가 있을 때만 보인다. 누르면 저장한 결과 보기(/my/:id/payslip/:pid)로 간다.
export function MyScreen() {
  const auth = useAuth();
  const [list, setList] = useState<ListState>({ status: "loading" });
  const [saveNote, setSaveNote] = useState<SaveNote | null>(null);
  const [retrying, setRetrying] = useState(false);
  const started = useRef(false); // 개발 모드에서 effect가 두 번 돌아도 한 번만 저장·조회한다

  const user = auth.status === "ready" ? auth.user : null;
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    if (started.current) {
      // 다른 화면에 다녀와도 이 화면의 상태는 그대로 남는다(cacheComponents). 그사이 계약서를 고치거나 지웠을 수 있으니
      // (/my/:id) 다시 보일 때마다 목록만 새로 불러온다. 맡겨 둔 결과 저장은 처음 한 번만 한다.
      fetchList().then(setList);
      return;
    }
    started.current = true;
    (async () => {
      const note = await savePendingNote();
      if (note) setSaveNote(note);
      setList(await fetchList());
    })();
  }, [userId]);

  async function retrySave() {
    setRetrying(true);
    const note = await savePendingNote();
    if (note) setSaveNote(note);
    setList(await fetchList());
    setRetrying(false);
  }

  return (
    <div className="flex flex-1 flex-col">
      {/* 로그인을 취소·실패하고 돌아오면 맡겨 둔 계약 내용이 브라우저에 남지 않게 지운다 */}
      <LoginNotice onFailed={clearPendingSave} />
      {/* 하단 탭의 "마이"로 오는 화면이라 ‹ 뒤로 버튼 없이 홈처럼 로고를 둔다 */}
      <header className="flex">
        <AppLogo />
      </header>

      <div className="flex-1">
        {auth.status === "loading" ? (
          <>
            <h1 className="sr-only">마이</h1>
            <Loading />
          </>
        ) : !user ? (
          <>
            <h1 className="mt-6 text-title1">마이</h1>
            <section className="mt-6 squircle-3xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
              <p className="text-body text-zinc-700">
                로그인하면 저장한 계약서를 볼 수 있어요. 급여명세서를 받을 때마다 저장한 계약서 기준으로 점검할 수 있어요.
              </p>
              <div className="mt-4">
                <LoginButtons next="/my" />
              </div>
            </section>
          </>
        ) : (
          <>
            <Profile user={user} />

            {saveNote && (
              <div
                role="status"
                className={`mt-6 squircle-2xl px-4 py-3 text-body ${
                  saveNote.ok ? "bg-blue-50 text-blue-800" : "bg-red-50 text-red-700"
                }`}
              >
                <p className="flex gap-2">
                  {saveNote.ok && (
                    <span className="flex h-[1lh] shrink-0 items-center">
                      <Check aria-hidden className="size-5 animate-pop" />
                    </span>
                  )}
                  {saveNote.text}
                </p>
                {saveNote.retry && (
                  <SecondaryButton size="sm" className="mt-3" disabled={retrying} onClick={retrySave}>
                    {retrying ? "저장하고 있어요" : "다시 저장하기"}
                  </SecondaryButton>
                )}
              </div>
            )}

            <section className="mt-8">
              <h2 className="text-title3">내 계약서</h2>
              {list.status === "loading" ? (
                <Loading />
              ) : list.status === "error" ? (
                <Empty text={list.message} tone={list.preparing ? "muted" : "error"} />
              ) : list.items.length === 0 ? (
                <Empty text="저장한 계약서가 없어요" hint={WHY_EMPTY} />
              ) : (
                <ContractList items={list.items} />
              )}
            </section>

            {list.status === "ok" && list.payslips && list.payslips.some((p) => list.items.some((c) => c.id === p.contractId)) && (
              <section className="mt-8">
                <h2 className="text-title3">지난 급여명세서</h2>
                <PayslipHistory payslips={list.payslips} contracts={list.items} showStore />
              </section>
            )}

            <section className="mt-8">
              <h2 className="text-title3">설정</h2>
              {/* 누를 수 있는 줄이 아니라서 시안의 › 는 두지 않는다 */}
              <dl className="mt-4 space-y-4">
                <div>
                  <dt className="text-headline">알림 받기</dt>
                  <dd className="mt-1 text-body-sm text-zinc-500">준비 중이에요</dd>
                </div>
                <div>
                  <dt className="text-headline">로그인 수단</dt>
                  <dd className="mt-1 text-body-sm text-zinc-500">{PROVIDER_NAME[providerOf(user.id)]}</dd>
                </div>
              </dl>
            </section>
          </>
        )}
      </div>

      {/* 드물게 쓰거나 되돌릴 수 없는 행동이라 맨 아래에 밑줄 회색 글씨로 둔다(DESIGN.md 5장). 시안처럼 설정 줄과 같은 무게로 두지 않는다 */}
      {user && (
        <div className="mt-8 border-t border-zinc-100 pt-4">
          <div className="flex justify-center">
            <LogoutButton />
          </div>
          <Withdraw
            savedCount={list.status === "ok" ? list.items.length : null}
            payslipCount={list.status === "ok" ? (list.payslips?.length ?? null) : null}
            google={providerOf(user.id) === "google"}
          />
        </div>
      )}
      {/* 앱 화면의 로고는 홈으로 가므로, 랜딩(서비스 소개)으로 가는 길을 여기에 남긴다 */}
      {auth.status === "ready" && (
        <p className={`text-center ${user ? "" : "mt-8"}`}>
          <Link href="/" className="inline-flex min-h-11 items-center px-2 text-body-sm text-zinc-500 underline underline-offset-2 active:text-zinc-700">
            페이체크 소개
          </Link>
        </p>
      )}
    </div>
  );
}

// 프로필: 이름 첫 글자 동그라미, 이름, 로그인 수단. 동그라미는 프로필 사진 자리다(사진은 받지 않는다).
// 이름을 받지 못했으면 동그라미에 사람 아이콘을 두고 제목은 "마이"로 둔다. 이름이 길면 이름만 말줄임하고 '님'은 남긴다.
function Profile({ user }: { user: User }) {
  const initial = initialOf(user.name);
  return (
    <div className="mt-6 flex items-center gap-4">
      <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-full bg-blue-50 text-title2 text-blue-700">
        {initial ?? <UserIcon className="size-6" />}
      </span>
      <div className="min-w-0">
        <h1 className="flex text-title1">
          {user.name?.trim() ? (
            <>
              <span className="truncate">{user.name.trim()}</span>
              <span className="shrink-0">님</span>
            </>
          ) : (
            "마이"
          )}
        </h1>
        <p className="mt-1 text-body-sm text-zinc-500">{PROVIDER_NAME[providerOf(user.id)]}로 로그인했어요</p>
      </div>
    </div>
  );
}

// 내 계약서 목록: 카드 하나에 계약서마다 한 줄. 줄 전체가 그 계약서 화면(/my/:id)으로 가는 링크다.
// 이름은 홈의 가게 고르기와 같은 규칙이다(가게 이름이 없으면 저장한 날짜, 같은 이름이 둘이면 날짜를 붙인다).
// 이름 아래 점검한 날짜와 개수는 적지 않는다(12/11: 글자가 많아 읽기 어려웠다). 개수는 계약서 화면과 사장님께 말할 것에 있다.
// 줄 사이는 24px로 띄우고 구분선은 두지 않는다(사장님께 말할 것 목록과 같다).
function ContractList({ items }: { items: SavedSummary[] }) {
  const names = storeNames(items);
  return (
    <ul className="mt-4 squircle-3xl bg-white px-4 py-1 ring-1 ring-zinc-200">
      {items.map((item) => (
        <li key={item.id}>
          <Link href={`/my/${item.id}`} className="flex items-center gap-2 py-3 transition active:opacity-60">
            <span className="min-w-0 flex-1 truncate text-headline">{names.get(item.id) ?? "저장한 계약서"}</span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-zinc-500" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Loading() {
  return (
    <p role="status" className="py-12 text-center text-body-sm text-zinc-500">
      불러오고 있어요…
    </p>
  );
}

// 목록이 비었거나 불러오지 못했을 때. 저장 기능 준비 중(503)은 겁주지 않게 회색으로.
// hint: 저장한 계약서가 없을 때, 저장해 두면 무엇을 할 수 있는지. 묶음 사이에서만 줄이 바뀐다.
function Empty({ text, hint, tone = "muted" }: { text: string; hint?: string[]; tone?: "muted" | "error" }) {
  return (
    <div className="flex flex-col items-center py-8 text-center">
      <p role={tone === "error" ? "alert" : undefined} className={`text-body ${tone === "error" ? "text-red-700" : "text-zinc-600"}`}>
        {text}
      </p>
      {hint && (
        <p className="mt-2 text-body-sm text-zinc-500">
          {hint.map((chunk, i) => (
            <span key={chunk}>
              {i > 0 && " "}
              <span className="whitespace-nowrap">{chunk}</span>
            </span>
          ))}
        </p>
      )}
      {/* 새 점검을 시작하는 버튼이라 이전 점검을 이어 보여 주지 않는다(NewCheckLink) */}
      <NewCheckLink
        data-press
        className={`mt-6 inline-flex min-h-14 items-center justify-center squircle-2xl px-6 text-headline ${PRIMARY_FILL}`}
      >
        계약서 점검하기
      </NewCheckLink>
    </div>
  );
}
