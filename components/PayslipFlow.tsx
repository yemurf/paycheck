"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { checkPayslip, extractPayslip } from "@/lib/api-client";
import type { Photo } from "@/lib/image";
import type { PayslipExtraction } from "@/lib/payslip-schema";
import { formatWon } from "@/rules/helpers";
import type { PayslipCheckResult } from "@/rules/payslip";
import { KakaoLoginButton, useAuth } from "./AuthArea";
import { PayslipConfirm } from "./PayslipConfirm";
import { PayslipResult } from "./PayslipResult";
import { getResult, type SavedSummary } from "./saved-results-api";
import { ScreenHeader } from "./ui";
import { UploadScreen, type UploadDoc } from "./UploadScreen";

const PAYSLIP_DOC: UploadDoc = {
  name: "급여명세서",
  workingTitle: "급여명세서를 읽고 있어요",
  steps: [
    { at: 0, text: "사진을 보내고 있어요" },
    { at: 2, text: "명세서의 숫자를 읽고 있어요" },
    { at: 8, text: "지급 항목과 공제 항목을 정리하고 있어요" },
    { at: 15, text: "거의 다 됐어요" },
  ],
  tips: [
    "명세서 전체가 나오게 올려 주세요. 화면을 캡처한 사진도 괜찮아요",
    "시급, 근무시간, 항목별 금액, 실지급액이 보여야 해요",
    "PDF는 주민등록번호와 계좌번호가 가려진 것만 올려 주세요",
  ],
};

type Step = "upload" | "confirm" | "result";
type Contract = { status: "loading" } | { status: "ok"; item: SavedSummary } | { status: "error"; message: string };

const WAGE_TYPE: Record<string, string> = { hourly: "시급", daily: "일급", monthly: "월급", other: "급여" };

// /my/:id/payslip: 저장한 계약서를 기준으로 급여명세서를 대조한다.
// 계약서 점검과 같은 순서다: 사진 올리기 → 읽은 값 확인 → 결과. 명세서 값과 결과는 서버에 저장하지 않는다.
export function PayslipFlow({ contractId }: { contractId: string }) {
  const auth = useAuth();
  const router = useRouter();
  const [contract, setContract] = useState<Contract>({ status: "loading" });
  const [step, setStep] = useState<Step>("upload");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [payslip, setPayslip] = useState<PayslipExtraction | null>(null);
  const [result, setResult] = useState<PayslipCheckResult | null>(null);

  const userId = auth.status === "ready" ? auth.user?.id : undefined;
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    getResult(contractId).then((res) => {
      if (!alive) return;
      setContract(res.ok ? { status: "ok", item: res.data.item } : { status: "error", message: res.message });
    });
    return () => {
      alive = false;
    };
  }, [userId, contractId]);

  function go(next: Step) {
    setStep(next);
    window.scrollTo(0, 0);
  }

  if (auth.status === "loading" || (userId && contract.status === "loading")) {
    return (
      <>
        <ScreenHeader title="급여명세서 대조" backHref="/my" />
        <p role="status" className="py-12 text-center text-body-sm text-zinc-500">
          불러오고 있어요…
        </p>
      </>
    );
  }

  if (!userId) {
    return (
      <>
        <ScreenHeader title="급여명세서 대조" backHref="/my" />
        <section className="squircle-3xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
          <p className="text-body text-zinc-700">로그인하면 저장한 계약서를 기준으로 급여명세서를 대조할 수 있어요.</p>
          <div className="mt-4">
            <KakaoLoginButton next="/my" />
          </div>
        </section>
      </>
    );
  }

  if (contract.status !== "ok") {
    return (
      <>
        <ScreenHeader title="급여명세서 대조" backHref="/my" />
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

  const { item } = contract;
  const wage =
    item.wage.amount != null ? `${WAGE_TYPE[item.wage.type ?? "other"] ?? "급여"} ${formatWon(item.wage.amount)}` : "금액 모름";
  // 어떤 계약서와 견주는지 화면마다 위에 보여준다
  const contractLine = (
    <p className="mb-4 rounded-xl bg-zinc-100 px-4 py-3 text-body-sm text-zinc-700">
      기준 계약서: <strong className="font-semibold text-zinc-900">{item.workplace ?? "근무 장소 모름"}</strong> · {wage}
    </p>
  );

  return (
    <div key={step} className="flex flex-1 animate-screen-in flex-col">
      {step === "upload" && (
        <UploadScreen
          photos={photos}
          onPhotosChange={setPhotos}
          extract={extractPayslip}
          onExtracted={(data) => {
            setPayslip(data);
            go("confirm");
          }}
          onBack={() => router.push("/my")}
          doc={PAYSLIP_DOC}
        />
      )}
      {step === "confirm" && payslip && (
        <PayslipConfirm
          payslip={payslip}
          contractLine={contractLine}
          onChange={setPayslip}
          check={(p) => checkPayslip(contractId, p)}
          onChecked={(r) => {
            setResult(r);
            go("result");
          }}
          onBack={() => go("upload")}
        />
      )}
      {step === "result" && result && (
        <PayslipResult
          result={result}
          contractLine={contractLine}
          onEdit={() => go("confirm")}
          onRestart={() => {
            for (const p of photos) URL.revokeObjectURL(p.src);
            setPhotos([]);
            setPayslip(null);
            setResult(null);
            go("upload");
          }}
        />
      )}
    </div>
  );
}
