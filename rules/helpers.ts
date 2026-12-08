import type { ContractExtraction } from "../lib/contract-schema";

type ScheduleEntry = ContractExtraction["schedule"][number];
// 시각과 휴게만 있는 근무: 요일별 일정의 한 줄, 또는 요일 없이 적힌 하루 근무(daily_schedule)
// (요일이 있어도 되게 day를 열어 둔다)
export type TimeRange = Pick<ScheduleEntry, "start" | "end" | "break_minutes"> & { day?: ScheduleEntry["day"] };

// "HH:MM" → 0시부터의 분. 00:00~23:59와 자정에 끝나는 24:00만 받는다.
export function parseTime(value: string | null): number | null {
  const m = value?.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (minute > 59 || hour > 24 || (hour === 24 && minute > 0)) return null;
  return hour * 60 + minute;
}

// 시작~종료 사이 분. 종료가 시작보다 이르면 자정을 넘긴 근무로 본다.
export function spanMinutes(entry: TimeRange): number | null {
  const start = parseTime(entry.start);
  const end = parseTime(entry.end);
  if (start == null || end == null) return null;
  return end > start ? end - start : end + 24 * 60 - start;
}

// 휴게가 머무는 시간 이상이거나 음수면 잘못 적히거나 잘못 읽힌 값이다.
export function hasImpossibleBreak(entry: TimeRange): boolean {
  const span = spanMinutes(entry);
  const rest = entry.break_minutes;
  return span != null && rest != null && (rest < 0 || rest >= span);
}

// 1일 근로시간 = 종료 − 시작 − 휴게. 휴게 기재가 없으면 휴게 없이 계산한다 (PRD 7장).
// 시간을 모르거나 휴게가 말이 안 되면 null. 0분으로 계산하면 "일을 안 하니 문제 없음"으로 이어진다.
export function netWorkMinutes(entry: TimeRange): number | null {
  const span = spanMinutes(entry);
  if (span == null || hasImpossibleBreak(entry)) return null;
  return span - (entry.break_minutes ?? 0);
}

// 요일 없이 적힌 하루 근무. 일용직처럼 일하는 날을 그때그때 정하는 계약은 요일별 일정 없이
// "09:00~18:00, 휴게 12:00~13:00"이나 "1일 8시간"만 적혀 있다. 휴게시간·필수 기재사항·18세 미만 점검과 일급 환산이 이 값을 쓴다.
export type DailyWork = {
  times: TimeRange | null; // 시작·종료 시각까지 적혀 있으면 그 값
  // 휴게를 뺀 하루 근로시간(분). 시각이 있으면 시각으로 계산하고, 없으면 적힌 하루 근로시간(daily_work_hours)을 쓴다.
  workMinutes: number | null;
  breakMinutes: number | null; // 적힌 휴게시간(분)
  impossible: boolean; // 휴게가 머무는 시간 이상으로 적혀 있어 계산할 수 없음
};

// 요일별 일정(schedule)이 있으면 그쪽을 쓰니 null이다. 하루 근무에 대해 아무것도 적혀 있지 않아도 null.
export function dailyWorkOf(c: ContractExtraction): DailyWork | null {
  if (c.schedule.length > 0) return null;
  const d = c.daily_schedule ?? null;
  const times = d != null && spanMinutes(d) != null ? d : null;
  const impossible = times != null && hasImpossibleBreak(times);
  const stated = c.daily_work_hours != null && c.daily_work_hours > 0 ? Math.round(c.daily_work_hours * 60) : null;
  const workMinutes = impossible ? null : times != null ? netWorkMinutes(times) : stated;
  const breakMinutes = d?.break_minutes ?? null;
  if (times == null && workMinutes == null && breakMinutes == null) return null;
  return { times, workMinutes, breakMinutes, impossible };
}

// 근무일을 근로시간을 아는 날과 모르는 날로 나눈다. 모르는 날을 빼고 "문제 없음"이라고 하지 않으려고 쓴다.
export function splitSchedule(schedule: ScheduleEntry[]) {
  const known: ScheduleEntry[] = [];
  const unread: ScheduleEntry[] = []; // 시작·종료 시각을 모름
  const impossible: ScheduleEntry[] = []; // 휴게가 머무는 시간 이상
  for (const entry of schedule) {
    if (spanMinutes(entry) == null) unread.push(entry);
    else if (hasImpossibleBreak(entry)) impossible.push(entry);
    else known.push(entry);
  }
  return { known, unread, impossible };
}

// 확인하지 못한 날을 알리는 문장. 없으면 빈 배열.
export function unknownDayNotes(unread: ScheduleEntry[], impossible: ScheduleEntry[], what: string): string[] {
  const names = (list: ScheduleEntry[]) => [...new Set(list.map((e) => e.day))].join("·");
  const notes: string[] = [];
  if (unread.length > 0) notes.push(`${names(unread)}요일은 근무 시간을 몰라 ${what} 확인하지 못했어요.`);
  if (impossible.length > 0) {
    notes.push(`${names(impossible)}요일은 휴게시간이 근무시간보다 길게 적혀 있어 ${what} 확인하지 못했어요.`);
  }
  return notes;
}

// 주 소정근로시간. 시간을 모르는 요일이 하나라도 있으면 null.
export function weeklyWorkMinutes(schedule: ScheduleEntry[]): number | null {
  if (schedule.length === 0) return null;
  let total = 0;
  for (const entry of schedule) {
    const net = netWorkMinutes(entry);
    if (net == null) return null;
    total += net;
  }
  return total;
}

// "YYYY-MM-DD" → UTC 자정
export function parseDate(value: string | null): Date | null {
  const m = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  // 13월이나 2월 30일처럼 없는 날짜는 Date가 다음 달로 넘겨 버리니, 월과 일이 그대로인지 본다
  return date.getUTCMonth() === Number(m[2]) - 1 && date.getUTCDate() === Number(m[3]) ? date : null;
}

// 계약기간이 1년 이상인지. 11/1 시작이면 다음 해 10/31 종료부터 1년으로 본다.
// 기간의 정함이 없으면 1년 이상으로 본다 (PRD 7장). 날짜를 모르면 null.
export function isAtLeastOneYear(period: ContractExtraction["contract_period"]): boolean | null {
  if (period.indefinite) return true;
  const start = parseDate(period.start);
  const end = parseDate(period.end);
  if (!start || !end) return null;
  const oneYearLastDay = new Date(
    Date.UTC(start.getUTCFullYear() + 1, start.getUTCMonth(), start.getUTCDate() - 1),
  );
  return end >= oneYearLastDay;
}

// 0.895 → "89.5%". 계산은 원래 비율로 하고, 보여줄 때만 소수 둘째 자리까지 남긴다.
export function formatPercent(rate: number): string {
  return `${Math.round(rate * 10_000) / 100}%`;
}

export function formatWon(value: number): string {
  return `${Math.round(value).toLocaleString("ko-KR")}원`;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}
