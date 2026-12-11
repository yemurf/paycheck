import { describe, expect, it } from "vitest";
import type { SavedIssue } from "../../lib/saved-results";
import { BASIS, BASIS_CONVERTED } from "../../rules/standards";
import type { RuleResult } from "../../rules/types";
import { parseIssueKey } from "../../lib/issue-key";
import type { SavedPayslipIssue } from "../../lib/payslip-results";
import {
  collectIssues,
  contractSource,
  findIssue,
  issueBanner,
  issueHref,
  monthLabel,
  openIssues,
  payMonth,
  payslipDetailSource,
  savedOn,
  splitBasis,
  storeNames,
} from "./collect";

const problem = (ruleId: SavedIssue["ruleId"], title: string): SavedIssue => ({ ruleId, status: "problem", title, summary: `${title} 요약` });
const check = (ruleId: SavedIssue["ruleId"], title: string): SavedIssue => ({ ruleId, status: "check", title, summary: `${title} 요약` });

const cafe = {
  id: "cafe",
  createdAt: "2026-11-06T01:00:00Z",
  workplace: "카페 봄날",
  issues: [problem("R2", "수습 기간 급여"), check("R4", "휴게시간")],
};
const store = {
  id: "store",
  createdAt: "2026-06-03T01:00:00Z",
  workplace: "편의점 한빛점",
  issues: [problem("R3", "주휴수당")],
};

describe("사장님께 말할 것 모으기", () => {
  it("계약서가 하나면 출처는 근로계약서만 적는다", () => {
    const base = { kind: "contract", docId: "cafe", contractId: "cafe", source: "근로계약서", resolved: false };
    expect(collectIssues([cafe])).toEqual([
      { ...base, key: "cafe-R2", ruleId: "R2", status: "problem", title: "수습 기간 급여", summary: "수습 기간 급여 요약" },
      { ...base, key: "cafe-R4", ruleId: "R4", status: "check", title: "휴게시간", summary: "휴게시간 요약" },
    ]);
  });

  it("여러 계약서면 기준과 달라요가 먼저 오고, 어느 가게 것인지 붙인다", () => {
    const issues = collectIssues([cafe, store]);
    expect(issues.map((i) => [i.title, i.status, i.source])).toEqual([
      ["수습 기간 급여", "problem", "카페 봄날 근로계약서"],
      ["주휴수당", "problem", "편의점 한빛점 근로계약서"],
      ["휴게시간", "check", "카페 봄날 근로계약서"],
    ]);
    // 같은 규칙이 두 계약서에서 나와도 항목을 구분할 수 있다
    expect(new Set(collectIssues([cafe, { ...store, issues: cafe.issues }]).map((i) => i.key)).size).toBe(4);
  });

  it("문제 없는 계약서만 있으면 비어 있다", () => {
    expect(collectIssues([{ ...cafe, issues: [] }])).toEqual([]);
    expect(collectIssues([])).toEqual([]);
  });
});

const pIssue = (ruleId: SavedPayslipIssue["ruleId"], status: SavedPayslipIssue["status"] = "problem", shortfall?: number): SavedPayslipIssue => ({
  ruleId,
  status,
  title: `${ruleId} 제목`,
  summary: `${ruleId} 요약`,
  ...(shortfall != null && { shortfall }),
});
const payslip = (payMonth: string, issues: SavedPayslipIssue[], extra: Partial<{ id: string; contractId: string; createdAt: string; resolved: SavedPayslipIssue["ruleId"][] }> = {}) => ({
  id: `p-${payMonth}`,
  contractId: "cafe",
  createdAt: "2026-12-01T01:00:00Z",
  payMonth,
  issues,
  resolved: [],
  ...extra,
});

describe("급여명세서 항목 모으기", () => {
  it("계약서 항목과 섞여도 상태 순서를 지키고, 같은 상태 안에서는 최근에 저장한 서류부터", () => {
    const issues = collectIssues([cafe], [payslip("2026-11", [pIssue("P1", "problem", 12000), pIssue("P4", "check")])]);
    expect(issues.map((i) => [i.key, i.source])).toEqual([
      ["p-2026-11-P1", "11월 급여명세서"], // 대조 결과(12월 1일)가 계약서(11월 6일)보다 최근
      ["cafe-R2", "근로계약서"],
      ["p-2026-11-P4", "11월 급여명세서"],
      ["cafe-R4", "근로계약서"],
    ]);
    expect(issues[0]).toMatchObject({ kind: "payslip", docId: "p-2026-11", contractId: "cafe", shortfall: 12000, resolved: false });
    expect(issues[2]).not.toHaveProperty("shortfall");
  });

  it("계약서가 여럿이면 어느 가게의 급여명세서인지 붙인다", () => {
    const issues = collectIssues([cafe, store], [payslip("2026-11", [pIssue("P1")], { contractId: "store" })]);
    expect(issues.find((i) => i.kind === "payslip")?.source).toBe("편의점 한빛점 11월 급여명세서");
    const unnamed = collectIssues([cafe, { ...store, workplace: null }], [payslip("2026-11", [pIssue("P1")], { contractId: "store" })]);
    expect(unnamed.find((i) => i.kind === "payslip")?.source).toBe("6월 3일 저장한 계약서의 11월 급여명세서");
  });

  it("해가 달라도 달 이름만 쓰고, 같은 계약서에 같은 달 이름이 둘이면 연도를 붙인다", () => {
    const issues = collectIssues(
      [cafe],
      [
        payslip("2027-01", [pIssue("P1")], { createdAt: "2027-02-01T01:00:00Z" }),
        payslip("2026-12", [pIssue("P1")], { createdAt: "2027-01-01T01:00:00Z" }),
      ],
    );
    expect(issues.map((i) => i.source).slice(0, 2)).toEqual(["1월 급여명세서", "12월 급여명세서"]);
    const twice = collectIssues([cafe], [payslip("2026-11", [pIssue("P1")]), payslip("2025-11", [pIssue("P1")], { createdAt: "2025-12-01T01:00:00Z" })]);
    expect(twice.filter((i) => i.kind === "payslip").map((i) => i.source)).toEqual(["2026년 11월 급여명세서", "2025년 11월 급여명세서"]);
  });

  it("계약서가 목록에 없는 대조 결과는 건너뛴다", () => {
    expect(collectIssues([cafe], [payslip("2026-11", [pIssue("P1")], { contractId: "gone" })]).map((i) => i.kind)).toEqual(["contract", "contract"]);
  });

  it("해결한 항목은 목록에서 빠진다", () => {
    const issues = collectIssues([{ ...cafe, resolved: ["R2"] }], [payslip("2026-11", [pIssue("P1"), pIssue("P4", "check")], { resolved: ["P4"] })]);
    expect(issues.find((i) => i.key === "cafe-R2")?.resolved).toBe(true);
    expect(openIssues(issues).map((i) => i.key)).toEqual(["p-2026-11-P1", "cafe-R4"]);
  });
});

// F 묶음(전체 문장 복사): 요약의 문장과 급여명세서의 달을 항목에 싣는다
describe("사장님께 보낼 문장과 달 싣기", () => {
  it("요약 항목의 문장이 그대로 실리고, 없으면 칸이 없다", () => {
    const withAsk = { ...cafe, issues: [{ ...problem("R2", "수습 기간 급여"), request: "사장님, 수습 문장. 감사합니다!" }, check("R4", "휴게시간")] };
    const issues = collectIssues([withAsk], [payslip("2026-11", [{ ...pIssue("P1"), request: "사장님, 시급 문장. 감사합니다!" }, pIssue("P6", "check")])]);
    expect(issues.find((i) => i.key === "cafe-R2")?.request).toBe("사장님, 수습 문장. 감사합니다!");
    expect(issues.find((i) => i.key === "p-2026-11-P1")?.request).toBe("사장님, 시급 문장. 감사합니다!");
    expect(issues.find((i) => i.key === "cafe-R4")).not.toHaveProperty("request");
    expect(issues.find((i) => i.key === "p-2026-11-P6")).not.toHaveProperty("request");
  });

  it("급여명세서 항목에는 달 이름이 실리고, 같은 달 이름이 둘이면 연도를 붙인다. 계약서 항목에는 없다", () => {
    const one = collectIssues([cafe], [payslip("2026-11", [pIssue("P1")])]);
    expect(one.find((i) => i.kind === "payslip")).toMatchObject({ month: "11월", payMonth: "2026-11" });
    expect(one.find((i) => i.kind === "contract")).not.toHaveProperty("month");
    expect(one.find((i) => i.kind === "contract")).not.toHaveProperty("payMonth");
    const twice = collectIssues([cafe], [payslip("2026-11", [pIssue("P1")]), payslip("2025-11", [pIssue("P1")], { createdAt: "2025-12-01T01:00:00Z" })]);
    expect(twice.filter((i) => i.kind === "payslip").map((i) => i.month)).toEqual(["2026년 11월", "2025년 11월"]);
  });
});

describe("달 이름", () => {
  it("달은 앞의 0 없이, 연도는 원할 때만", () => {
    expect(monthLabel("2026-03")).toBe("3월");
    expect(monthLabel("2026-11", true)).toBe("2026년 11월");
  });

  it("급여명세서 상세의 출처 칩은 늘 가게 이름을 붙인다", () => {
    expect(payslipDetailSource("카페 봄날", "2026-11")).toBe("카페 봄날 11월 급여명세서");
    expect(payslipDetailSource(" ", "2026-11")).toBe("11월 급여명세서");
    expect(payslipDetailSource(null, "2026-01")).toBe("1월 급여명세서");
  });
});

describe("가게 이름", () => {
  it("가게 이름이 없으면 저장한 날짜로 대신한다", () => {
    const names = storeNames([cafe, { ...store, workplace: null }, { ...store, id: "blank", workplace: "  " }]);
    expect(names.get("cafe")).toBe("카페 봄날");
    expect(names.get("store")).toBe("6월 3일 저장한 계약서");
    expect(names.get("blank")).toBe("6월 3일 저장한 계약서");
    const [, unnamed] = collectIssues([cafe, { ...store, workplace: null }]);
    expect(unnamed.source).toBe("6월 3일 저장한 계약서");
  });

  it("같은 가게를 두 번 저장했으면 저장한 날짜를 붙여 구분한다", () => {
    const names = storeNames([cafe, { ...cafe, id: "cafe-old", createdAt: "2026-09-01T01:00:00Z" }, store]);
    expect(names.get("cafe")).toBe("카페 봄날 · 11월 6일");
    expect(names.get("cafe-old")).toBe("카페 봄날 · 9월 1일");
    expect(names.get("store")).toBe("편의점 한빛점");
  });

  it("저장한 날짜는 한국 시간으로 적는다", () => {
    expect(savedOn("2026-11-05T15:30:00Z")).toBe("11월 6일"); // 한국은 6일 0시 30분
  });
});

describe("목록 위 띠", () => {
  it("기준과 다른 항목이 있으면 빨강, 확인 항목만 있으면 노랑, 없으면 띠가 없다", () => {
    expect(issueBanner([{ status: "problem" }, { status: "problem" }])).toEqual({ tone: "problem", text: "기준과 다른 내용 2개를 찾았어요" });
    expect(issueBanner([{ status: "problem" }, { status: "check" }])).toEqual({
      tone: "problem",
      text: "기준과 다른 내용 1개, 확인할 내용 1개를 찾았어요",
    });
    expect(issueBanner([{ status: "check" }])).toEqual({ tone: "check", text: "확인이 필요한 내용 1개가 있어요" });
    expect(issueBanner([])).toBeNull();
  });
});

describe("이번 달", () => {
  it("한국 시간 기준이다", () => {
    expect(payMonth(new Date("2026-12-10T03:00:00Z"))).toBe(12);
    expect(payMonth(new Date("2026-11-30T15:00:00Z"))).toBe(12); // 한국은 12월 1일 0시
    expect(payMonth(new Date("2026-12-31T15:00:00Z"))).toBe(1); // 한국은 1월 1일 0시
  });
});

describe("항목 상세 주소", () => {
  const uuid = "3f2a9c1e-5b7d-4e8f-9a0b-1c2d3e4f5a6b";

  it("목록 항목의 key로 주소를 만들고, 주소에서 계약서 id와 규칙 id를 다시 나눈다", () => {
    const [issue] = collectIssues([{ ...cafe, id: uuid }]);
    expect(issueHref(issue.key)).toBe(`/issues/${uuid}-R2`);
    expect(parseIssueKey(issue.key)).toEqual({ kind: "contract", docId: uuid, ruleId: "R2" });
  });

  it("급여명세서 항목의 key도 주소에서 대조 결과 id와 규칙 id로 다시 나뉜다", () => {
    const pid = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
    const [issue] = collectIssues([{ ...cafe, id: uuid, issues: [] }], [{ ...payslip("2026-11", [pIssue("P3")]), id: pid, contractId: uuid }]);
    expect(issueHref(issue.key)).toBe(`/issues/${pid}-P3`);
    expect(parseIssueKey(issue.key)).toEqual({ kind: "payslip", docId: pid, ruleId: "P3" });
  });
});

describe("상세로 보여 줄 항목 찾기", () => {
  const result = (id: RuleResult["id"], status: RuleResult["status"]): RuleResult => ({
    id,
    status,
    title: id,
    summary: "",
    detail: "",
    basis: "",
  });
  const results = [result("R2", "problem"), result("R4", "check"), result("R1", "ok")];

  it("기준과 달라요·확인이 필요해요 항목을 찾는다", () => {
    expect(findIssue(results, "R2")?.status).toBe("problem");
    expect(findIssue(results, "R4")?.status).toBe("check");
  });

  it("문제 없어요이거나 결과에 없으면 찾지 못한 것으로 본다 (고쳐서 다시 판정한 경우)", () => {
    expect(findIssue(results, "R1")).toBeNull();
    expect(findIssue(results, "R7")).toBeNull();
  });
});

describe("상세의 출처 칩", () => {
  it("상세는 계약서 하나만 보므로 늘 어느 계약서인지 적는다", () => {
    expect(contractSource(cafe)).toBe("카페 봄날 근로계약서");
    expect(contractSource({ ...cafe, workplace: null })).toBe("11월 6일 저장한 계약서");
    expect(contractSource({ ...cafe, workplace: " " })).toBe("11월 6일 저장한 계약서");
  });
});

describe("근거 문장 나누기", () => {
  it("조문과 설명을 첫 콜론에서 나눈다", () => {
    expect(splitBasis(BASIS.R3)).toEqual({
      law: "근로기준법 제55조 제1항, 제18조 제3항",
      text: "1주에 평균 1회 이상 유급휴일(주휴)을 줘야 해요. 4주 평균 1주 소정근로시간이 15시간 미만이면 적용되지 않아요.",
    });
  });

  it("지금 쓰는 근거 문장은 모두 나뉜다", () => {
    for (const basis of [...Object.values(BASIS), ...Object.values(BASIS_CONVERTED)]) {
      const { law, text } = splitBasis(basis);
      expect(law, basis).toMatch(/법/);
      expect(text.length, basis).toBeGreaterThan(0);
    }
  });

  it("콜론이 없으면 통째로 설명으로 둔다", () => {
    expect(splitBasis("근로기준법 제17조")).toEqual({ law: null, text: "근로기준법 제17조" });
  });
});
