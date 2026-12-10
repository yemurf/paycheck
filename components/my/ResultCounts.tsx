import type { SavedSummary } from "@/components/saved-results-api";
import { COUNTS, type CountKey } from "./summary";

// 계약서 점검 결과 개수를 한 줄로: "기준과 달라요 1 · 확인 필요 2 · 문제 없음 4".
// 색만으로 알리지 않게 이름을 함께 적고, 숫자만 상태 색이다(0은 회색). 줄이 바뀌더라도 · 에서만 바뀐다.
// only: 이 상태들만 적는다(마이의 계약서 한 줄은 기준과 달라요, 확인 필요만). 없으면 셋 다.
export function ResultCounts({ counts, only }: { counts: SavedSummary["counts"]; only?: CountKey[] }) {
  const shown = only ? COUNTS.filter((c) => only.includes(c.key)) : COUNTS;
  return (
    <>
      {shown.map((c, i) => {
        const n = counts[c.key];
        return (
          <span key={c.key}>
            {i > 0 && " · "}
            <span className="whitespace-nowrap">
              {c.label} <strong className={`tabular-nums ${n > 0 ? c.tone : "text-zinc-500"}`}>{n}</strong>
            </span>
          </span>
        );
      })}
    </>
  );
}
