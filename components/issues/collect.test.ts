import { describe, expect, it } from "vitest";
import type { SavedIssue } from "../../lib/saved-results";
import { BASIS, BASIS_CONVERTED } from "../../rules/standards";
import type { RuleResult } from "../../rules/types";
import {
  collectIssues,
  contractSource,
  findIssue,
  issueBanner,
  issueHref,
  parseIssueKey,
  payMonth,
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
    expect(collectIssues([cafe])).toEqual([
      { ...cafe.issues[0], key: "cafe-R2", contractId: "cafe", source: "근로계약서" },
      { ...cafe.issues[1], key: "cafe-R4", contractId: "cafe", source: "근로계약서" },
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
    expect(parseIssueKey(issue.key)).toEqual({ contractId: uuid, ruleId: "R2" });
  });

  it("모양이 다른 주소는 받지 않는다", () => {
    expect(parseIssueKey(uuid)).toBeNull(); // 규칙 id가 없다
    expect(parseIssueKey(`${uuid}-`)).toBeNull();
    expect(parseIssueKey(`${uuid}-P3`)).toBeNull(); // 급여명세서 항목은 아직 상세에서 열지 않는다(키 모양은 lib/issue-key.test.ts)
    expect(parseIssueKey("cafe-R2")).toBeNull(); // 계약서 id가 uuid가 아니다
    expect(parseIssueKey(`${uuid}-R2-R3`)).toBeNull();
    expect(parseIssueKey(`x${uuid}-R2`)).toBeNull();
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
