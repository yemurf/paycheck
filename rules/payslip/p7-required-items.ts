import { PAYSLIP_ASK } from "./requests";
import type { PayslipExtraction } from "../../lib/payslip-schema";
import type { WageKind } from "../wage-basis";
import { basePayOf, payKindOf, sum } from "./helpers";
import { PAYSLIP_BASIS } from "./standards";
import type { PayslipCheckInput, PayslipRuleResult } from "./types";

const base = { id: "P7", title: "명세서 필수 기재사항", basis: PAYSLIP_BASIS.P7 } as const;

type Item = { name: string; short: string; present: (p: PayslipExtraction) => boolean };

const hourlyMethod = (p: PayslipExtraction) => p.hourly_wage != null && basePayOf(p).hours != null;

// 계산방법은 금액이 출근일수·시간에 따라 달라질 때만 적는다 (근로기준법 시행령 제27조의2 제5호).
// 시급은 시급과 근무시간, 일급은 일급과 근무일수가 있어야 한다(시급으로 계산한 명세서면 시급과 근무시간도 된다).
// 월급은 정해진 금액이라 계산방법을 요구하지 않는다. 임금 형태를 모르면 예전처럼 시급 기준으로 본다.
const METHOD: Record<WageKind, Item | null> = {
  hourly: { name: "계산방법(시급과 근무시간)", short: "계산방법", present: hourlyMethod },
  daily: {
    name: "계산방법(일급과 근무일수)",
    short: "계산방법",
    present: (p) => (p.daily_wage != null && p.work_days != null) || hourlyMethod(p),
  },
  monthly: null,
};

// 임금명세서에 적어야 하는 항목 (근로기준법 시행령 제27조의2).
// 근로자를 알아볼 수 있는 정보(성명, 생년월일 등)도 필수이지만, 사용자가 개인정보를 가리고 올리므로 점검하지 않는다.
function requiredItems(kind: WageKind | null): Item[] {
  const method = METHOD[kind ?? "hourly"];
  return [
    { name: "임금 지급일", short: "지급일", present: (p) => p.pay_date != null },
    { name: "임금 총액", short: "임금 총액", present: (p) => p.gross_total != null || p.net_pay != null },
    { name: "항목별 금액(기본급, 수당 등)", short: "항목별 금액", present: (p) => p.earnings.length > 0 },
    ...(method ? [method] : []),
    {
      name: "공제 내역(무엇을 얼마나 뗐는지)",
      short: "공제 내역(뗀 돈)",
      // 공제한 금액이 있을 때만 항목별 내역이 필요하다
      present: (p) => {
        const deducted = p.deduction_total ?? (p.gross_total != null && p.net_pay != null ? p.gross_total - p.net_pay : 0);
        return deducted <= 0 || sum(p.deductions.map((d) => d.amount)) > 0;
      },
    },
  ];
}

export function checkPayslipItems({ contract, payslip }: PayslipCheckInput): PayslipRuleResult {
  const kind = payKindOf(contract);
  const items = requiredItems(kind);
  const missing = items.filter((item) => !item.present(payslip)).map((item) => item.name);
  if (missing.length === 0) {
    return {
      ...base,
      status: "ok",
      summary: "명세서에 꼭 들어가야 하는 항목이 모두 있어요.",
      detail: `${items.map((item) => item.short).join(", ")}이 모두 보여요.${
        kind === "monthly" ? " 월급처럼 정해진 금액은 계산방법을 적지 않아도 돼요." : ""
      }`,
      missing,
    };
  }
  return {
    ...base,
    status: "check",
    request: PAYSLIP_ASK.missingItems(items.filter((item) => !item.present(payslip)).map((item) => item.short)),
    summary: `명세서에 ${missing.join(", ")} 항목이 안 보여요.`,
    detail: "임금명세서에는 이 항목들을 적어서 줘야 해요. 사진에서 잘린 부분에 있는지 확인하고, 없다면 사장님께 적어 달라고 요청할 수 있어요.",
    missing,
  };
}
