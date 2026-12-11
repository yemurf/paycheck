import type { ContractExtraction } from "../lib/contract-schema";
import { weeklyWorkMinutes } from "./helpers";
import { checkMinWage, wageTypeUnknown } from "./r1-min-wage";
import { correctionRequest } from "./correction-requests";
import { checkProbation } from "./r2-probation";
import { checkWeeklyHoliday } from "./r3-weekly-holiday";
import { checkBreak } from "./r4-break";
import { checkRequiredItems } from "./r5-required-items";
import { checkMinor } from "./r7-minor";
import type { CheckResult, RuleResult, Status } from "./types";
import { rulesetFor } from "./version";
import { wageKindOf } from "./wage-basis";

export type CheckInput = {
  contract: ContractExtraction; // 사용자가 확인·수정한 값
  weeklyHours?: number | null; // 스케줄이 고정되지 않았을 때 사용자가 입력한 평소 주 근로시간
  minor?: boolean; // 근무 시작일에 만 18세 미만인지 (확인 화면에서 사용자가 답한다)
  today?: Date; // 계약 시작일을 모를 때 기준 연도
};

const STATUS_ORDER: Record<Status, number> = { problem: 0, check: 1, ok: 2 };

export function checkContract({ contract, weeklyHours, minor = false, today = new Date() }: CheckInput): CheckResult {
  const scheduled = contract.schedule_fixed === false ? null : weeklyWorkMinutes(contract.schedule);
  const weeklyMinutes =
    scheduled ?? (weeklyHours != null ? Math.round(weeklyHours * 60) : null);

  // 시급·월급·일급 계약은 금액을 점검한다. 월급·일급은 시간당 금액으로 바꿔서 본다 (rules/wage-basis.ts).
  // 주급·건당 같은 그 밖의 계약은 임금과 무관한 R4, R5만 본다.
  // 급여 형태를 모르면 시급으로 넘겨짚지 않고, 금액 점검을 보류했다는 카드를 하나 보여준다.
  const wageType = contract.wage.type;
  const kind = wageKindOf(contract);
  const results: RuleResult[] =
    kind != null
      ? [
          checkMinWage(contract, today, weeklyMinutes),
          checkProbation(contract, today, weeklyMinutes),
          checkWeeklyHoliday(contract, weeklyMinutes, today),
          checkBreak(contract),
          checkRequiredItems(contract),
        ]
      : [...(wageType == null ? [wageTypeUnknown()] : []), checkBreak(contract), checkRequiredItems(contract)];
  // 18세 미만 기준은 임금 형태와 상관없이 본다
  if (minor) results.push(checkMinor(contract, weeklyMinutes));

  results.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);

  return {
    results: results.map((r) => {
      const request = correctionRequest(r, kind);
      return request ? { ...r, request } : r;
    }),
    notice:
      kind != null
        ? undefined
        : wageType == null
          ? "급여 형태(시급·월급·일급)를 몰라 금액은 점검하지 못했어요. 휴게시간과 필수 기재사항은 확인했어요."
          : "지금은 시급·월급·일급 계약서만 금액을 점검할 수 있어요. 휴게시간과 필수 기재사항은 확인했어요.",
    ruleset: rulesetFor(results.map((r) => r.id)),
  };
}

// 예전에 저장한 판정 결과에 지금 규칙의 사장님께 보낼 문장을 채운다 (D 묶음, docs/plan-sentences.md D-5).
// 저장한 결과는 저장할 때의 것이라, 문장이 생기기 전에 저장한 계약서는 상세를 열어도 문장이 없다.
// 저장한 계약 내용으로 다시 판정해서 id·status·summary가 모두 같은 결과가 있을 때만 그 문장을 가져온다.
// 판정(status·summary·detail·amount)은 절대 바꾸지 않는다. 이미 문장이 있으면 그대로 둔다.
// 최저임금 판정은 오늘 날짜에 따라 달라질 수 있어서(시작일을 모르거나 끝나는 날이 없는 계약), 오늘로 맞지 않으면 저장한 날로 한 번 더 본다.
export function refreshRequests(stored: CheckResult, input: CheckInput, savedAt?: Date): CheckResult {
  if (stored.results.every((r) => r.status === "ok" || r.request)) return stored;
  const days = [input.today ?? new Date(), ...(savedAt && !Number.isNaN(savedAt.getTime()) ? [savedAt] : [])];
  const fresh: RuleResult[][] = [];
  for (const today of days) {
    try {
      fresh.push(checkContract({ ...input, today }).results);
    } catch {
      // 예전 모양으로 저장된 계약 내용이라 다시 판정하지 못하면 저장한 것을 그대로 보여 준다
    }
  }
  const results = stored.results.map((r) => {
    if (r.status === "ok" || r.request) return r;
    for (const list of fresh) {
      const same = list.find((f) => f.id === r.id && f.status === r.status && f.summary === r.summary);
      if (same?.request) return { ...r, request: same.request };
    }
    return r;
  });
  return { ...stored, results };
}

export type { CheckResult, RuleId, RuleResult, Status } from "./types";
export type { Ruleset } from "./version";
