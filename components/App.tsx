"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { extractContract } from "@/lib/api-client";
import type { ContractExtraction } from "@/lib/contract-schema";
import { loadSamplePhotos, type Photo } from "@/lib/image";
import type { SampleId } from "@/lib/samples";
import type { CheckResult } from "@/rules";
import { RULES_VERSION } from "@/rules/version";
import { LoginNotice } from "./AuthArea";
import { CheckChooser } from "./CheckChooser";
import { ConfirmScreen, type ConfirmState } from "./ConfirmScreen";
import { CONTRACT_STEPS } from "./flow-steps";
import { isMaskEditorOpen } from "./MaskEditor";
import { NoContractScreen } from "./NoContractScreen";
import {
  clearProgress,
  freshCountNow,
  freshOpeningNow,
  loadProgress,
  saveProgress,
  startFreshIfAsked,
  startFreshOnArrival,
  subscribeFresh,
  type FreshOpening,
} from "./progress-store";
import { ResultScreen } from "./ResultScreen";
import type { SaveInput } from "./saved-results-api";
import { StartScreen } from "./StartScreen";
import { TabBar } from "./TabBar";
import { TAB_SCREEN_BOTTOM } from "./TabScreen";
import { UploadScreen } from "./UploadScreen";
import { usePhotos } from "./use-photos";

// choose: 점검 탭 첫 화면(근로계약서 점검 / 급여명세서 확인 고르기). payslip: 급여명세서 확인을 눌렀는데 바로 갈 수 없을 때의 안내(로그인, 먼저 점검).
// start: 근로계약서 점검 첫 화면(가리기 안내). 그 뒤는 사진 올리기 → 확인 → 결과.
type Step = "choose" | "payslip" | "start" | "no-contract" | "upload" | "confirm" | "result";

const noSubscribe = () => () => {};

// 새로고침해도 확인 화면·결과 화면을 이어 볼 수 있게, 글자(읽은 내용·결과)만 이 탭에 맡겨 둔다 (progress-store).
// 맡겨 둔 값은 브라우저에만 있어서, 서버가 그린 첫 화면과 어긋나지 않게 두 번에 나눠 그린다:
// 서버와 같은 첫 화면을 먼저 그리고(inBrowser=false), 곧바로 맡겨 둔 값을 읽어 다시 그린다(key가 바뀌어 Flow를 새로 만든다).
export function App({ startWithSample = false }: { startWithSample?: boolean }) {
  const inBrowser = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  // 점검 탭이나 "내 계약서" 버튼으로 새 점검을 시작하면(startFresh) 횟수가 올라 Flow를 새로 만든다.
  // 다른 화면에 다녀와도 이 화면의 상태는 남아 있어서(cacheComponents), 이렇게 하지 않으면 이전 확인·결과 화면이 그대로 보인다.
  const fresh = useSyncExternalStore(subscribeFresh, freshCountNow, () => 0);
  // 새 점검을 어느 화면부터 열지: 점검 탭은 고르기, "내 계약서 확인하기" 버튼은 근로계약서 점검 첫 화면(progress-store)
  const opening = useSyncExternalStore(subscribeFresh, freshOpeningNow, (): FreshOpening => "choose");
  // 샘플 결과의 "내 계약서 확인하기"로 넘어왔으면, 이 화면이 보이는 순간(그리기 전에) 새 점검을 시작한다(startFreshOnArrival).
  // 처음 열릴 때뿐 아니라 숨어 있다가 다시 보일 때도 돈다.
  useLayoutEffect(() => {
    if (!startWithSample) startFreshIfAsked();
  }, [startWithSample]);
  return (
    <>
      {/* 급여명세서 안내 화면에서 로그인을 취소·실패하고 돌아왔을 때의 안내. Flow는 처음에 두 번 만들어져서(위 설명) 그 밖에 둔다 */}
      {!startWithSample && <LoginNotice />}
      <Flow
        key={`${inBrowser ? "browser" : "server"}-${fresh}`}
        startWithSample={startWithSample}
        canResume={inBrowser}
        epoch={fresh}
        // 샘플 체험에는 고르기 화면이 없다
        opening={startWithSample ? "contract" : opening}
      />
    </>
  );
}

// 상태는 이 컴포넌트 메모리에 둔다. 에러가 나도 입력값과 사진은 남는다 (PRD 7장).
// canResume: 맡겨 둔 진행 상태를 읽고 써도 되는지. 서버와 같은 첫 화면을 그리는 동안에는 false.
// epoch: 이 흐름을 만들 때의 새 점검 횟수(freshCountNow). 그 뒤 새 점검이 시작됐으면 이 흐름은 곧 버려질 이전 점검이다.
// opening: 새 점검의 첫 화면. "choose"면 고르기부터, "contract"면 근로계약서 점검 첫 화면부터.
function Flow({
  startWithSample,
  canResume,
  epoch,
  opening,
}: {
  startWithSample: boolean;
  canResume: boolean;
  epoch: number;
  opening: FreshOpening;
}) {
  // 새로고침으로 돌아왔으면 맡겨 둔 확인 화면·결과 화면부터 이어 간다. 사진은 맡기지 않아서 비어 있다.
  const [saved] = useState(() => (canResume ? loadProgress(startWithSample, RULES_VERSION) : null));
  // 샘플 체험 주소(/check/sample)로 들어오면 바로 샘플 고르기(업로드 화면)부터. 아무것도 고르지 않은 채로 시작한다
  const [step, setStep] = useState<Step>(
    saved?.step ?? (startWithSample ? "upload" : opening === "choose" ? "choose" : "start"),
  );
  const router = useRouter();
  const [photos, setPhotos] = usePhotos();
  const [confirm, setConfirm] = useState<ConfirmState | null>(saved?.confirm ?? null);
  const [result, setResult] = useState<CheckResult | null>(saved?.result ?? null);
  const [checkedInput, setCheckedInput] = useState<SaveInput | null>(saved?.checkedInput ?? null); // 이 결과를 낸 입력값 (저장용)
  const [isSample, setIsSample] = useState(saved?.sample ?? startWithSample);
  const [sampleId, setSampleId] = useState<SampleId | null>(null); // 샘플 체험 중에 고른 샘플. 아직 안 골랐으면 null
  // 사진 올리기 화면에 결과 화면에서 왔는지(결과 카드의 "사진 추가", 다른 샘플 보기). 그때만 ‹ 가 보던 결과로 돌아간다
  const [uploadFromResult, setUploadFromResult] = useState(false);

  function go(next: Step) {
    if (next === "upload") setUploadFromResult(stepRef.current === "result");
    setStep(next);
    window.scrollTo(0, 0);
  }

  // 확인 화면부터는 바뀔 때마다 맡겨 두고, 새 계약서로 다시 시작하면(confirm이 비면) 지운다.
  // 사진을 더 넣으러 업로드 화면에 가 있는 동안에는 보던 결과 화면으로 이어 간다.
  useEffect(() => {
    if (!canResume) return; // 서버와 같은 첫 화면을 그리는 동안에는 맡겨 둔 값을 건드리지 않는다
    // 숨어 있던 이전 점검이 다시 보이는 순간에도 이 effect가 한 번 돈다(새 흐름으로 바뀌기 직전). 그때 이전 내용을 다시 맡기지 않는다
    if (epoch !== freshCountNow()) return;
    const resume = step === "confirm" || step === "result" ? step : result ? "result" : null;
    if (confirm && resume) {
      saveProgress({ step: resume, sample: isSample, confirm, result, checkedInput }, startWithSample);
    } else {
      clearProgress();
    }
  }, [canResume, epoch, step, confirm, result, checkedInput, isSample, startWithSample]);

  // 각 화면의 ‹ 버튼이 가는 곳. 폰의 뒤로가기도 똑같이 움직인다. null이면 앱을 떠난다.
  const backTarget: Record<Step, Step | null> = {
    choose: null,
    payslip: "choose",
    // 고르기를 거쳐 왔으면 고르기로 돌아간다. "내 계약서 확인하기"로 바로 왔으면(고르기를 건너뜀) 앱을 떠난다
    start: opening === "choose" ? "choose" : null,
    "no-contract": "start",
    // 결과 화면에서 사진을 더 넣으러(다른 샘플을 고르러) 왔으면 보던 결과로 돌아간다.
    // 결과 → 확인 → 올리기로 거꾸로 왔으면 더 뒤로 간다. 결과가 있다고 결과로 보내면 결과 → 확인 → 올리기 → 결과로 끝없이 돈다.
    // 샘플 체험(/check/sample, 랜딩·홈에서 온다)이면 첫 화면(동의·로그인)을 거치지 않고 앱을 떠난다
    upload: uploadFromResult && result ? "result" : startWithSample && isSample ? null : "start",
    confirm: "upload",
    result: "confirm",
  };

  // 화면 전환은 주소를 바꾸지 않으므로, 폰 뒤로가기를 누르면 앱이 통째로 닫혀 입력이 사라진다.
  // 기록을 하나 끼워 두고, 뒤로가기가 그 기록을 지우면 ‹ 버튼처럼 이전 화면으로 보낸 뒤 다시 끼운다.
  const stepRef = useRef(step);
  const backRef = useRef(backTarget[step]);
  useEffect(() => {
    stepRef.current = step;
    backRef.current = backTarget[step];
  });
  useEffect(() => {
    history.pushState({ paycheck: true }, "");
    function onPopState() {
      if (isMaskEditorOpen()) return; // 사진 가리기 화면이 끼운 기록이다. 그 화면만 닫히고 사진 올리기에 남는다
      const target = backRef.current;
      if (target == null) {
        history.back(); // 시작 화면에서는 그대로 나간다
        return;
      }
      go(target);
      history.pushState({ paycheck: true }, "");
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // 앱을 떠나 들어온 화면(랜딩이나 홈)으로 돌아간다. 폰 뒤로가기와 같다: 끼워 둔 기록을 지우면 onPopState가 한 번 더 뒤로 간다.
  // 주소를 직접 열어서 돌아갈 화면이 없으면(기록이 이 화면과 끼워 둔 것뿐) 랜딩으로 간다
  function leave() {
    if (window.history.length > 2) window.history.back();
    else router.push("/");
  }

  function onExtracted(contract: ContractExtraction) {
    // 분석 중에 뒤로가기로 업로드 화면을 떠났으면 결과로 끌고 가지 않는다
    if (stepRef.current !== "upload") return;
    // 샘플 계약서의 근로자는 사용자 본인이 아니니 나이는 18세 이상으로 미리 골라 둔다 (바꿔 볼 수는 있다)
    setConfirm({ contract, weeklyHours: "", wageConfirmed: false, minor: isSample ? false : null });
    go("confirm");
  }

  function reset(nextPhotos: Photo[], sample: boolean) {
    photos.forEach((p) => URL.revokeObjectURL(p.src));
    setPhotos(nextPhotos);
    setIsSample(sample);
    setConfirm(null);
    setResult(null);
    setCheckedInput(null);
  }

  // 다른 계약서 확인하기. 샘플 체험 뒤라면 내 계약서는 가리기 안내부터 봐야 하니 첫 화면으로 보낸다
  function restart() {
    if (isSample) {
      // 샘플 체험 주소에서 왔으면 /check로 옮겨 간다 (새로고침해도 샘플이 다시 뜨지 않게).
      // 내 계약서를 확인하려는 것이 분명하니 고르기를 건너뛰고 첫 화면(가리기 안내)부터 연다. 이 화면이 잠깐 새로 그려지지 않게 도착해서 시작한다
      if (startWithSample) {
        startFreshOnArrival("contract");
        router.push("/check");
        return;
      }
      reset([], false);
      go("start");
      return;
    }
    reset([], false);
    go("upload");
  }

  function startOwn() {
    if (isSample) reset([], false); // 샘플 체험 뒤에 내 계약서로 시작하면 샘플을 비운다
    go("upload");
  }

  // 샘플 고르기. 고르면 그 샘플 사진을 올리고, 고른 것을 다시 누르면(null) 비운다
  async function pickSample(id: SampleId | null) {
    if (id == null) {
      reset([], true);
      setSampleId(null);
      return;
    }
    setSampleId(id);
    try {
      reset(await loadSamplePhotos(id), true);
    } catch (e) {
      console.error("sample load failed", e);
      setSampleId(null);
    }
  }

  // 하단 탭은 아직 입력한 것이 없는 두 화면에 둔다: 고르기와 근로계약서 점검 첫 화면(가리기 안내).
  // 사진 올리기부터는 숨긴다(탭을 잘못 눌러 입력하던 내용을 잃지 않게). ‹ 뒤로 버튼이 있는 화면(안내, 계약서를 못 받았어요)에도 두지 않는다.
  const tabbed = step === "choose" || step === "start";
  // 고르기와 급여명세서 안내는 한 컴포넌트(CheckChooser)가 그린다. 둘 사이를 오가도 저장한 계약서 목록을 다시 불러오지 않게 key를 같게 둔다
  const choosing = step === "choose" || step === "payslip";

  return (
    <main
      className={`mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-6 ${
        tabbed ? TAB_SCREEN_BOTTOM : "pb-[max(1rem,env(safe-area-inset-bottom))]"
      }`}
    >
      {/* key가 바뀌면 화면이 새로 그려지면서 들어오는 애니메이션이 한 번 돈다. 고르기·안내는 CheckChooser가 직접 돌린다 */}
      <div key={choosing ? "choosing" : step} className={`flex flex-1 flex-col ${choosing ? "" : "animate-screen-in"}`}>
        {(step === "choose" || step === "payslip") && (
          <CheckChooser
            view={step}
            onContract={() => go("start")}
            onPayslipGate={() => go("payslip")}
            onBack={() => go("choose")}
          />
        )}
        {step === "start" && (
          <StartScreen onStart={startOwn} onNoContract={() => go("no-contract")} />
        )}
        {step === "no-contract" && <NoContractScreen onBack={() => go("start")} />}
        {step === "upload" && (
          <UploadScreen
            step={CONTRACT_STEPS.upload}
            photos={photos}
            isSample={isSample}
            sampleId={sampleId}
            onPickSample={pickSample}
            onPhotosChange={setPhotos}
            extract={(list) => extractContract(list, isSample)}
            onExtracted={onExtracted}
            onBack={() => {
              const target = backTarget.upload;
              if (target) go(target);
              else leave();
            }}
          />
        )}
        {step === "confirm" && confirm && (
          <ConfirmScreen
            step={CONTRACT_STEPS.confirm}
            state={confirm}
            onChange={setConfirm}
            isSample={isSample}
            onChecked={(r, input) => {
              setResult(r);
              setCheckedInput(input);
              go("result");
            }}
            onBack={() => go("upload")}
          />
        )}
        {step === "result" && result && (
          <ResultScreen
            step={CONTRACT_STEPS.result}
            result={result}
            saveInput={isSample ? null : checkedInput /* 샘플 계약서는 저장할 이유가 없으니 저장 카드 대신 내 계약서 안내 카드를 띄운다 */}
            // 새로고침으로 이어 온 경우에는 사진이 없다(photos가 비어 있다). 그때 한 장만 더 넣으면 그 장만 분석되니 버튼을 숨긴다
            canAddPhoto={!isSample && photos.length === 1}
            onAddPhoto={() => go("upload")}
            onEdit={() => go("confirm")}
            onRestart={restart}
            // 샘플은 내 계약서가 아니라 고칠 이유가 없으니, 그 자리에서 다른 샘플을 고르게 한다
            onOtherSample={isSample ? () => go("upload") : undefined}
          />
        )}
      </div>
      {tabbed && <TabBar active="check" />}
    </main>
  );
}
