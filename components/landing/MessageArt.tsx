import { CopyMessage } from "@/components/ui";
import { correctionRequest } from "@/rules/correction-requests";
import type { RuleResult } from "@/rules/types";
import { Peek } from "./Peek";
import { CARD } from "./styles";

// ③ "사장님께 보낼 문장까지 써 드려요"의 그림: 문장 카드 + 손 흔드는 강아지(hello).
// 문장은 실제 결과에서 수습 기간 급여(R2, 시급 계약)에 나가는 문장을 그대로 가져온다.
const EXAMPLE: RuleResult = { id: "R2", title: "수습 기간 급여", status: "problem", summary: "", detail: "", basis: "" };
const MESSAGE = correctionRequest(EXAMPLE, "hourly") ?? "";

// 강아지 자리
// - 모바일: 카드 왼쪽 위 모서리에 걸친다(카드 뒤, 아래 16px이 가려짐).
// - md부터: 그림 칸 왼쪽에 80px을 비우고(pl-20) 그 자리 아래쪽에 앉힌다. 카드와 겹치는 폭은 16px이고
//   카드 안쪽 여백이 24px이라 복사 버튼 글자에 닿지 않는다.
export function MessageArt() {
  return (
    <div className="relative md:pl-20">
      <Peek
        name="hello"
        side="left"
        imgClassName="w-26 md:w-24"
        sizes="(min-width: 768px) 96px, 104px"
        className="md:absolute md:bottom-0 md:left-0 md:z-20 md:m-0 md:p-0"
      />
      <div className={`relative z-10 squircle-3xl p-6 ${CARD}`}>
        <h3 className="text-headline">사장님께 이렇게 말해 보세요</h3>
        {/* 결과 카드와 같은 문장 상자·복사 버튼(CopyMessage compact)이다. 예시 카드지만 실제로 복사된다 */}
        <div className="mt-3">
          <CopyMessage message={MESSAGE} compact />
        </div>
      </div>
    </div>
  );
}
