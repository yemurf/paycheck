import { minWageFor, WEEKLY_HOLIDAY_MIN_MINUTES } from "@/rules/standards";
import { EXAMPLE_YEAR } from "./IssueArt";
import { Mascot } from "./Mascot";
import { CARD } from "./styles";

// ⑤ "저장하면 급여명세서도 대조해요"의 그림: 대조 결과 카드(제목 + 대조표) + 고민하는 강아지(thinking).
// 숫자는 2026년 최저시급, 주 15시간 근무(주휴 3시간) 기준의 예시다. 랜딩의 카드가 모두 예시라서 "(예시)"는 따로 적지 않는다(수습 기간 급여 카드와 같다).
// 한 줄은 같고(시급) 한 줄은 다르게(주휴수당) 둔다. 두 줄 다 같으면 대조가 무엇을 잡아내는지 보이지 않는다.
// 같고 다름은 색만으로 전하지 않는다(DESIGN.md 6장): "결과" 칸에 "맞아요", "−6,192원"을 글씨로 적는다.
// "맞아요"는 실제 대조 결과의 "모든 항목이 계약서와 맞아요"와 같은 말이다.
// 금액은 한 줄에 들어가게 짧게 쓴다: 주휴수당 금액 앞에 "주"를 붙이지 않고, 덜 받은 금액은 마이너스 기호(−, U+2212)로 적는다.
const WAGE = minWageFor(EXAMPLE_YEAR);
const WEEKLY_HOLIDAY_PAY = (WAGE * WEEKLY_HOLIDAY_MIN_MINUTES) / 60 / 5;
// 명세서에 들어온 주휴수당 예시: 주 15시간이 아니라 주 12시간으로 계산해 준 금액(24,768원).
// 차이가 6,192원이라 표의 다른 숫자(시급 10,320원)와 겹치지 않는다.
const PAID_WEEKLY_HOLIDAY_PAY = (WAGE * 12) / 5;
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

const ROWS = [
  { item: "시급", contract: WAGE, payslip: WAGE },
  { item: "주휴수당", contract: WEEKLY_HOLIDAY_PAY, payslip: PAID_WEEKLY_HOLIDAY_PAY },
];

// 강아지 자리
// - 모바일: 카드 오른쪽 위 모서리에 걸친다(카드 뒤). 표와 떨어져 있어 숫자를 가리지 않는다.
// - md부터: 카드 오른쪽 아래 바깥에 앉힌다. 위치를 카드 아래 끝 기준(top-full)으로 잡아 카드와 겹치는 높이가 32px로 고정되고,
//   카드 아래 안쪽 여백이 48px(md:pb-12)이라 마지막 줄의 "−6,192원" 글자와 28px 떨어진다(줄 아래 여백 8px 포함, 768·1280px에서 잼).
//   카드 밖으로 나가는 폭은 lg부터 40px, 그림 칸이 좁은 md~lg(768~1023px)는 24px이다. 칸이 4개라 그만큼 카드를 넓혀야 숫자끼리 붙지 않는다.
export function CompareArt() {
  return (
    <div className="relative md:mr-6 md:mb-12 lg:mr-10">
      <div className="relative z-0 -mb-4 flex justify-end px-6 md:absolute md:top-full md:right-0 md:z-20 md:-mt-8 md:mb-0 md:translate-x-6 md:p-0 lg:translate-x-10">
        <Mascot name="thinking" sizes="112px" className="w-28" />
      </div>
      {/* 위 구역의 수습 기간 급여 카드가 이미 빨간 카드라, 여기는 테두리를 중립으로 두고 줄마다 글씨와 색으로 가른다 */}
      <div className={`relative z-10 squircle-3xl p-6 md:pb-12 ${CARD}`}>
        <h3 className="text-headline">대조 결과</h3>
        <table className="mt-4 w-full text-left text-body-sm tabular-nums">
          <thead>
            {/* 칸 제목도 값과 같은 14px. 표 칸 제목은 보통 12px(DESIGN.md 1장)이지만 랜딩 카드에서는 너무 작아 보였다. 색(zinc-500)과 굵기로 값과 가른다.
                줄 위아래 여백은 8px(py-2). 행간이 1.6이라 12px로 두면 줄 사이가 넉넉해 보였다.
                항목은 왼쪽, 계약서·명세서·결과는 오른쪽 정렬이다(DESIGN.md 8장: 숫자는 오른쪽). 칸 사이 여백은 오른쪽 칸의 왼쪽(pl-2)에 둔다 */}
            <tr className="text-zinc-500">
              <th scope="col" className="pb-2 font-normal whitespace-nowrap">
                항목
              </th>
              <th scope="col" className="pb-2 pl-2 text-right font-normal whitespace-nowrap">
                계약서
              </th>
              <th scope="col" className="pb-2 pl-2 text-right font-normal whitespace-nowrap">
                명세서
              </th>
              <th scope="col" className="pb-2 pl-2 text-right font-normal whitespace-nowrap">
                결과
              </th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.item} className="border-t border-zinc-100">
                <th scope="row" className="py-2 font-semibold whitespace-nowrap">
                  {r.item}
                </th>
                <td className="py-2 pl-2 text-right whitespace-nowrap text-zinc-700">{won(r.contract)}</td>
                <td className="py-2 pl-2 text-right whitespace-nowrap text-zinc-700">{won(r.payslip)}</td>
                {r.payslip < r.contract ? (
                  <td className="py-2 pl-2 text-right font-bold whitespace-nowrap text-red-600">−{won(r.contract - r.payslip)}</td>
                ) : (
                  <td className="py-2 pl-2 text-right font-bold whitespace-nowrap text-green-700">맞아요</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
