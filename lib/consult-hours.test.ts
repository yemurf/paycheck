import { describe, expect, it } from "vitest";
import { HOLIDAYS, consultStatus } from "./consult-hours";

// 한국 시간으로 적은 시각
const kst = (iso: string) => new Date(`${iso}+09:00`);

describe("consultStatus: 1350 상담시간", () => {
  it("평일 9시부터 18시 전까지는 통화할 수 있다", () => {
    expect(consultStatus(kst("2026-12-09T09:00:00"))).toEqual({ open: true });
    expect(consultStatus(kst("2026-12-09T13:30:00"))).toEqual({ open: true });
    expect(consultStatus(kst("2026-12-09T17:59:59"))).toEqual({ open: true });
  });

  it("평일 9시 전이면 오늘 9시부터", () => {
    expect(consultStatus(kst("2026-12-09T07:30:00"))).toEqual({ open: false, next: "오늘 오전 9시부터 통화할 수 있어요." });
  });

  it("평일 저녁이면 내일 9시부터", () => {
    expect(consultStatus(kst("2026-12-09T18:00:00"))).toEqual({ open: false, next: "내일 오전 9시부터 통화할 수 있어요." });
    expect(consultStatus(kst("2026-12-09T23:59:00"))).toEqual({ open: false, next: "내일 오전 9시부터 통화할 수 있어요." });
  });

  it("금요일 저녁과 토요일에는 월요일 9시부터", () => {
    for (const t of ["2026-12-11T18:30:00", "2026-12-12T00:10:00", "2026-12-12T10:00:00"]) {
      expect(consultStatus(kst(t))).toEqual({ open: false, next: "월요일 오전 9시부터 통화할 수 있어요." });
    }
  });

  it("일요일에는 월요일이 내일이고, 월요일 새벽이면 오늘이다", () => {
    expect(consultStatus(kst("2026-12-13T21:00:00"))).toEqual({ open: false, next: "내일 오전 9시부터 통화할 수 있어요." });
    expect(consultStatus(kst("2026-12-14T00:30:00"))).toEqual({ open: false, next: "오늘 오전 9시부터 통화할 수 있어요." });
  });

  it("공휴일에는 쉬고, 공휴일을 건너뛰면 날짜까지 적는다", () => {
    expect(consultStatus(kst("2026-12-25T11:00:00")).open).toBe(false);
    // 12/24(목) 저녁 → 12/25(금) 성탄절과 주말을 건너 12/28(월)
    expect(consultStatus(kst("2026-12-24T19:00:00"))).toEqual({
      open: false,
      next: "12월 28일 월요일 오전 9시부터 통화할 수 있어요.",
    });
    // 설 연휴: 2/5(금) 저녁 → 2/8·2/9 연휴 → 2/10(수)
    expect(consultStatus(kst("2027-02-05T20:00:00"))).toEqual({
      open: false,
      next: "2월 10일 수요일 오전 9시부터 통화할 수 있어요.",
    });
  });

  it("공휴일 다음 날이 평일이면 내일", () => {
    // 2027-05-05(수) 어린이날 낮 → 5/6(목)
    expect(consultStatus(kst("2027-05-05T14:00:00"))).toEqual({ open: false, next: "내일 오전 9시부터 통화할 수 있어요." });
  });

  it("기기 시간대와 상관없이 한국 시간으로 판단한다", () => {
    // UTC 2026-12-09 00:30 = 한국 9:30 (평일 상담시간)
    expect(consultStatus(new Date("2026-12-09T00:30:00Z"))).toEqual({ open: true });
    // UTC 2026-12-09 09:00 = 한국 18:00
    expect(consultStatus(new Date("2026-12-09T09:00:00Z")).open).toBe(false);
  });

  it("공휴일 목록은 평일 날짜만 담는다", () => {
    for (const d of HOLIDAYS) {
      const day = new Date(`${d}T00:00:00Z`).getUTCDay();
      expect(day, d).not.toBe(0);
      expect(day, d).not.toBe(6);
    }
  });
});
