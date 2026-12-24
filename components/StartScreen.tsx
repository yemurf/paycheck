"use client";

import { AppLogo } from "./AppLogo";
import { MaskWarning, PrimaryButton } from "./ui";
import { CONTRACT_MASK_ITEMS } from "./UploadScreen";

// 근로계약서 점검의 첫 화면(가리기 안내). 점검 탭의 고르기 화면(CheckChooser)에서 "근로계약서 점검"을 누르거나,
// 랜딩·홈의 "내 계약서 확인하기"로 바로 온다. "내 계약서" 전용이다. 샘플 체험은 랜딩 버튼과 /check/sample로만 들어간다.
// 이 화면이 할 일은 계약서 사진을 준비하게 하고, 무엇을 가려야 하는지 미리 알리는 것이다. 무엇을 점검하는지, 몇 단계인지는 랜딩·홈에 있어서 두지 않는다.
// 체크박스는 두지 않는다: 가리기는 사진을 고르면 열리는 화면에서 하고, 가렸는지는 그 뒤 올리기 화면에서 확인받고(체크해야 분석하기가 켜진다),
// AI가 사진을 읽는다는 것은 분석하기 아래에 알리고, 해외 전송은 거기서 이어지는 개인정보처리방침 4장에 적는다. 12/11 테스트 피드백.
type Props = {
  onStart: () => void;
  onNoContract: () => void;
};

export function StartScreen({ onStart, onNoContract }: Props) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 pt-4">
        {/* 로고를 누르면 홈(/home)으로 간다. 이 화면에는 아직 입력한 것이 없어서 떠나도 잃는 것이 없다 */}
        <AppLogo />

        <h1 className="mt-6 text-title1">
          계약서 사진을
          <br />
          준비해 주세요
        </h1>

        {/* 페이체크가 대신 가려 준다고 오해하지 않게 "직접"을 넣고, 이름표와 목록은 줄을 나눈다 */}
        <MaskWarning className="mt-6" lines={["직접 가려야 할 정보", CONTRACT_MASK_ITEMS]} />
      </div>

      <div className="space-y-3 pt-6 pb-4">
        <PrimaryButton arrow onClick={onStart}>
          내 계약서 확인하기
        </PrimaryButton>
        <button onClick={onNoContract} className="min-h-11 w-full text-body-sm text-zinc-500 underline underline-offset-2">
          계약서를 아직 못 받았어요
        </button>
      </div>
    </div>
  );
}
