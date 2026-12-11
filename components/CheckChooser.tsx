"use client";

import { ChevronRight, Info, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AppLogo } from "./AppLogo";
import { LoginButtons, useAuth } from "./AuthArea";
import { payslipTarget, savedContractsNote, type SavedContracts } from "./check-chooser-text";
import { listResults } from "./saved-results-api";
import { PrimaryButton, ScreenHeader } from "./ui";

const LOADING: SavedContracts = { status: "loading" };
const GUEST: SavedContracts = { status: "guest" };

// 저장한 계약서 목록(최신순, 최대 50개). 로그인 전이면 불러오지 않는다.
// 다른 화면에 다녀와도 이 화면의 상태는 남아 있어서(cacheComponents), 다시 보일 때마다 새로 불러온다.
// 그동안에는 앞서 불러온 목록을 그대로 보여 준다(안내 상자가 깜빡이지 않게).
function useSavedContracts(): SavedContracts {
  const auth = useAuth();
  const [list, setList] = useState<SavedContracts>(LOADING);

  const userId = auth.status === "ready" ? auth.user?.id : undefined;
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    listResults().then((res) => {
      if (!alive) return;
      // 그사이 로그인이 풀렸으면(401) 로그인 전으로 본다
      setList(res.ok ? { status: "ok", items: res.data.items } : res.status === 401 ? GUEST : { status: "error" });
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  if (auth.status === "loading") return LOADING;
  return auth.user ? list : GUEST;
}

type Props = {
  // choose: 고르기 화면(시안 "04 점검 탭"). payslip: "급여명세서 확인"을 눌렀는데 바로 갈 수 없을 때의 안내 화면(로그인, 먼저 점검)
  view: "choose" | "payslip";
  onContract: () => void; // 근로계약서 점검 첫 화면(가리기 안내)으로
  onPayslipGate: () => void; // 안내 화면으로
  onBack: () => void; // 안내 화면에서 고르기로
};

// 점검 탭의 첫 화면: 근로계약서 점검과 급여명세서 확인 중에 고른다.
// 고르기와 안내 화면이 저장한 계약서 목록을 같이 쓰기 때문에 한 컴포넌트에 둔다(화면이 바뀌어도 다시 불러오지 않는다).
// 어느 화면인지는 App이 정한다. 폰의 뒤로가기가 안내 화면에서 고르기로 돌아와야 해서다(App의 backTarget).
export function CheckChooser({ view, onContract, onPayslipGate, onBack }: Props) {
  const saved = useSavedContracts();
  const router = useRouter();
  // 목록을 다 불러오기 전에 "급여명세서 확인"을 눌렀으면 기다렸다가 보낸다
  const [waiting, setWaiting] = useState(false);
  const wanted = useRef(false);
  const urlRead = useRef(false);

  function openPayslip() {
    const target = payslipTarget(saved);
    if (target == null) {
      wanted.current = true;
      setWaiting(true);
    } else if (target === "gate") {
      onPayslipGate();
    } else {
      router.push(target);
    }
  }

  // 목록을 다 불러왔을 때 한 번: 기다리게 한 "급여명세서 확인"을 마저 보낸다.
  // 안내 화면에서 로그인하고 돌아왔으면(/check?payslip=1) 누르던 곳으로 이어 보낸다. 로그인을 취소했으면 안내 화면으로 돌아온다.
  // 주소의 payslip은 읽고 바로 지운다(급여명세서 화면에서 뒤로 왔을 때 또 넘어가지 않게). 화면이 다시 보일 때는 읽지 않는다.
  useEffect(() => {
    if (saved.status === "loading") return;
    let asked = wanted.current;
    wanted.current = false;
    if (!urlRead.current) {
      urlRead.current = true;
      const url = new URL(window.location.href);
      if (url.searchParams.has("payslip")) {
        asked = true;
        url.searchParams.delete("payslip");
        history.replaceState(history.state, "", url.pathname + url.search + url.hash);
      }
    }
    if (!asked) return;
    const target = payslipTarget(saved);
    if (target === "gate") onPayslipGate();
    else if (target) router.push(target);
  }, [saved, onPayslipGate, router]);

  const note = savedContractsNote(saved);

  return (
    // key가 바뀌면 화면이 새로 그려지면서 들어오는 애니메이션이 한 번 돈다(App의 다른 화면과 같다)
    <div key={view} className="flex flex-1 animate-screen-in flex-col">
      {view === "payslip" ? (
        <PayslipGate saved={saved} onBack={onBack} onContract={onContract} onOpen={openPayslip} />
      ) : (
        <div className="pt-4">
          {/* 로고를 누르면 홈(/home)으로 간다. 근로계약서 점검 첫 화면(StartScreen)과 같은 자리 */}
          <AppLogo />
          <h1 className="mt-6 text-title1">무엇을 확인할까요?</h1>

          <ul className="mt-6 space-y-3">
            <li>
              <Choice title="근로계약서 점검" body="법 기준에 맞게 쓰였는지 봐요" onClick={onContract} />
            </li>
            <li>
              <Choice
                title="급여명세서 확인"
                body="저장한 계약서와 받은 돈을 비교해요"
                busy={waiting && saved.status === "loading"}
                onClick={openPayslip}
              />
            </li>
          </ul>

          {/* 저장한 계약서가 있는지에 따라 말이 달라진다(check-chooser-text.ts). 불러오는 동안에는 비워 둔다: 맨 아래라 나타나도 위가 밀리지 않는다 */}
          {note && (
            <div className="mt-6 flex animate-screen-in gap-2 squircle-2xl bg-blue-50 p-4">
              <span className="flex h-[1lh] shrink-0 items-center text-headline text-blue-700">
                <Info aria-hidden className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-headline text-balance text-blue-800">{note.title}</h2>
                {/* 가게 이름은 사용자가 적은 값이라 띄어쓰기 없이 길 수 있다. 상자를 넘지 않게 어디서든 줄을 바꾼다 */}
                <p className="mt-1 text-body-sm text-zinc-600 [overflow-wrap:anywhere]">
                  {note.lines.map((line) => (
                    <span key={line} className="block text-balance">
                      {line}
                    </span>
                  ))}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// 고르는 카드: 제목 + 설명 + 오른쪽 ›. 같은 화면 안에서 다음 화면으로 넘어가서 링크가 아니라 버튼이다.
// 회색으로 채운 카드라 설명은 zinc-600(zinc-500은 zinc-100 위에서 4.5:1이 안 된다).
function Choice({ title, body, busy = false, onClick }: { title: string; body: string; busy?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-busy={busy || undefined}
      className="flex w-full items-center gap-3 squircle-3xl bg-zinc-100 p-4 text-left transition hover:bg-zinc-200/70 active:scale-[0.98] active:bg-zinc-200"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-title3">{title}</span>
        <span className="mt-1 block text-body-sm text-zinc-600">{body}</span>
      </span>
      {busy ? (
        <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin text-zinc-500" />
      ) : (
        <ChevronRight aria-hidden className="size-5 shrink-0 text-zinc-500" />
      )}
    </button>
  );
}

// "급여명세서 확인"을 눌렀는데 바로 대조로 갈 수 없을 때.
// 로그인 전: 왜 로그인이 필요한지와 로그인 버튼. 저장한 계약서가 없음: 먼저 점검하고 저장하라는 안내.
// 로그인은 여기로 돌아온다(/check?payslip=1). 돌아오면 CheckChooser가 저장한 계약서 수에 맞는 곳으로 이어 보낸다.
function PayslipGate({
  saved,
  onBack,
  onContract,
  onOpen,
}: {
  saved: SavedContracts;
  onBack: () => void;
  onContract: () => void;
  onOpen: () => void;
}) {
  return (
    <div>
      <ScreenHeader title="급여명세서 확인" onBack={onBack} />
      {saved.status === "guest" ? (
        <>
          <p className="text-body text-zinc-700">
            <span className="block">급여명세서는 저장한 계약서와 비교해요.</span>
            <span className="block">로그인하면 저장한 계약서를 불러와요.</span>
          </p>
          <div className="mt-6">
            <LoginButtons next="/check?payslip=1" />
          </div>
          <p className="mt-8 text-body-sm text-zinc-500">
            <span className="block">저장한 계약서가 아직 없다면 계약서부터 점검해 주세요.</span>
            <span className="block">점검은 로그인 없이 돼요.</span>
          </p>
          <button
            type="button"
            onClick={onContract}
            className="inline-flex min-h-11 items-center gap-1 text-body-sm font-semibold text-blue-700 transition-colors hover:text-blue-800"
          >
            근로계약서 점검하기
            <ChevronRight aria-hidden className="size-4 shrink-0" />
          </button>
        </>
      ) : saved.status === "ok" && saved.items.length === 0 ? (
        <>
          <p className="text-body text-zinc-700">먼저 계약서를 점검하고 저장해 주세요.</p>
          <p className="mt-2 text-body-sm text-zinc-500">
            <span className="block">급여명세서는 저장한 계약서와 비교해요.</span>
            <span className="block">점검 결과 화면에서 저장할 수 있어요.</span>
          </p>
          <PrimaryButton arrow className="mt-6" onClick={onContract}>
            근로계약서 점검하기
          </PrimaryButton>
        </>
      ) : saved.status === "loading" ? (
        <p role="status" className="py-12 text-center text-body-sm text-zinc-500">
          불러오고 있어요…
        </p>
      ) : (
        // 이 화면을 보는 사이에 계약서가 생겼을 때(다른 화면에서 저장하고 돌아옴). 다시 누르면 계약서 수에 맞는 곳으로 간다
        <>
          <p className="text-body text-zinc-700">저장한 계약서와 급여명세서를 비교할 수 있어요.</p>
          <PrimaryButton arrow className="mt-6" onClick={onOpen}>
            급여명세서 확인하기
          </PrimaryButton>
        </>
      )}
    </div>
  );
}
