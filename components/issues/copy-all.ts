// 사장님께 말할 것(/issues)의 전체 문장 복사 (F 묶음, docs/plan-copy-all.md 3.4절).
// 보이는 항목의 사장님께 보낼 문장을 가게(계약서)마다 한 글로 잇는다. 화면 코드 없이 계산만 둔다(테스트하기 쉽게).
// 문장 본문은 판정 결과(request)의 것 그대로다. 새로 짓는 말은 첫인사·번호·달 표시·끝인사뿐이다.
import type { Issue } from "./collect";
import { correctionRequest, REQUEST_BREAK_UNSTATED } from "../../rules/correction-requests";

// 문장이 둘 이상일 때 글 맨 앞과 맨 뒤에 한 번씩 붙인다
export const COPY_GREETING = "사장님, 여쭤볼 것이 몇 가지 있어서 정리해서 보내 드려요.";
export const COPY_CLOSING = "감사합니다!";

// 모든 문장이 이 모양으로 시작하고 끝난다(rules/correction-requests.ts, rules/payslip/requests.ts).
// 이어 붙일 때 문장마다 떼서 "사장님, … 감사합니다!"가 되풀이되지 않게 한다. 이 모양이 아니면 떼지 않는다.
const HEAD = "사장님, ";
const TAIL = " 감사합니다!";

// 복사 버튼 하나에 해당하는 글
export type CopyGroup = {
  contractId: string;
  store: string; // 가게 이름(storeNames의 값). 버튼이 가게 이름을 말할 때 쓴다
  text: string; // 복사할 글. 문장이 하나면 그 문장 그대로
  count: number; // 글에 들어간 문장 수(같은 문장을 합친 뒤)
};

export type CopyAll = {
  groups: CopyGroup[]; // 목록에 먼저 나온 가게부터. 문장이 하나도 없는 가게는 넣지 않는다
  skipped: number; // 문장이 없어 빠진 항목 수(받은 항목 가운데)
  named: boolean; // 받은 항목이 두 가게 이상의 것이라 버튼에 가게 이름을 붙여야 하는지
};

type Line = Pick<Issue, "request" | "month" | "payMonth">;

// 문장 맨 앞의 "사장님, "과 맨 뒤의 " 감사합니다!"를 뗀다. 가운데는 한 글자도 바꾸지 않는다
export function stripGreeting(request: string): string {
  let body = request;
  if (body.startsWith(HEAD)) body = body.slice(HEAD.length);
  if (body.endsWith(TAIL)) body = body.slice(0, -TAIL.length);
  return body.trim() ? body : request;
}

// 글자가 똑같은 문장은 먼저 나온 자리에 한 번만 두고, 그 문장이 나온 달을 모은다(날짜 순서)
function merge(items: Line[]): { request: string; months: { label: string; key: string }[] }[] {
  const merged: { request: string; months: { label: string; key: string }[] }[] = [];
  for (const item of items) {
    if (!item.request) continue;
    let entry = merged.find((m) => m.request === item.request);
    if (!entry) {
      entry = { request: item.request, months: [] };
      merged.push(entry);
    }
    if (item.month && !entry.months.some((m) => m.label === item.month)) {
      entry.months.push({ label: item.month, key: item.payMonth ?? item.month });
    }
  }
  for (const m of merged) m.months.sort((a, b) => a.key.localeCompare(b.key));
  return merged;
}

// 한 가게의 문장들을 한 글로 잇는다 (3.4절).
// 문장이 하나면 그 문장 그대로(상세에서 복사한 것과 같은 글), 둘 이상이면 첫인사 + 번호 붙인 문장 + 끝인사.
// 급여명세서 문장이 두 달 이상에서 왔으면 그 문장 앞에 "(11월 급여) "를 붙인다. 같은 문장이 여러 달에 있으면 "(11월·12월 급여) ".
export function joinRequests(items: Line[]): string {
  const merged = merge(items);
  if (merged.length === 0) return "";
  if (merged.length === 1) return merged[0].request;
  const months = new Set(items.flatMap((i) => (i.request && i.month ? [i.month] : [])));
  const lines = merged.map((m, index) => {
    const when = months.size > 1 && m.months.length > 0 ? `(${m.months.map((x) => x.label).join("·")} 급여) ` : "";
    return `${index + 1}. ${when}${stripGreeting(m.request)}`;
  });
  return [COPY_GREETING, ...lines, COPY_CLOSING].join("\n\n");
}

// 휴게시간이 계약서에 안 적혀 있으면 휴게시간 카드(R4)와 필수 기재사항 카드(R5)가 같은 말을 두 번 한다.
// 카드·상세에서는 따로 읽으니 둘 다 두지만(rules/correction-requests.ts), 한 글로 이을 때는 R5 문장에서 휴게시간을 뺀다.
// R5 문장은 빠진 항목(missing)에서 휴게시간만 빼고 지금 규칙의 문장 틀(correctionRequest)로 다시 만든다.
// 휴게시간 하나만 빠졌으면 R5 문장은 글에서 빠진다. 휴게시간 카드 문장이 없으면(휴게시간이 다른 까닭으로 문제일 때) 그대로 둔다.
export const BREAK_ITEM = "휴게시간"; // rules/r5-required-items.ts의 항목 이름. 바뀌면 copy-all.test.ts가 알린다
function dropBreakOverlap(items: Issue[]): Issue[] {
  if (!items.some((i) => i.request === REQUEST_BREAK_UNSTATED)) return items;
  return items.map((i) => {
    if (i.ruleId !== "R5" || !i.request || !i.missing?.includes(BREAK_ITEM)) return i;
    const missing = i.missing.filter((m) => m !== BREAK_ITEM);
    const request = correctionRequest({ id: "R5", status: i.status, title: i.title, summary: i.summary, detail: "", basis: "", missing });
    return { ...i, request };
  });
}

// 보이는 항목(거르기 칩을 거치고 해결한 것을 뺀 것)을 가게마다 나눠 글을 만든다.
// 사장님이 다르니 두 가게의 문장을 한 글에 섞지 않는다. 가게는 계약서로 가른다(같은 이름의 다른 계약서도 따로).
export function copyAll(issues: Issue[], names: Map<string, string>): CopyAll {
  const order: string[] = [];
  const byContract = new Map<string, Issue[]>();
  let skipped = 0;
  for (const issue of issues) {
    if (!issue.request) {
      skipped++;
      continue;
    }
    if (!byContract.has(issue.contractId)) {
      order.push(issue.contractId);
      byContract.set(issue.contractId, []);
    }
    byContract.get(issue.contractId)!.push(issue);
  }
  const groups = order.map((contractId) => {
    const items = dropBreakOverlap(byContract.get(contractId)!);
    return {
      contractId,
      store: names.get(contractId) ?? "저장한 계약서",
      text: joinRequests(items),
      count: merge(items).length,
    };
  });
  return { groups, skipped, named: new Set(issues.map((i) => i.contractId)).size > 1 };
}

// 버튼 이름. 한 가게의 항목만 보이면 "전체 문장 복사하기", 여러 가게면 "카페 봄날 문장 복사하기"
export const copyButtonLabel = (group: Pick<CopyGroup, "store">, named: boolean) =>
  named ? `${group.store} 문장 복사하기` : "전체 문장 복사하기";

// 문장이 없어 글에서 빠진 항목이 있을 때 버튼 아래 한 줄
export const skippedNote = (skipped: number) => `보낼 문장이 없는 항목 ${skipped}개는 빠져 있어요.`;

// 보이는 항목 모두 문장이 없을 때(버튼 없이)
export const NO_REQUESTS = "보낼 문장이 있는 항목이 없어요.";
