import { describe, expect, it } from "vitest";
import { nextResolved, parseIssueKey } from "./issue-key";

const uuid = "3f2a9c1e-5b7d-4e8f-9a0b-1c2d3e4f5a6b";

describe("항목 키 읽기", () => {
  it("끝이 -R숫자면 계약서 항목, -P숫자면 급여명세서 항목이다", () => {
    expect(parseIssueKey(`${uuid}-R2`)).toEqual({ kind: "contract", docId: uuid, ruleId: "R2" });
    expect(parseIssueKey(`${uuid}-P3`)).toEqual({ kind: "payslip", docId: uuid, ruleId: "P3" });
  });

  it("대문자 id와 소문자 규칙 글자도 같은 키로 읽는다", () => {
    expect(parseIssueKey(`${uuid.toUpperCase()}-p3`)).toEqual({ kind: "payslip", docId: uuid, ruleId: "P3" });
  });

  it("모양이 다르면 null", () => {
    expect(parseIssueKey(uuid)).toBeNull();
    expect(parseIssueKey(`${uuid}-`)).toBeNull();
    expect(parseIssueKey(`${uuid}-X3`)).toBeNull();
    expect(parseIssueKey("cafe-P3")).toBeNull();
    expect(parseIssueKey(`${uuid}-R2-P3`)).toBeNull();
    expect(parseIssueKey(`x${uuid}-P3`)).toBeNull();
    expect(parseIssueKey(`${uuid}-P3 `)).toBeNull();
  });
});

describe("해결 표시 바꾸기", () => {
  const results = [
    { id: "P1", status: "problem" as const },
    { id: "P3", status: "check" as const },
    { id: "P5", status: "ok" as const },
  ];

  it("기준과 달라요·확인이 필요해요 항목은 켜고 끌 수 있다", () => {
    expect(nextResolved(results, [], "P1", true)).toEqual(["P1"]);
    expect(nextResolved(results, ["P1"], "P3", true)).toEqual(["P1", "P3"]);
    expect(nextResolved(results, ["P1", "P3"], "P1", false)).toEqual(["P3"]);
  });

  it("같은 요청을 두 번 보내도 결과가 같다", () => {
    expect(nextResolved(results, ["P1"], "P1", true)).toEqual(["P1"]);
    expect(nextResolved(results, [], "P1", false)).toEqual([]);
  });

  it("문제 없어요 항목이나 결과에 없는 규칙은 null (해결할 것이 아니다)", () => {
    expect(nextResolved(results, [], "P5", true)).toBeNull();
    expect(nextResolved(results, [], "P7", true)).toBeNull();
    expect(nextResolved(results, ["P5"], "P5", false)).toBeNull();
  });

  it("DB 값이 비어 있어도(null) 빈 목록으로 본다", () => {
    expect(nextResolved(results, null, "P3", true)).toEqual(["P3"]);
  });
});
