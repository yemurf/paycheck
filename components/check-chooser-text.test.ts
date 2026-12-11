import { describe, expect, it } from "vitest";
import { payslipTarget, savedContractsNote, type SavedContracts } from "./check-chooser-text";

const item = (id: string, workplace: string | null, createdAt = "2026-12-03T01:00:00Z") => ({ id, workplace, createdAt });
const ok = (...items: ReturnType<typeof item>[]): SavedContracts => ({ status: "ok", items });

describe("점검 탭 안내 상자", () => {
  it("불러오는 중이거나 불러오지 못했으면 상자를 그리지 않는다", () => {
    expect(savedContractsNote({ status: "loading" })).toBeNull();
    expect(savedContractsNote({ status: "error" })).toBeNull();
  });

  it("로그인 전에는 급여명세서가 무엇과 비교되는지와, 점검은 로그인 없이 된다는 것을 알린다", () => {
    const note = savedContractsNote({ status: "guest" });
    expect(note?.title).toBe("급여명세서는 저장한 계약서와 비교해요");
    expect(note?.lines.join(" ")).toContain("로그인 없이");
  });

  it("저장한 계약서가 없으면 먼저 점검하고 저장하라고 알린다", () => {
    const note = savedContractsNote(ok());
    expect(note?.title).toBe("저장한 계약서가 아직 없어요");
    expect(note?.lines[1]).toBe("먼저 근로계약서를 점검하고 저장해 주세요.");
  });

  it("계약서 개수와 가게 이름을 적는다", () => {
    expect(savedContractsNote(ok(item("a", "카페 봄날")))).toEqual({
      title: "저장한 계약서 1개",
      lines: ["카페 봄날 계약서가 있어요.", "급여명세서는 이 계약서와 비교해요."],
    });
    expect(savedContractsNote(ok(item("a", "카페 봄날"), item("b", "편의점 한빛점")))).toEqual({
      title: "저장한 계약서 2개",
      lines: ["카페 봄날, 편의점 한빛점 계약서가 있어요.", "급여명세서는 이 가운데 하나를 골라 비교해요."],
    });
  });

  it("가게 이름이 없으면 저장한 날짜(한국 시간)로 대신한다", () => {
    // 12월 3일 15:30 UTC는 한국 시간으로 12월 4일 00:30
    const note = savedContractsNote(ok(item("a", null, "2026-12-03T15:30:00Z"), item("b", "  ")));
    expect(note?.lines[0]).toBe("12월 4일에 저장한, 12월 3일에 저장한 계약서가 있어요.");
  });

  it("이름은 두 곳까지만 적고 나머지는 개수로 줄인다. 같은 가게는 한 번만 적는다", () => {
    const many = ok(item("a", "카페 봄날"), item("b", "카페 봄날"), item("c", "편의점 한빛점"), item("d", "분식집"), item("e", null));
    expect(savedContractsNote(many)).toMatchObject({
      title: "저장한 계약서 5개",
      lines: ["카페 봄날, 편의점 한빛점 외 2개의 계약서가 있어요.", "급여명세서는 이 가운데 하나를 골라 비교해요."],
    });
    expect(savedContractsNote(ok(item("a", "카페 봄날"), item("b", "카페 봄날")))?.lines[0]).toBe("카페 봄날 계약서가 있어요.");
  });

  it("50개를 불러왔으면 더 있을 수 있어서 '50개 이상'이라고 적는다", () => {
    const full = ok(...Array.from({ length: 50 }, (_, i) => item(`id${i}`, `가게${i}`)));
    expect(savedContractsNote(full)?.title).toBe("저장한 계약서 50개 이상");
  });
});

describe("급여명세서 확인을 누르면 갈 곳", () => {
  it("불러오는 중이면 아직 정하지 않는다", () => {
    expect(payslipTarget({ status: "loading" })).toBeNull();
  });

  it("로그인 전이거나 저장한 계약서가 없으면 안내 화면을 보여 준다", () => {
    expect(payslipTarget({ status: "guest" })).toBe("gate");
    expect(payslipTarget(ok())).toBe("gate");
  });

  it("계약서가 하나면 그 계약서의 급여명세서 사진 올리기로 바로 간다", () => {
    expect(payslipTarget(ok(item("abc-123", "카페 봄날")))).toBe("/my/abc-123/payslip");
  });

  it("여러 개면 가장 최근에 저장한 계약서(목록의 첫째)로 바로 간다", () => {
    expect(payslipTarget(ok(item("a", "카페 봄날"), item("b", "편의점 한빛점")))).toBe("/my/a/payslip");
  });

  it("목록을 불러오지 못했으면 내 계약서로 보낸다", () => {
    expect(payslipTarget({ status: "error" })).toBe("/my");
  });
});
