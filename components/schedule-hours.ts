// 테스트(vitest)에는 "@/" 경로 별칭이 없어서, 실행되는 import는 상대 경로로 쓴다.
import type { ContractExtraction } from "../lib/contract-schema";
import { formatDuration, netWorkMinutes, parseTime, spanMinutes, type TimeRange } from "../rules/helpers";

// 확인 화면이 근무 시간을 어떻게 읽었는지 보여 줄 때 쓴다.
// 종료가 시작보다 이르면 자정을 넘긴 근무로 계산하는데(rules/helpers.ts), 화면에 그 말이 없으면
// 오후 1시를 오전 1시로 잘못 넣어도 알아챌 수 없다(07:00–01:00은 6시간이 아니라 18시간이 된다).

type Entry = ContractExtraction["schedule"][number];
// 시각만 보는 함수는 요일 없이 적힌 하루 근무(daily_schedule)에도 쓴다
type Times = TimeRange;

// 머무는 시간이 이보다 길면 오전·오후를 맞게 넣었는지 확인받는다.
// 오전·오후를 한 번 잘못 넣으면 12시간이 더해지니, 잘못 넣은 날은 12시간을 넘는다.
export const LONG_DAY_MINUTES = 12 * 60;

// 시작과 종료 시각이 같다. 계산하면 24시간이 되는데, 잘못 넣은 값으로 보고 다시 받는다 (서버도 받지 않는다).
export function sameStartEnd(entry: Times): boolean {
  const start = parseTime(entry.start);
  return start != null && start === parseTime(entry.end);
}

// 자정을 넘겨 다음 날 끝난다
export function endsNextDay(entry: Times): boolean {
  const start = parseTime(entry.start);
  const end = parseTime(entry.end);
  return start != null && end != null && end < start;
}

// "07:00–다음 날 01:00"
export function timeRangeText(entry: Times): string {
  return `${entry.start ?? "?"}–${endsNextDay(entry) ? "다음 날 " : ""}${entry.end ?? "?"}`;
}

// "하루 17시간 근무" (휴게시간 제외). 시간을 모르거나 계산할 수 없으면 null.
export function dayWorkText(entry: Times): string | null {
  if (sameStartEnd(entry)) return null;
  const net = netWorkMinutes(entry);
  return net == null ? null : `하루 ${formatDuration(net)} 근무`;
}

export function isLongDay(entry: Times): boolean {
  const span = spanMinutes(entry);
  return !sameStartEnd(entry) && span != null && span > LONG_DAY_MINUTES;
}

export type ScheduleWarning = {
  text: string;
  // 다시 넣어야 하는 값인지. 아니면 사용자가 맞다고 확인하면 거둔다.
  mustFix: boolean;
  // 무엇을 보고 낸 경고인지. 확인한 뒤 시간을 다시 바꾸면 달라져서 경고가 다시 뜬다.
  key: string;
};

// 같은 시간에 일하는 요일을 묶는다: 월·수·금
function byTime(entries: Entry[]): { days: string; entry: Entry }[] {
  const groups = new Map<string, { days: string[]; entry: Entry }>();
  for (const entry of entries) {
    const key = `${entry.start}|${entry.end}`;
    const group = groups.get(key) ?? { days: [], entry };
    if (!group.days.includes(entry.day)) group.days.push(entry.day);
    groups.set(key, group);
  }
  return [...groups.values()].map((g) => ({ days: g.days.join("·"), entry: g.entry }));
}

// 근무 일정 카드에 띄울 확인 문구. 없으면 null.
export function scheduleWarning(schedule: Entry[]): ScheduleWarning | null {
  const same = schedule.filter(sameStartEnd);
  if (same.length > 0) {
    const days = [...new Set(same.map((e) => e.day))].join("·");
    return {
      text: `${days}요일은 시작과 종료 시각이 같아요. 근무 시간을 다시 넣어 주세요.`,
      mustFix: true,
      key: `same:${same.map((e) => `${e.day}|${e.start}`).join(",")}`,
    };
  }
  const long = schedule.filter(isLongDay);
  if (long.length === 0) return null;
  const sentences = byTime(long).map(
    ({ days, entry }) =>
      `${days}요일은 ${entry.start}부터 ${endsNextDay(entry) ? "다음 날 " : ""}${entry.end}까지 ${formatDuration(spanMinutes(entry)!)}이에요.`,
  );
  return {
    text: `${sentences.join(" ")} 오전·오후를 맞게 넣었는지 확인해 주세요.`,
    mustFix: false,
    key: `long:${long.map((e) => `${e.day}|${e.start}|${e.end}`).join(",")}`,
  };
}

// 요일 없이 적힌 하루 근무 시각(daily_schedule)의 확인 문구. 요일별 일정과 같은 기준으로 본다. 없으면 null.
export function dailyTimesWarning(times: Times | null | undefined): ScheduleWarning | null {
  if (times == null) return null;
  if (sameStartEnd(times)) {
    return {
      text: "근무 시작과 종료 시각이 같아요. 근무 시간을 다시 넣어 주세요.",
      mustFix: true,
      key: `daily-same:${times.start}`,
    };
  }
  if (!isLongDay(times)) return null;
  return {
    text: `${times.start}부터 ${endsNextDay(times) ? "다음 날 " : ""}${times.end}까지 ${formatDuration(spanMinutes(times)!)}이에요. 오전·오후를 맞게 넣었는지 확인해 주세요.`,
    mustFix: false,
    key: `daily-long:${times.start}|${times.end}`,
  };
}

// 이 근무일이 위 경고에 걸린 날인지 (고치는 칸에서 그 줄을 노랗게 보여 준다)
export function needsTimeCheck(entry: Entry): boolean {
  return sameStartEnd(entry) || isLongDay(entry);
}
