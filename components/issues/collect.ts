// 사장님께 말할 것: 저장한 계약서들의 판정 결과에서 "기준과 달라요"·"확인이 필요해요" 항목을 모은다.
// 홈(/home)의 세 개 미리보기와 전체 목록(/issues)이 같이 쓴다. 화면 코드 없이 계산만 둔다(테스트하기 쉽게).
// 급여명세서 항목은 대조 결과를 저장하기 시작하면(docs/plan-home.md 6단계) 여기에 더한다.
import type { SavedIssue, SavedSummary } from "../../lib/saved-results";

// 이 계산에 필요한 만큼만 받는다 (SavedSummary를 그대로 넘기면 된다)
type Contract = Pick<SavedSummary, "id" | "createdAt" | "workplace" | "issues">;

export type Issue = SavedIssue & {
  key: string; // 목록에서 항목을 구분하는 값: 계약서 id + 규칙 id
  contractId: string;
  source: string; // 어느 서류에서 나온 항목인지. 예: "근로계약서", "카페 봄날 근로계약서"
};

// 저장한 날짜는 한국 시간으로 "11월 6일"
export const savedOn = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" }).format(new Date(iso));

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

// 모든 계약서의 항목을 한 줄로 모은다. 기준과 달라요가 먼저, 그다음 확인이 필요해요.
// 같은 상태 안에서는 받은 순서(최근에 저장한 계약서부터)와 판정 결과의 순서를 지킨다.
// 계약서가 하나뿐이면 출처는 "근로계약서"만, 둘 이상이면 어느 가게 것인지 이름을 붙인다.
export function collectIssues(contracts: Contract[]): Issue[] {
  const names = storeNames(contracts);
  const all = contracts.flatMap((c) =>
    c.issues.map((issue) => ({
      ...issue,
      key: `${c.id}-${issue.ruleId}`,
      contractId: c.id,
      source: contracts.length > 1 ? sourceName(c, names) : "근로계약서",
    })),
  );
  return [...all.filter((i) => i.status === "problem"), ...all.filter((i) => i.status === "check")];
}

function sourceName(c: Contract, names: Map<string, string>): string {
  // 가게 이름이 없어 "11월 6일 저장한 계약서"로 부르는 것은 그 말에 이미 '계약서'가 있다
  return c.workplace?.trim() ? `${names.get(c.id)} 근로계약서` : (names.get(c.id) ?? "근로계약서");
}

// 목록 위 띠의 문구와 색. 항목이 없으면 null (띠를 두지 않는다).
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
