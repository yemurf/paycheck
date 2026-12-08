import { describe, expect, it } from "vitest";
import {
  dailyTimesWarning,
  dayWorkText,
  endsNextDay,
  isLongDay,
  sameStartEnd,
  scheduleWarning,
  timeRangeText,
} from "./schedule-hours";

const day = (start: string | null, end: string | null, break_minutes: number | null = null, name = "월") => ({
  day: name as "월",
  start,
  end,
  break_minutes,
});

describe("근무 시간을 어떻게 읽었는지 보여 주기", () => {
  it("자정을 넘기면 '다음 날'을 붙인다", () => {
    expect(timeRangeText(day("07:00", "01:00"))).toBe("07:00–다음 날 01:00");
    expect(timeRangeText(day("22:00", "02:00"))).toBe("22:00–다음 날 02:00");
    expect(timeRangeText(day("09:00", "18:00"))).toBe("09:00–18:00");
    expect(timeRangeText(day("18:00", "24:00"))).toBe("18:00–24:00"); // 자정에 끝나는 근무는 그날
    expect(timeRangeText(day(null, "18:00"))).toBe("?–18:00");
    expect(endsNextDay(day("09:00", "09:00"))).toBe(false);
  });

  it("하루 근로시간은 휴게시간을 빼고 보여 준다", () => {
    expect(dayWorkText(day("07:00", "01:00"))).toBe("하루 18시간 근무");
    expect(dayWorkText(day("07:00", "01:00", 60))).toBe("하루 17시간 근무");
    expect(dayWorkText(day("09:00", "13:30"))).toBe("하루 4시간 30분 근무");
    expect(dayWorkText(day(null, "18:00"))).toBeNull();
    expect(dayWorkText(day("09:00", "10:00", 90))).toBeNull(); // 휴게가 머무는 시간보다 김
    expect(dayWorkText(day("09:00", "09:00"))).toBeNull(); // 24시간으로 보여 주지 않는다
  });

  it("12시간을 넘게 머무는 날만 길다고 본다", () => {
    expect(isLongDay(day("07:00", "01:00"))).toBe(true); // 오후 1시를 오전 1시로 넣은 경우
    expect(isLongDay(day("09:00", "06:00"))).toBe(true); // 오후 6시를 오전 6시로 넣은 경우
    expect(isLongDay(day("07:00", "23:00"))).toBe(true);
    expect(isLongDay(day("20:00", "08:00"))).toBe(false); // 딱 12시간
    expect(isLongDay(day("22:00", "06:00"))).toBe(false); // 흔한 야간 근무
    expect(isLongDay(day("09:00", "18:00"))).toBe(false);
    expect(isLongDay(day(null, null))).toBe(false);
  });

  it("시작과 종료가 같은지 본다", () => {
    expect(sameStartEnd(day("09:00", "09:00"))).toBe(true);
    expect(sameStartEnd(day("9:00", "09:00"))).toBe(true);
    expect(sameStartEnd(day("00:00", "24:00"))).toBe(false);
    expect(sameStartEnd(day(null, null))).toBe(false);
  });
});

describe("근무 일정 카드의 확인 문구", () => {
  it("걸리는 날이 없으면 없다", () => {
    expect(scheduleWarning([])).toBeNull();
    expect(scheduleWarning([day("09:00", "18:00", 60), day("22:00", "06:00", 60, "토")])).toBeNull();
  });

  it("긴 날은 어떻게 읽었는지 적고 오전·오후를 확인받는다", () => {
    const w = scheduleWarning([day("07:00", "01:00")])!;
    expect(w.text).toBe("월요일은 07:00부터 다음 날 01:00까지 18시간이에요. 오전·오후를 맞게 넣었는지 확인해 주세요.");
    expect(w.mustFix).toBe(false);
  });

  it("같은 시간에 일하는 요일은 한 문장으로 묶는다", () => {
    const w = scheduleWarning([
      day("07:00", "01:00", 60, "월"),
      day("07:00", "01:00", 60, "수"),
      day("09:00", "18:00", 60, "목"),
      day("08:00", "23:00", 60, "금"),
    ])!;
    expect(w.text).toBe(
      "월·수요일은 07:00부터 다음 날 01:00까지 18시간이에요. 금요일은 08:00부터 23:00까지 15시간이에요. 오전·오후를 맞게 넣었는지 확인해 주세요.",
    );
  });

  it("시간을 바꾸면 key가 달라져서, 확인한 뒤에도 다시 뜬다", () => {
    const before = scheduleWarning([day("07:00", "01:00")])!;
    const after = scheduleWarning([day("07:00", "02:00")])!;
    expect(after.key).not.toBe(before.key);
    expect(scheduleWarning([day("07:00", "01:00", 30)])!.key).toBe(before.key); // 휴게만 바꾼 것은 같은 경고
  });

  it("시작과 종료가 같으면 다시 넣어야 한다", () => {
    const w = scheduleWarning([day("09:00", "09:00"), day("07:00", "01:00", null, "화")])!;
    expect(w.text).toBe("월요일은 시작과 종료 시각이 같아요. 근무 시간을 다시 넣어 주세요.");
    expect(w.mustFix).toBe(true);
  });
});

describe("요일 없이 적힌 하루 근무 시각의 확인 문구", () => {
  const times = (start: string, end: string) => ({ start, end, break_minutes: 60 });

  it("12시간 이하면 없다", () => {
    expect(dailyTimesWarning(times("09:00", "18:00"))).toBeNull();
    expect(dailyTimesWarning(null)).toBeNull();
    expect(dailyTimesWarning(times("09:00", "21:00"))).toBeNull(); // 딱 12시간
  });

  it("12시간을 넘으면 오전·오후를 확인받는다", () => {
    const w = dailyTimesWarning(times("09:00", "06:00"))!;
    expect(w.text).toBe("09:00부터 다음 날 06:00까지 21시간이에요. 오전·오후를 맞게 넣었는지 확인해 주세요.");
    expect(w.mustFix).toBe(false);
    expect(dailyTimesWarning(times("09:00", "07:00"))!.key).not.toBe(w.key);
  });

  it("시작과 종료가 같으면 다시 넣어야 한다", () => {
    const w = dailyTimesWarning(times("09:00", "09:00"))!;
    expect(w.mustFix).toBe(true);
    expect(w.text).toContain("시작과 종료 시각이 같아요");
  });
});
