// 사장님께 말할 것: 저장한 계약서들과 급여명세서 대조 결과들의 판정에서 "기준과 달라요"·"확인이 필요해요" 항목을 모은다.
// 홈(/home)의 세 개 미리보기, 전체 목록(/issues), 항목 상세(/issues/[id])가 같이 쓴다. 화면 코드 없이 계산만 둔다(테스트하기 쉽게).
// 항목의 키 모양은 lib/issue-key.ts가 정한다(서버의 "해결됐어요" API도 같이 쓴다).
import { savedOn } from "../../lib/format";
import type { SavedPayslipSummary } from "../../lib/payslip-results";
import type { SavedIssue, SavedSummary } from "../../lib/saved-results";
import type { PayslipRuleId } from "../../rules/payslip/types";
import type { RuleId, Status } from "../../rules/types";

// 이 계산에 필요한 만큼만 받는다 (SavedSummary·SavedPayslipSummary를 그대로 넘기면 된다)
type Contract = Pick<SavedSummary, "id" | "createdAt" | "workplace" | "issues"> & Partial<Pick<SavedSummary, "resolved">>;
type Payslip = Pick<SavedPayslipSummary, "id" | "contractId" | "createdAt" | "payMonth" | "issues" | "resolved">;

// 사장님께 말할 것 항목 하나 (docs/plan-home.md 6.2). request·month는 /issues의 전체 문장 복사(components/issues/copy-all.ts)가 쓴다.
export type Issue = {
  key: string; // "{계약서 id}-R2" 또는 "{대조 결과 id}-P3". 목록에서 항목을 구분하는 값이자 상세 주소(/issues/[key])
  kind: "contract" | "payslip";
  docId: string; // 계약서 id 또는 대조 결과 id
  contractId: string; // 어느 계약서(가게)의 것인지
  ruleId: RuleId | PayslipRuleId;
  status: SavedIssue["status"];
  title: string;
  summary: string;
  source: string; // 어느 서류에서 나온 항목인지. 예: "근로계약서", "11월 급여명세서", "카페 봄날 11월 급여명세서"
  shortfall?: number; // 급여명세서 항목에서 덜 받은 금액(원)
  resolved: boolean; // "해결됐어요"를 눌렀는지
  request?: string; // 사장님께 보낼 문장(서버 요약에 있을 때만). 계약서는 예전에 저장한 것도 서버가 지금 규칙으로 채운다
  month?: string; // 급여명세서 항목의 일한 달 이름: "11월", 같은 계약서에 달 이름이 둘이면 "2026년 11월" (payslipMonths)
  payMonth?: string; // 급여명세서 항목의 일한 달 "2026-11". 달 이름을 날짜 순서로 늘어놓을 때 쓴다
  missing?: string[]; // 필수 기재사항(R5)에서 빠진 항목. 전체 문장 복사가 휴게시간 카드와 겹치는 말을 뺄 때 쓴다
};

// 저장한 날짜("11월 6일")는 lib/format.ts에 있다. 여기서 가져다 쓰던 화면(components/my)을 위해 그대로 다시 내보낸다
export { savedOn };

// 가게 고르기와 출처 칩에 쓰는 이름. 계약서에 가게 이름이 없으면 저장한 날짜로 대신한다.
// 같은 이름이 둘 이상이면(같은 가게 계약서를 다시 저장했을 때) 저장한 날짜를 붙여 구분한다.
export function storeNames(contracts: Pick<Contract, "id" | "createdAt" | "workplace">[]): Map<string, string> {
  const base = contracts.map((c) => c.workplace?.trim() || null);
  const names = new Map<string, string>();
  contracts.forEach((c, i) => {
    const name = base[i];
    if (!name) names.set(c.id, `${savedOn(c.createdAt)} 저장한 계약서`);
    else if (base.filter((other) => other === name).length > 1) names.set(c.id, `${name} · ${savedOn(c.createdAt)}`);
    else names.set(c.id, name);
  });
  return names;
}

// 일한 달 "2026-11" → "11월". withYear면 "2026년 11월"
export function monthLabel(payMonth: string, withYear = false): string {
  const [year, month] = payMonth.split("-").map(Number);
  return withYear ? `${year}년 ${month}월` : `${month}월`;
}

// 대조 결과마다 부를 달 이름. 같은 계약서에 달 이름이 같은 결과가 둘 이상이면(1년이 넘게 대조했을 때) 연도를 붙인다.
// storeNames가 같은 가게 이름에 날짜를 붙이는 것과 같은 방식이다.
export function payslipMonths(payslips: Pick<Payslip, "id" | "contractId" | "payMonth">[]): Map<string, string> {
  const months = new Map<string, string>();
  for (const p of payslips) {
    const month = p.payMonth.slice(5);
    const twins = payslips.filter((other) => other.contractId === p.contractId && other.payMonth.slice(5) === month);
    months.set(p.id, monthLabel(p.payMonth, twins.length > 1));
  }
  return months;
}

// 급여명세서 항목의 출처. 계약서가 여럿이면 어느 가게 것인지 붙인다: "11월 급여명세서", "카페 봄날 11월 급여명세서".
// 가게 이름이 없는 계약서("11월 6일 저장한 계약서")는 "…의"로 잇는다.
export function payslipSource(month: string, store: { name: string; named: boolean } | null): string {
  if (!store) return `${month} 급여명세서`;
  return store.named ? `${store.name} ${month} 급여명세서` : `${store.name}의 ${month} 급여명세서`;
}

// 모든 서류의 항목을 한 줄로 모은다. 기준과 달라요가 먼저, 그다음 확인이 필요해요.
// 같은 상태 안에서는 최근에 저장한 서류부터(계약서와 대조 결과가 섞여도), 한 서류 안에서는 판정 결과의 순서를 지킨다.
// 계약서가 하나뿐이면 출처는 "근로계약서", "11월 급여명세서"만, 둘 이상이면 어느 가게 것인지 이름을 붙인다.
// 해결한 항목도 resolved: true로 담는다(홈이 "모두 해결했어요"를 가리려고 센다). 목록에는 openIssues로 거른 것만 보여 준다.
// 계약서가 목록에 없는 대조 결과(지워졌거나 최근 50개 밖)는 어느 가게 것인지 알 수 없어 건너뛴다.
export function collectIssues(contracts: Contract[], payslips: Payslip[] = []): Issue[] {
  const names = storeNames(contracts);
  const many = contracts.length > 1;
  const byId = new Map(contracts.map((c) => [c.id, c]));
  const paired = payslips.filter((p) => byId.has(p.contractId));
  const months = payslipMonths(paired);

  const docs: { createdAt: string; issues: Issue[] }[] = [
    ...contracts.map((c) => ({
      createdAt: c.createdAt,
      issues: c.issues.map(
        (issue): Issue => ({
          key: `${c.id}-${issue.ruleId}`,
          kind: "contract",
          docId: c.id,
          contractId: c.id,
          ruleId: issue.ruleId,
          status: issue.status,
          title: issue.title,
          summary: issue.summary,
          source: many ? contractSourceName(c, names) : "근로계약서",
          resolved: c.resolved?.includes(issue.ruleId) ?? false,
          ...(issue.request && { request: issue.request }),
          ...(issue.missing && { missing: issue.missing }),
        }),
      ),
    })),
    ...paired.map((p) => {
      const c = byId.get(p.contractId)!;
      const store = many ? { name: names.get(c.id) ?? "저장한 계약서", named: !!c.workplace?.trim() } : null;
      const month = months.get(p.id) ?? monthLabel(p.payMonth);
      const source = payslipSource(month, store);
      return {
        createdAt: p.createdAt,
        issues: p.issues.map(
          (issue): Issue => ({
            key: `${p.id}-${issue.ruleId}`,
            kind: "payslip",
            docId: p.id,
            contractId: p.contractId,
            ruleId: issue.ruleId,
            status: issue.status,
            title: issue.title,
            summary: issue.summary,
            source,
            ...(issue.shortfall != null && { shortfall: issue.shortfall }),
            resolved: p.resolved.includes(issue.ruleId),
            month,
            payMonth: p.payMonth,
            ...(issue.request && { request: issue.request }),
          }),
        ),
      };
    }),
  ];
  // 정렬은 안정적이라 같은 때에 저장한 서류는 받은 순서(계약서 먼저)를 지킨다
  const all = docs.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).flatMap((d) => d.issues);
  return [...all.filter((i) => i.status === "problem"), ...all.filter((i) => i.status === "check")];
}

function contractSourceName(c: Contract, names: Map<string, string>): string {
  // 가게 이름이 없어 "11월 6일 저장한 계약서"로 부르는 것은 그 말에 이미 '계약서'가 있다
  return c.workplace?.trim() ? `${names.get(c.id)} 근로계약서` : (names.get(c.id) ?? "근로계약서");
}

// 아직 해결하지 않은 항목(목록·홈 미리보기·띠)
export const openIssues = (issues: Issue[]) => issues.filter((i) => !i.resolved);

// 목록 위 띠의 문구와 색. 항목이 없으면 null (띠를 두지 않는다). 해결하지 않은 항목만 넘긴다.
// 빨강은 "기준과 달라요", 노랑은 "직접 확인하세요" (DESIGN.md 4장). 기준과 다른 항목이 하나라도 있으면 빨강이다.
export function issueBanner(issues: Pick<Issue, "status">[]): { tone: "problem" | "check"; text: string } | null {
  const problems = issues.filter((i) => i.status === "problem").length;
  const checks = issues.length - problems;
  if (problems > 0 && checks > 0) return { tone: "problem", text: `기준과 다른 내용 ${problems}개, 확인할 내용 ${checks}개를 찾았어요` };
  if (problems > 0) return { tone: "problem", text: `기준과 다른 내용 ${problems}개를 찾았어요` };
  if (checks > 0) return { tone: "check", text: `확인이 필요한 내용 ${checks}개가 있어요` };
  return null;
}

// 홈 인사말의 "12월 급여명세서 받았나요?"에 쓰는 이번 달 (한국 시간)
export const payMonth = (now: Date) =>
  Number(new Intl.DateTimeFormat("en-US", { month: "numeric", timeZone: "Asia/Seoul" }).format(now));

// 항목 상세 주소. key가 "{서류 id}-{규칙 id}"라서 주소에서 둘을 다시 나눌 수 있다(lib/issue-key.ts의 parseIssueKey).
export const issueHref = (key: string) => `/issues/${key}`;

// 저장한 판정 결과에서 상세로 보여 줄 항목을 찾는다. 계약서 점검 결과와 급여명세서 대조 결과 모두 받는다.
// "문제 없어요"는 사장님께 말할 것이 아니라서 없는 것으로 본다(계약 내용을 고쳐서 다시 판정했더니 문제가 없어진 경우).
export function findIssue<R extends { id: string; status: Status }>(
  results: R[],
  ruleId: string,
): (R & { status: SavedIssue["status"] }) | null {
  const found = results.find((r) => r.id === ruleId);
  return found && found.status !== "ok" ? (found as R & { status: SavedIssue["status"] }) : null;
}

// 상세의 출처 칩. 상세는 서류 하나만 불러와서 몇 개를 저장했는지 모르므로, 목록과 달리 늘 어느 계약서인지 적는다.
export function contractSource(c: Pick<SavedSummary, "createdAt" | "workplace">): string {
  const name = c.workplace?.trim();
  return name ? `${name} 근로계약서` : `${savedOn(c.createdAt)} 저장한 계약서`;
}

// 급여명세서 항목 상세의 출처 칩: "카페 봄날 11월 급여명세서". 가게 이름이 없으면 "11월 급여명세서"
export function payslipDetailSource(workplace: string | null, payMonth: string): string {
  const name = workplace?.trim();
  return name ? `${name} ${monthLabel(payMonth)} 급여명세서` : `${monthLabel(payMonth)} 급여명세서`;
}

// 근거 문장 "근로기준법 제55조 제1항: 1주에 …"를 조문과 설명으로 나눈다. 상세의 기준 상자는 설명을 먼저, 조문을 작게 적는다.
// 콜론이 없으면 나누지 않고 통째로 설명으로 둔다.
export function splitBasis(basis: string): { law: string | null; text: string } {
  const at = basis.indexOf(": ");
  if (at <= 0) return { law: null, text: basis };
  return { law: basis.slice(0, at), text: basis.slice(at + 2) };
}
