"use client";

import { CopyMessage } from "@/components/ui";
import type { Issue } from "./collect";
import { copyAll, copyButtonLabel, NO_REQUESTS, skippedNote } from "./copy-all";

// 사장님께 말할 것 전체(/issues)의 전체 문장 복사 (F 묶음, docs/plan-copy-all.md, DESIGN.md 5장).
// issues: 지금 목록에 보이는 항목(거르기 칩을 거치고 해결한 것을 뺀 것). 보이는 것과 복사되는 것이 같다.
// 글은 화면을 그릴 때 만들어 둔다: 누른 뒤에 무엇을 불러오면 브라우저(특히 아이폰 Safari)가 복사를 막는다.
// 복사할 글 전체를 버튼 위 상자에 그대로 보여 준다(12/11: 버튼만으로는 무엇이 복사되는지 몰랐다).
// 버튼이 하나면 이 화면의 파란 주 버튼, 가게가 여럿이라 버튼이 여럿이면 결과 카드처럼 모두 연한 파랑(44px)이다.
export function CopyAll({ issues, names }: { issues: Issue[]; names: Map<string, string> }) {
  const { groups, skipped, named } = copyAll(issues, names);
  if (issues.length === 0) return null;
  if (groups.length === 0) return <p className="text-center text-body-sm text-zinc-500">{NO_REQUESTS}</p>;

  const many = groups.length > 1;
  return (
    <div>
      {/* 가게가 여럿이면 "글 + 버튼" 묶음 사이를 24px로 벌린다: 12px면 앞 가게의 버튼과 다음 가게의 글이 한 덩어리로 보인다 */}
      <div className="space-y-6">
        {groups.map((group) => (
          // 거르기 칩이 바뀌어도 같은 가게의 버튼은 같은 버튼으로 남게 계약서 id로 구분한다
          <CopyMessage
            key={group.contractId}
            message={group.text}
            label={copyButtonLabel(group, named)}
            compact={many}
          />
        ))}
      </div>
      {skipped > 0 && <p className="mt-2 text-center text-body-sm text-zinc-500">{skippedNote(skipped)}</p>}
    </div>
  );
}
