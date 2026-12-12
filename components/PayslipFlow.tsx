"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { checkPayslip, extractPayslip } from "@/lib/api-client";
import type { Photo } from "@/lib/image";
import type { PayslipExtraction } from "@/lib/payslip-schema";
import { formatWon } from "@/rules/helpers";
import { PAYSLIP_RULES_VERSION } from "@/rules/payslip/standards";
import { LoginButtons, useAuth } from "./AuthArea";
import { PAYSLIP_STEPS } from "./flow-steps";
import { monthLabel, storeNames } from "./issues/collect";
import { PayslipConfirm } from "./PayslipConfirm";
import { loadPayslipProgress, savePayslipProgress, type PayslipResultState } from "./payslip-progress";
import { clearPayslipProgress } from "./payslip-progress-clear";
import { deletePayslip } from "./payslip-results-api";
import { PayslipResult } from "./PayslipResult";
import { PayslipSaveNote } from "./PayslipSaveNote";
import { RemoveConfirm } from "./RemoveConfirm";
import { getResult, listResults, type SavedSummary } from "./saved-results-api";
import { ScreenHeader, SecondaryButton } from "./ui";
import { UploadScreen, type UploadDoc } from "./UploadScreen";

const PAYSLIP_DOC: UploadDoc = {
  name: "급여명세서",
  workingTitle: "급여명세서를 읽고 있어요",
  steps: [
    { at: 0, text: "사진을 보내고 있어요" },
    { at: 2, text: "명세서의 숫자를 읽고 있어요" },
    { at: 8, text: "받은 돈과 뗀 돈을 정리하고 있어요" },
    { at: 15, text: "거의 다 됐어요" },
  ],
  // 가릴 정보는 위의 빨간 경고 상자에 있으니 도움말에서 다시 적지 않는다(12/11, 글 줄이기)
  tips: [
    ["시급, 근무시간, 항목별 금액, 실지급액(통장에 들어온 돈)이 보여야 해요"],
    ["PDF는 가려진 것만 올려 주세요.", "화면 캡처도 괜찮아요"],
  ],
  maskItems: "주민등록번호와 계좌번호",
};

// 명세서에서 보여야 하는 값(tips의 첫째 줄). 계약서의 임금 형태에 따라 대조에 쓰는 값이 다르다.
const MUST_SHOW = {
  hourly: PAYSLIP_DOC.tips[0][0],
  daily: "일급, 근무일수, 항목별 금액, 실지급액(통장에 들어온 돈)이 보여야 해요",
  monthly: "기본급·수당 같은 항목별 금액, 실지급액(통장에 들어온 돈)이 보여야 해요",
} as const;

type Step = "upload" | "confirm" | "result";
// all: 기준 계약서로 고를 수 있는 내 계약서들(최근에 저장한 것부터). 목록을 불러오지 못했으면 item 하나
type Contract =
  | { status: "loading" }
  | { status: "ok"; item: SavedSummary; all: SavedSummary[] }
  | { status: "error"; message: string };

const WAGE_TYPE: Record<string, string> = { hourly: "시급", daily: "일급", monthly: "월급", other: "급여" };

// 계약서를 불러오는 동안의 화면. 곧 나올 첫 화면(사진 올리기)과 제목·단계 막대를 같게 둔다(막대가 없으면 불러온 뒤 본문이 내려앉는다).
// 제목이 다르면("급여명세서 대조" → "급여명세서 사진 올리기") 다른 화면이 잠깐 떴다가 넘어가는 것처럼 보인다.
// 주소의 id를 읽는 동안(app/my/[id]/payslip/page.tsx의 Suspense)에도 같은 화면을 쓴다.
export function PayslipLoading() {
  return (
    <>
      <ScreenHeader title={`${PAYSLIP_DOC.name} 사진 올리기`} backHref="/my" step={PAYSLIP_STEPS.upload} />
      <p role="status" className="py-12 text-center text-body-sm text-zinc-500">
        불러오고 있어요…
      </p>
    </>
  );
}

// /my/:id/payslip: 저장한 계약서를 기준으로 급여명세서를 대조한다.
// 계약서 점검과 같은 순서다: 사진 올리기 → 읽은 값 확인 → 결과. 사진과 명세서에서 읽은 값은 서버에 저장하지 않는다.
// 대조 결과(읽은 값은 빼고)는 대조할 때 서버가 내 계정에 자동으로 저장하고, 결과 화면에 저장했는지 보여 준다(PayslipSaveNote).
// 새로고침해도 이어 볼 수 있게 읽은 값과 결과(글자만)를 이 탭에 맡겨 둔다. 사진을 다시 올려 AI가 또 읽는 일을 줄인다.
export function PayslipFlow({ contractId }: { contractId: string }) {
  const auth = useAuth();
  const [contract, setContract] = useState<Contract>({ status: "loading" });

  const userId = auth.status === "ready" ? auth.user?.id : undefined;
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    // 홈과 점검 탭은 가장 최근 계약서로 바로 보내므로, 여기서 다른 가게로 바꿀 수 있게 목록도 같이 불러온다
    Promise.all([getResult(contractId), listResults()]).then(([res, list]) => {
      if (!alive) return;
      if (!res.ok) return setContract({ status: "error", message: res.message });
      const item = res.data.item;
      const others = list.ok ? list.data.items.filter((c) => c.id !== item.id) : [];
      setContract({ status: "ok", item, all: [item, ...others] });
    });
    return () => {
      alive = false;
    };
  }, [userId, contractId]);

  if (auth.status === "loading" || (userId && contract.status === "loading")) return <PayslipLoading />;

  if (!userId) {
    return (
      <>
        <ScreenHeader title="급여명세서 확인" backHref="/my" />
        <section className="squircle-3xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
          <p className="text-body text-zinc-700">로그인하면 저장한 계약서를 기준으로 급여명세서를 확인할 수 있어요.</p>
          <div className="mt-4">
            <LoginButtons next="/my" />
          </div>
        </section>
      </>
    );
  }

  if (contract.status !== "ok") {
    return (
      <>
        <ScreenHeader title="급여명세서 확인" backHref="/my" />
        <div className="flex flex-col items-center py-12 text-center">
          <p role="alert" className="text-body text-red-700">
            {contract.status === "error" ? contract.message : "저장한 계약서를 찾지 못했어요."}
          </p>
          <Link
            href="/my"
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl border border-zinc-200 px-4 text-body-sm font-semibold text-zinc-800 active:bg-zinc-50"
          >
            내 계약서로 돌아가기
          </Link>
        </div>
      </>
    );
  }

  return <Steps first={contract.item} all={contract.all} />;
}

// 뒤로: 온 화면(홈, 점검 탭, 내 계약서)으로 돌아간다. 이 화면을 바로 열었으면 내 계약서로
function goBack(router: ReturnType<typeof useRouter>) {
  if (window.history.length > 1) router.back();
  else router.push("/my");
}

// 사진 올리기 → 읽은 값 확인 → 결과. 계약서를 불러온 뒤에만 그려서, 처음부터 브라우저에서만 만들어진다.
// 그래서 맡겨 둔 진행 상태(payslip-progress)를 바로 읽어도 서버가 그린 첫 화면과 어긋나지 않는다.
// first: 주소의 계약서. 계약서가 여럿이면 사진 올리기 화면에서 기준 계약서를 바꿀 수 있다(all).
function Steps({ first, all }: { first: SavedSummary; all: SavedSummary[] }) {
  const router = useRouter();
  const [item, setItem] = useState(first);
  const contractId = item.id;
  // 새로고침으로 돌아왔으면 맡겨 둔 확인 화면·결과 화면부터 이어 간다. 사진은 맡기지 않아서 비어 있다.
  const [saved] = useState(() => loadPayslipProgress(contractId, PAYSLIP_RULES_VERSION));
  const [step, setStep] = useState<Step>(saved?.step ?? "upload");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [payslip, setPayslip] = useState<PayslipExtraction | null>(saved?.payslip ?? null);
  const [result, setResult] = useState<PayslipResultState | null>(saved?.result ?? null);
  // 이 결과 화면에서 저장한 결과를 지웠는지. 지우면 result의 saved를 거두므로(맡겨 둔 값도 따라 바뀐다) 표시는 따로 기억한다
  const [deleted, setDeleted] = useState(false);

  // 처음 뜰 때는 불러오는 화면에서 제자리에서 이어지게 하고, 단계를 옮길 때부터 화면이 올라오는 움직임을 넣는다.
  const [moved, setMoved] = useState(false);

  function go(next: Step) {
    setMoved(true);
    setStep(next);
    window.scrollTo(0, 0);
  }

  // 확인 화면부터는 바뀔 때마다 맡겨 두고, 새 명세서로 다시 시작하면(payslip이 비면) 지운다.
  // 사진을 다시 넣으러 업로드 화면에 가 있는 동안에는 보던 결과 화면으로 이어 간다.
  useEffect(() => {
    const resume = step !== "upload" ? step : result ? "result" : null;
    if (payslip && resume) {
      savePayslipProgress({ step: resume, payslip, result }, contractId);
    } else {
      clearPayslipProgress();
    }
  }, [step, payslip, result, contractId]);

  // 금액을 대조하는 계약(시급·월급·일급)의 형태. 그 밖의 계약과 형태를 모르는 계약은 null
  const kind = item.wage.type === "hourly" || item.wage.type === "daily" || item.wage.type === "monthly" ? item.wage.type : null;
  // 사진 올리기에서 기준 계약서를 바꾼다. 올린 사진은 그대로 두고, 앞 계약서로 읽은 값과 결과는 비운다.
  // 새로고침해도 바꾼 계약서로 이어지게 주소도 바꾼다(기록을 더하지 않아서 뒤로 가기는 그대로 온 화면으로)
  function pickContract(id: string) {
    const next = all.find((c) => c.id === id);
    if (!next || next.id === item.id) return;
    setItem(next);
    setPayslip(null);
    setResult(null);
    setDeleted(false);
    window.history.replaceState(null, "", `/my/${encodeURIComponent(next.id)}/payslip`);
  }

  // 어떤 계약서와 견주는지 화면마다 위에 보여준다
  const contractLine = (
    <p className="mb-4 rounded-xl bg-zinc-100 px-4 py-3 text-body-sm text-zinc-700">
      기준 계약서: <strong className="font-semibold text-zinc-900">{item.workplace ?? "근무 장소 모름"}</strong> · {wageText(item)}
    </p>
  );

  return (
    <div key={step} className={`flex flex-1 flex-col ${moved ? "animate-screen-in" : ""}`}>
      {step === "upload" && (
        <UploadScreen
          step={PAYSLIP_STEPS.upload}
          photos={photos}
          onPhotosChange={setPhotos}
          extract={extractPayslip}
          onExtracted={(data) => {
            setPayslip(data);
            go("confirm");
          }}
          onBack={() => goBack(router)}
          intro={all.length > 1 && <ContractPicker all={all} value={item.id} onChange={pickContract} />}
          doc={kind ? { ...PAYSLIP_DOC, tips: PAYSLIP_DOC.tips.map((tip, i) => (i === 0 ? [MUST_SHOW[kind]] : tip)) } : PAYSLIP_DOC}
        />
      )}
      {step === "confirm" && payslip && (
        <PayslipConfirm
          step={PAYSLIP_STEPS.confirm}
          payslip={payslip}
          contractLine={contractLine}
          // 계약서의 임금 형태에 맞는 칸을 보여 준다. 시급 계약은 명세서에 시급이 없으면 계약서의 시급을 시급 칸에 미리 보여 준다
          contractPay={kind ? { kind, amount: item.wage.amount != null && item.wage.amount > 0 ? item.wage.amount : null } : null}
          onChange={setPayslip}
          check={(p) => checkPayslip(contractId, p)}
          onChecked={(r) => {
            setResult(r);
            setDeleted(false);
            go("result");
          }}
          onBack={() => go("upload")}
        />
      )}
      {step === "result" && result && (
        <PayslipResult
          step={PAYSLIP_STEPS.result}
          result={result}
          contractLine={contractLine}
          onBack={() => go("confirm")}
          note={<PayslipSaveNote saved={result.saved} deleted={deleted} onEditMonth={() => go("confirm")} />}
          actions={
            <>
              <SecondaryButton onClick={() => go("confirm")}>입력한 내용 고치기</SecondaryButton>
              <SecondaryButton
                onClick={() => {
                  for (const p of photos) URL.revokeObjectURL(p.src);
                  setPhotos([]);
                  setPayslip(null);
                  setResult(null);
                  setDeleted(false);
                  go("upload");
                }}
              >
                다른 명세서 확인하기
              </SecondaryButton>
              <Link href="/my" className="flex min-h-11 items-center justify-center text-body-sm text-zinc-600 underline underline-offset-2">
                내 계약서로 돌아가기
              </Link>
            </>
          }
          bottom={
            result.saved?.status === "saved" && (
              <RemoveConfirm
                label="저장한 결과 지우기"
                question={[`저장한 ${monthLabel(result.saved.payMonth)} 계산 결과를 지울까요?`, "사장님께 말할 것에서도 사라져요."]}
                remove={async () => {
                  if (result.saved?.status !== "saved") return null;
                  const res = await deletePayslip(result.saved.id);
                  // 이미 지워졌으면(다른 화면에서 지움) 지운 것과 같다
                  if (!res.ok && res.status !== 404) return res.message;
                  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- 저장 표시를 거둔다(맡겨 둔 값도 effect가 따라 바꾼다)
                  const { saved: _drop, ...rest } = result;
                  setResult(rest);
                  setDeleted(true);
                  return null;
                }}
              />
            )
          }
        />
      )}
    </div>
  );
}

const wageText = (c: SavedSummary) =>
  c.wage.amount != null ? `${WAGE_TYPE[c.wage.type ?? "other"] ?? "급여"} ${formatWon(c.wage.amount)}` : "금액 모름";

// 사진 올리기 위의 기준 계약서 고르기(계약서가 둘 이상일 때만). 다른 화면의 "기준 계약서" 줄과 같은 회색 상자에 ▾를 붙인다.
// 휴대폰 기본 선택 목록(select)을 투명하게 덮는다. 따로 만든 목록보다 손가락·키보드·화면 낭독기에서 그대로 잘 된다.
// 글자 16px는 아이폰에서 눌렀을 때 화면이 확대되지 않게 하려는 것(보이지 않는 select의 글자).
function ContractPicker({ all, value, onChange }: { all: SavedSummary[]; value: string; onChange: (id: string) => void }) {
  const names = storeNames(all);
  const current = all.find((c) => c.id === value) ?? all[0];
  return (
    <label className="relative mb-4 flex">
      <span className="sr-only">급여명세서와 비교할 계약서</span>
      <select
        value={current.id}
        onChange={(e) => onChange(e.target.value)}
        className="peer absolute inset-0 w-full cursor-pointer appearance-none text-[16px] opacity-0"
      >
        {all.map((c) => (
          <option key={c.id} value={c.id}>
            {names.get(c.id)} · {wageText(c)}
          </option>
        ))}
      </select>
      <span
        aria-hidden
        className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-zinc-100 px-4 py-3 text-body-sm text-zinc-700 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600 peer-active:bg-zinc-200"
      >
        <span className="min-w-0 flex-1">
          기준 계약서: <strong className="font-semibold text-zinc-900">{names.get(current.id)}</strong> · {wageText(current)}
        </span>
        <ChevronDown className="size-5 shrink-0 text-zinc-500" />
      </span>
    </label>
  );
}
