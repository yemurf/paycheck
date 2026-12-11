import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { CompareArt } from "./CompareArt";
import { Br, FeatureSection, FeatureText } from "./FeatureSection";
import { IssueArt } from "./IssueArt";
import { JudgeArt } from "./JudgeArt";
import { MessageArt } from "./MessageArt";
import { StatsArt } from "./StatsArt";

// 기능 구역 5개. md부터 글·그림을 좌우로 번갈아 놓는다(2·4번째는 그림이 왼쪽).
export function Features() {
  return (
    <div className="flex flex-col gap-16 py-16 md:gap-24 md:py-24">
      <FeatureSection
        title={
          <>
            보기 어려운 계약서,
            <br />
            같이 봐요
          </>
        }
        art={<StatsArt />}
      >
        <FeatureText
          lines={[
            "알바생 2명 중 1명은 주휴수당을 늦게 받거나 덜 받은 적이 있어요.",
            "그냥 넘어간 사람 10명 중 4명은",
            "어떻게 대응해야 할지 몰랐다고 해요.",
          ]}
        />
      </FeatureSection>

      <FeatureSection
        reverse
        title={
          <>
            어디가, 왜 다른지
            <br />
            짚어 줘요
          </>
        }
        art={<IssueArt />}
      >
        <FeatureText
          lines={[
            "금액만 알려주지 않아요.",
            "근로기준법, 최저임금법 기준과 다른 조항을 찾고,",
            "조항마다 근거 조문과 쉬운 설명을 같이 보여줘요.",
          ]}
        />
      </FeatureSection>

      <FeatureSection
        title={
          <>
            사장님께
            <Br /> 보낼 문장까지
            <br />써 드려요
          </>
        }
        art={<MessageArt />}
      >
        <FeatureText
          lines={[
            "문제를 알아도 말 꺼내기가 제일 어렵죠.",
            "부드럽게 물어볼 수 있는 문장을 복사해서 바로 보내요.",
          ]}
        />
      </FeatureSection>

      <FeatureSection
        reverse
        title={
          <>
            판정은 코드가,
            <br />
            설명은 AI가 해요
          </>
        }
        art={<JudgeArt />}
      >
        <FeatureText
          lines={[
            "법 기준에 맞는지는 미리 정해 둔 규칙 코드가 판정해요.",
            "AI는 계약서를 읽고 쉬운 말로 풀어 쓰기만 하고,",
            "판정에 없는 숫자를 말하면 그 설명은 버려요.",
          ]}
        />
        <Link
          href="/legal"
          className="mt-2 inline-flex min-h-11 items-center gap-1 text-headline text-blue-600 transition-colors hover:text-blue-700"
        >
          법적 근거 전체 보기
          <ChevronRight aria-hidden className="size-4 shrink-0" />
        </Link>
      </FeatureSection>

      {/* 급여명세서 대조는 저장한 사람만 쓰는 기능이라 버튼을 넣지 않고 글로만 알린다(DESIGN.md 5장) */}
      <FeatureSection
        title={
          <>
            저장하면
            <br />
            제대로 받았는지 계산해 줘요
          </>
        }
        art={<CompareArt />}
      >
        <FeatureText
          lines={[
            "점검 결과를 저장해 두면, 급여명세서를 받을 때마다",
            "시급, 주휴수당, 뗀 돈(세금, 보험료)까지",
            "계약서대로 받았는지 확인해요.",
          ]}
        />
        <p className="mt-3 text-body-sm text-zinc-500">점검은 로그인 없이, 저장할 때만 로그인해요.</p>
      </FeatureSection>
    </div>
  );
}
