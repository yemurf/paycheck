// 사장님께 말할 것 항목의 키. 상세 주소(/issues/[key])이자 "해결됐어요" 요청(POST /api/issues/resolve)이 가리키는 값이다.
// 모양: "{서류 id}-{규칙 id}". 규칙 글자로 서류 종류를 가린다.
//   계약서 점검 항목: "{계약서 id}-R2"  (check_results)
//   급여명세서 항목:  "{대조 결과 id}-P3" (payslip_results)
// 서류 id는 uuid(안에 '-'가 있다)라서 맨 끝의 "-R숫자"·"-P숫자"를 규칙 id로 본다.
// 서버(app/api/issues/resolve)와 화면(components/issues)이 같이 쓴다.
import type { PayslipRuleId } from "../rules/payslip/types";
import type { RuleId, Status } from "../rules/types";

export type IssueKey =
  | { kind: "contract"; docId: string; ruleId: RuleId }
  | { kind: "payslip"; docId: string; ruleId: PayslipRuleId };

const ISSUE_KEY = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-([RP]\d+)$/i;

// 모양이 다르면 null. 규칙 id가 실제로 있는지는 저장한 판정 결과에서 찾아볼 때 가린다.
export function parseIssueKey(key: string): IssueKey | null {
  const m = ISSUE_KEY.exec(key);
  if (!m) return null;
  const docId = m[1].toLowerCase();
  const ruleId = m[2].toUpperCase();
  return ruleId.startsWith("R")
    ? { kind: "contract", docId, ruleId: ruleId as RuleId }
    : { kind: "payslip", docId, ruleId: ruleId as PayslipRuleId };
}

// "해결됐어요" 표시를 바꾼 뒤의 목록(resolved_rules 열에 쓸 값).
// 그 규칙이 판정 결과에 없거나 "문제 없어요"이면 null: 사장님께 말할 것이 아니라서 해결할 것도 없다.
// 같은 요청을 두 번 보내도 결과가 같다(이미 든 규칙은 다시 넣지 않고, 없는 규칙은 빼도 그대로).
export function nextResolved<T extends string>(
  results: readonly { id: string; status: Status }[],
  current: readonly string[] | null | undefined,
  ruleId: T,
  resolved: boolean,
): T[] | null {
  const rule = results.find((r) => r.id === ruleId);
  if (!rule || rule.status === "ok") return null;
  const others = (current ?? []).filter((id) => id !== ruleId) as T[];
  return resolved ? [...others, ruleId] : others;
}
