import Link from "next/link";
import { minWageFor, PROBATION_MIN_PERCENT } from "@/rules/standards";
import { Peek } from "./Peek";
import { CARD_PROBLEM } from "./styles";

// ② "어디가, 왜 다른지 짚어 줘요"의 그림: 실제 결과 카드(ResultScreen)를 닮은 수습 기간 급여 카드 + 카드 위로 고개 내민 강아지(alert).
// 금액은 2026년 최저시급 예시다: 수습 중 90%만 주면 시간당 10%가 모자란다.
export const EXAMPLE_YEAR = 2026;
const SHORT = Math.round((minWageFor(EXAMPLE_YEAR) * (100 - PROBATION_MIN_PERCENT)) / 100);

export function IssueArt() {
  return (
    <div>
      {/* 모바일·데스크톱 모두 카드 오른쪽 위 모서리에 걸친다. 카드가 강아지 아래를 가린다 */}
      <Peek name="alert" side="right" className="md:pr-12" />
      <div className={`relative z-10 squircle-3xl p-6 ${CARD_PROBLEM}`}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-headline">수습 기간 급여</h3>
          <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-caption font-semibold text-red-700">
            기준과 달라요
          </span>
        </div>
        <p className="mt-2 text-body-sm text-zinc-800">
          계약기간이 1년 미만인데 수습 기간에 급여를 줄여요.
          <br />
          수습 중 최저시급보다 시간당 적은 금액 <strong className="font-bold">{SHORT.toLocaleString("ko-KR")}원</strong>
        </p>
        <p className="mt-3 text-caption text-zinc-500">
          {/* 랜딩 예시 카드는 "근거:" 라벨 없이 조문만 적고, 링크와는 띄어쓰기만 둔다(DESIGN.md 9장). 실제 결과 카드에는 아직 "근거:"가 있다 */}
          최저임금법 제5조 제2항{" "}
          {/* 실제 결과 카드와 같은 주소. 글줄 높이는 그대로 두고 누르는 영역만 위아래로 넓힌다(44px 이상) */}
          <Link
            href="/legal#R2"
            className="relative whitespace-nowrap text-blue-700 underline underline-offset-2 after:absolute after:-inset-x-1 after:-inset-y-4 after:content-['']"
          >
            조문 원문 보기
          </Link>
        </p>
      </div>
    </div>
  );
}
