import { describe, expect, it } from "vitest";
import type { SavedIssue } from "../../lib/saved-results";
import { collectIssues, issueBanner, payMonth, savedOn, storeNames } from "./collect";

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
