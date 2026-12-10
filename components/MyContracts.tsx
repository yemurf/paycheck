"use client";

import { Check, FileSearch } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AuthArea, LoginButtons, LoginNotice, useAuth } from "./AuthArea";
import { matchTerms } from "./match-terms";
import { NewCheckLink } from "./NewCheckLink";
import {
  clearPendingSave,
  deleteResult,
  listResults,
  readPendingSave,
  savePending,
  type SavedSummary,
  withdraw,
} from "./saved-results-api";
import { ScreenHeader, SecondaryButton } from "./ui";

type ListState =
  | { status: "loading" }
  | { status: "ok"; items: SavedSummary[] }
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
  const res = await listResults();
  return res.ok
    ? { status: "ok", items: res.data.items }
    : { status: "error", message: res.message, preparing: res.status === 503 };
}

// 저장해 두는 이유. 목록 위와 빈 화면에서 같은 말을 한다.
// 문장 중간에서 줄이 바뀌지 않게 문장마다 줄을 나누고, 한 문장이 두 줄이 되면 길이를 비슷하게 맞춘다(text-balance).
const WHY_LIST = ["급여명세서를 받으면 계약서대로 받았는지 확인해요.", "덜 받은 돈이 있으면 얼마인지 알려줘요."];
// 빈 화면 안내는 가운데 정렬이라, 의미 단위(묶음) 사이에서만 줄이 바뀌게 한다.
const WHY_EMPTY = ["계약서를 점검하고 저장해 두면,", "급여명세서를 받을 때마다", "계약서대로 받았는지 확인할 수 있어요."];

// /my: 로그인한 사용자가 저장한 계약서 목록. 계약서마다 급여명세서를 무엇과 대조하는지 보여주고, 대조를 여기서 시작한다.
// 결과 화면에서 로그인 전에 저장을 누르면, 맡겨 둔 값(pc_pending_save)을 여기서 저장한다.
// 저장에 실패하면 맡겨 둔 값을 남겨 두고 "다시 저장하기"를 보여준다 (다시 분석하지 않아도 되게).
export function MyContracts() {
  const auth = useAuth();
  const [list, setList] = useState<ListState>({ status: "loading" });
  const [saveNote, setSaveNote] = useState<SaveNote | null>(null);
  const [retrying, setRetrying] = useState(false);
  const started = useRef(false); // 개발 모드에서 effect가 두 번 돌아도 한 번만 저장·조회한다

  const userId = auth.status === "ready" ? auth.user?.id : undefined;
  useEffect(() => {
    if (!userId) return;
    if (started.current) {
      // 다른 화면에 다녀와도 이 화면의 상태는 그대로 남는다(cacheComponents). 그사이 계약 내용을 고쳤을 수 있으니
      // (/my/:id/edit) 다시 보일 때마다 목록만 새로 불러온다. 맡겨 둔 결과 저장은 처음 한 번만 한다.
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

  async function remove(id: string) {
    const res = await deleteResult(id);
    if (res.ok) setList((prev) => (prev.status === "ok" ? { ...prev, items: prev.items.filter((i) => i.id !== id) } : prev));
    return res;
  }

  return (
    <div className="flex flex-1 flex-col">
      {/* 로그인을 취소·실패하고 돌아오면 맡겨 둔 계약 내용이 브라우저에 남지 않게 지운다 */}
      <LoginNotice onFailed={clearPendingSave} />
      {/* 하단 탭의 "마이"로 오는 화면이라 ‹ 뒤로 버튼을 두지 않는다 */}
      <ScreenHeader title="내 계약서" />

      <div className="flex-1">
        {auth.status === "loading" ? (
          <Loading />
        ) : !auth.user ? (
          <section className="squircle-3xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
            <p className="text-body text-zinc-700">
              로그인하면 저장한 계약서를 볼 수 있어요. 급여명세서를 받을 때마다 저장한 계약서 기준으로 점검할 수 있어요.
            </p>
            <div className="mt-4">
              <LoginButtons next="/my" />
            </div>
          </section>
        ) : (
          <>
            {saveNote && (
              <div
                role="status"
                className={`mb-4 squircle-2xl px-4 py-3 text-body ${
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
            {list.status === "loading" ? (
              <Loading />
            ) : list.status === "error" ? (
              <Empty text={list.message} tone={list.preparing ? "muted" : "error"} />
            ) : list.items.length === 0 ? (
              <Empty text="저장한 계약서가 없어요" hint={WHY_EMPTY} />
            ) : (
              <>
                <p className="mb-4 text-body text-zinc-700">
                  {WHY_LIST.map((sentence) => (
                    <span key={sentence} className="block text-balance">
                      {sentence}
                    </span>
                  ))}
                </p>
                <ul className="space-y-4">
                  {list.items.map((item) => (
                    <li key={item.id}>
                      <SavedItem item={item} onDelete={() => remove(item.id)} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>

      {auth.status === "ready" && auth.user && (
        <div className="mt-8 border-t border-zinc-100 pt-4">
          <AuthArea next="/my" variant="inline" showMyLink={false} />
          <Withdraw
            savedCount={list.status === "ok" ? list.items.length : null}
            google={auth.user.id.startsWith("google:")}
          />
        </div>
      )}
      {/* 앱 화면의 로고는 홈으로 가므로, 랜딩(서비스 소개)으로 가는 길을 여기에 남긴다 */}
      {auth.status === "ready" && (
        <p className="mt-2 text-center">
          <Link href="/" className="inline-flex min-h-11 items-center px-2 text-body-sm text-zinc-500 underline underline-offset-2 active:text-zinc-700">
            페이체크 소개
          </Link>
        </p>
      )}
    </div>
  );
}

// 회원 탈퇴. 실수로 누르지 않게 로그아웃 아래에 회색 글씨로 두고, 누르면 확인 상자를 연다('지우기'와 같은 모양).
// 탈퇴하면 서버가 저장한 결과를 모두 지우고 카카오 연결을 끊고 로그아웃시킨다. 그 뒤 첫 화면에서 안내를 띄운다.
// 구글로 로그인한 사람은 연결을 끊지 못해서, 첫 화면 안내에서 구글 계정 설정에서 끊는 곳을 알린다.
// savedCount: 지워질 결과 개수. 목록을 못 불러왔으면 null이라 개수 없이 안내한다.
// google: 구글로 로그인했으면 "카카오 연결도 끊어요"를 말하지 않는다.
function Withdraw({ savedCount, google }: { savedCount: number | null; google: boolean }) {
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

  // 목록은 최근 50개까지만 불러온다(lib/saved-results.ts의 listResults). 50개면 더 있을 수 있어서 개수를 말하지 않는다.
  const what =
    savedCount && savedCount < 50 ? `저장한 계약서와 점검 결과 ${savedCount}개가` : "저장한 계약서와 점검 결과가";

  return (
    <div className="mt-2 text-center">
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
    <div className="flex flex-col items-center py-12 text-center">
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
      {/* 계약서를 점검하러 가는 버튼이라 점검 탭의 고르기를 건너뛰고 동의 화면부터 연다(NewCheckLink) */}
      <NewCheckLink
        data-press
        className="mt-6 inline-flex min-h-14 items-center justify-center squircle-2xl bg-blue-600 px-6 text-headline text-white shadow-sm shadow-blue-600/20 transition active:scale-[0.98] active:bg-blue-700"
      >
        계약서 점검하기
      </NewCheckLink>
    </div>
  );
}

const dot = (iso: string | null) => (iso ? iso.replaceAll("-", ".") : null);

function periodText(p: SavedSummary["period"]): string {
  const start = dot(p.start) ?? "시작일 모름";
  if (p.indefinite) return `${start}부터 · 기간 정함 없음`;
  return `${start} – ${dot(p.end) ?? "종료일 모름"}`;
}

// 저장한 날짜는 한국 시간으로 "11월 6일"
const checkedOn = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" }).format(new Date(iso));

const COUNTS = [
  { key: "problem", label: "기준과 달라요", tone: "text-red-600" },
  { key: "check", label: "확인 필요", tone: "text-amber-700" },
  { key: "ok", label: "문제 없음", tone: "text-green-700" },
] as const;

function SavedItem({
  item,
  onDelete,
}: {
  item: SavedSummary;
  onDelete: () => Promise<{ ok: boolean; message?: string }>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setDeleting(true);
    setError(null);
    const res = await onDelete();
    if (!res.ok) {
      setError(res.message ?? "지우지 못했어요. 잠시 후 다시 시도해 주세요.");
      setDeleting(false);
      setConfirming(false);
    }
  }

  const terms = matchTerms(item);

  return (
    <article className="squircle-3xl bg-white p-4 ring-1 ring-zinc-200">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 truncate text-title3">{item.workplace ?? "근무 장소 모름"}</h2>
        {!confirming && (
          // 누르는 영역은 44px로 두고, 제목 줄 높이를 넘지 않게 위아래로 겹친다
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="-my-3 -mr-2 inline-flex min-h-11 shrink-0 items-center px-2 text-body-sm text-zinc-500 underline underline-offset-2 active:text-zinc-700"
          >
            지우기
          </button>
        )}
      </div>
      {/* 날짜 줄은 '지우기' 옆이 아니라 카드 폭 전체를 쓴다(좁은 화면에서도 한 줄에 들어가게). 줄이 바뀌더라도 · 에서만 */}
      <p className="mt-1 text-caption text-zinc-500">
        <span className="whitespace-nowrap">{checkedOn(item.createdAt)} 점검</span>
        {" · "}
        <span className="whitespace-nowrap tabular-nums">{periodText(item.period)}</span>
      </p>

      {/* 급여명세서를 무엇과 대조하는지(components/match-terms.ts). 카드(24px, 안쪽 16px) 안의 상자라 동심원 규칙대로 8px */}
      <section className="mt-3 rounded-lg bg-zinc-50 p-3">
        {/* 저장한 값이 계약서와 다르면 사진부터 다시 올리지 않고 여기서 고친다 (/my/:id/edit). 고치면 다시 점검해서 저장한다.
            고치는 값(이 상자) 바로 옆에 두고, 확인 화면의 "수정"과 같은 알약 모양을 쓴다. 회색 상자(zinc-50) 위라 알약은 한 단계 진한 회색(zinc-200/70)으로 채우고 테두리는 두지 않는다(흰 바탕에 테두리는 지우기보다 너무 눈에 띄었다).
            보이는 알약은 30px, 누르는 영역은 바깥 8px씩 더해 46px. 제목 첫 줄이 알약 가운데에 오게 제목을 4px 내린다(제목이 두 줄이어도 첫 줄에 맞게).
            지울지 묻는 동안에는 감춘다 */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 pt-1 text-body-sm font-semibold text-zinc-700">{terms.title}</h3>
          {!confirming && (
            <Link
              href={`/my/${item.id}/edit`}
              aria-label="계약 내용 고치기"
              className="group -mt-2 -mr-2 -mb-3 shrink-0 p-2"
            >
              <span className="block rounded-full bg-zinc-200/70 px-3 py-1 text-body-sm font-semibold text-zinc-700 transition group-active:scale-95">
                수정
              </span>
            </Link>
          )}
        </div>
        <dl className="mt-2 space-y-1 text-body-sm">
          {terms.rows.map((row) => (
            <div key={row.label} className="flex gap-2">
              <dt className="w-20 shrink-0 text-zinc-500">{row.label}</dt>
              <dd className="font-semibold text-zinc-900 tabular-nums">{row.value}</dd>
            </div>
          ))}
        </dl>
        {terms.notes.length > 0 && (
          <p className="mt-2 text-body-sm text-zinc-700">
            {terms.notes.map((sentence) => (
              <span key={sentence} className="block text-balance">
                {sentence}
              </span>
            ))}
          </p>
        )}
      </section>

      {confirming ? (
        // 카드(24px, 안쪽 16px) 안의 상자라 동심원 규칙대로 8px
        <div className="mt-4 rounded-lg bg-zinc-50 p-3">
          <p className="text-body-sm text-zinc-700">
            <span className="block text-balance">이 계약서와 점검 결과를 지울까요?</span>
            <span className="block text-balance">지우면 되돌릴 수 없어요.</span>
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={deleting}
              className="min-h-11 rounded-xl border border-zinc-200 bg-white text-body-sm font-semibold text-zinc-800 active:bg-zinc-50"
            >
              취소
            </button>
            <button
              type="button"
              onClick={remove}
              disabled={deleting}
              className="min-h-11 rounded-xl bg-red-600 text-body-sm font-semibold text-white active:bg-red-700 disabled:bg-red-300"
            >
              {deleting ? "지우고 있어요…" : "지우기"}
            </button>
          </div>
        </div>
      ) : (
        // 이 계약서를 기준으로 급여명세서를 대조한다 (/my/:id/payslip). 이 화면의 주된 행동이라 카드마다 파란 버튼(44px).
        // 화살표 대신 문서 돋보기 아이콘을 글자 앞에 둔다(서류를 살펴본다는 뜻)
        <Link
          data-press
          href={`/my/${item.id}/payslip`}
          className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-body-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition active:scale-[0.98] active:bg-blue-700"
        >
          <FileSearch aria-hidden className="size-4 shrink-0" />
          급여명세서 확인하기
        </Link>
      )}

      {/* 계약서 점검 결과. 이름(라벨)은 위 대조 상자의 '시급' 같은 라벨처럼 개수와 같은 14px에 색(zinc-500)으로만 구분한다.
          이름을 윗줄에 따로 두어 개수 세 개가 좁은 화면에서도 한 줄에 들어가게 한다. 줄이 바뀌더라도 · 에서만.
          지울지 묻는 동안에는 감춘다: 지우려는 결과의 개수가 확인 상자 아래에 그대로 남아 보이지 않게 */}
      {!confirming && (
        <>
          <p className="mt-4 text-body-sm text-zinc-500">계약서 점검 결과</p>
          <p className="mt-1 text-body-sm text-zinc-600">
            {COUNTS.map((c, i) => {
              const n = item.counts[c.key];
              return (
                <span key={c.key}>
                  {i > 0 && " · "}
                  <span className="whitespace-nowrap">
                    {c.label} <strong className={`tabular-nums ${n > 0 ? c.tone : "text-zinc-500"}`}>{n}</strong>
                  </span>
                </span>
              );
            })}
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-red-700">
          {error}
        </p>
      )}
    </article>
  );
}
