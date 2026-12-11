// 내 계약서 화면(/my/:id)에 보여줄 "급여명세서 대조 기준". 화면과 떼어 두어 DB·브라우저 없이 테스트한다.
// 급여명세서 대조(rules/payslip)는 시급·월급·일급 계약의 금액을 대조한다. 그 밖의 계약은 합계, 공제, 필수 기재사항만 본다.
// 그래서 금액을 대조하지 못하는 계약이면 명세서를 올리기 전에 그 화면의 카드에서 미리 알린다.
// 테스트(vitest)에는 "@/" 경로 별칭이 없어서, 실행되는 import는 상대 경로로 쓴다.
import type { SavedSummary } from "../lib/saved-results";
import { formatDuration, formatPercent, formatWon } from "../rules/helpers";

export type MatchTerms = {
  title: string;
  rows: { label: string; value: string }[];
  notes: string[]; // 금액을 대조하지 못하는 계약일 때의 안내. 문장마다 줄을 바꿔 보여주려고 문장 단위로 나눈다
};

const WAGE_TYPE = { hourly: "시급", daily: "일급", monthly: "월급", other: "급여" } as const;

const HOLIDAY_PAY = { separate: "따로 지급", included: "포함", none: "지급 안 함" } as const;

function probationText(p: SavedSummary["probation"]): string {
  const months = p.months != null ? `${p.months}개월` : null;
  const rate = p.wage_rate == null ? "급여 비율 모름" : p.wage_rate >= 1 ? "급여 그대로" : `급여 ${formatPercent(p.wage_rate)}`;
  return months ? `${months} · ${rate}` : rate;
}

// 주휴수당 줄. 월급은 계약서에 따로 적지 않아도 주휴수당이 들어 있는 금액으로 보고 대조한다 (rules/payslip/p3-weekly-holiday.ts).
function holidayPayText(kind: string, pay: SavedSummary["wage"]["weekly_holiday_pay"], monthly: boolean): string {
  if (pay === "included") return `${kind}에 ${HOLIDAY_PAY.included}`;
  if (pay) return HOLIDAY_PAY[pay];
  return monthly ? "월급에 포함으로 계산" : "계약서에 언급 없음";
}

export function matchTerms(item: Pick<SavedSummary, "wage" | "weeklyMinutes" | "probation">): MatchTerms {
  const { wage } = item;
  const amount = wage.amount != null ? formatWon(wage.amount) : "모름";

  if (wage.type == null || wage.type === "other") {
    const why = wage.type == null ? "급여 형태를 몰라서" : "시급·월급·일급 계약이 아니라서";
    return {
      title: "계약 내용",
      rows: [{ label: "급여", value: amount }],
      // 둘째 문장에는 "시급·월급·일급"을 다시 쓰지 않는다. 좁은 카드에서 가운뎃점 뒤에서 줄이 바뀐다
      notes: [`${why} 합계, 공제, 필수 기재사항만 확인해요.`, "계약한 금액대로 받았는지는 확인하지 못해요."],
    };
  }

  const kind = WAGE_TYPE[wage.type];
  const rows = [
    { label: kind, value: amount },
    { label: "주 근로시간", value: item.weeklyMinutes != null ? formatDuration(item.weeklyMinutes) : "모름" },
    { label: "주휴수당", value: holidayPayText(kind, wage.weekly_holiday_pay, wage.type === "monthly") },
  ];
  if (item.probation.exists === true) rows.push({ label: "수습", value: probationText(item.probation) });
  return { title: "이 조건대로 받았는지 확인해요", rows, notes: [] };
}
