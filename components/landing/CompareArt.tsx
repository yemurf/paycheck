import { minWageFor, WEEKLY_HOLIDAY_MIN_MINUTES } from "@/rules/standards";
import { EXAMPLE_YEAR } from "./IssueArt";
import { Mascot } from "./Mascot";
import { CARD_MATCH } from "./styles";

// ⑤ "저장하면 급여명세서도 대조해요"의 그림: 대조표 + 웃는 강아지(smile).
// 숫자는 예시라서 첫 칸 제목에 "항목 (예시)"를 꼭 둔다. 2026년 최저시급, 주 15시간 근무(주휴 3시간) 기준.
const WAGE = minWageFor(EXAMPLE_YEAR);
const WEEKLY_HOLIDAY_PAY = (WAGE * WEEKLY_HOLIDAY_MIN_MINUTES) / 60 / 5;
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

const ROWS = [
  { item: "시급", value: won(WAGE) },
  { item: "주휴수당", value: `주 ${won(WEEKLY_HOLIDAY_PAY)}` },
];

// 강아지 자리
// - 모바일: 카드 오른쪽 위 모서리에 걸친다(카드 뒤). 표와 떨어져 있어 숫자를 가리지 않는다.
// - md부터: 카드 오른쪽 아래 바깥에 앉힌다. 위치를 카드 아래 끝 기준(top-full)으로 잡아 카드와 겹치는 높이가 32px로 고정되고,
//   카드 아래 안쪽 여백이 48px(md:pb-12)이라 마지막 줄 "주 30,960원"과 16px 떨어진다.
export function CompareArt() {
  return (
    <div className="relative md:mr-10 md:mb-12">
      <div className="relative z-0 -mb-4 flex justify-end px-6 md:absolute md:top-full md:right-0 md:z-20 md:-mt-8 md:mb-0 md:translate-x-10 md:p-0">
        <Mascot name="smile" sizes="112px" className="w-28" />
      </div>
      <div className={`relative z-10 squircle-3xl p-6 md:pb-12 ${CARD_MATCH}`}>
        <table className="w-full text-left text-body-sm tabular-nums">
          <thead>
            <tr className="text-caption text-zinc-500">
              <th scope="col" className="pb-3 font-normal">
                항목 (예시)
              </th>
              <th scope="col" className="pb-3 font-normal">
                계약서
              </th>
              <th scope="col" className="pb-3 font-normal">
                명세서
              </th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.item} className="border-t border-zinc-100">
                <th scope="row" className="py-3 font-semibold">
                  {r.item}
                </th>
                <td className="py-3 text-zinc-700">{r.value}</td>
                <td className="py-3 font-bold text-green-700">{r.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
