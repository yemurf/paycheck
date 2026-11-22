import type { ContractExtraction } from "../lib/contract-schema";
import { formatDuration, netWorkMinutes, splitSchedule, unknownDayNotes } from "./helpers";
import { BASIS, BREAK_RULES } from "./standards";
import type { RuleResult } from "./types";

const base = { id: "R4", title: "휴게시간", basis: BASIS.R4 } as const;

export function requiredBreakMinutes(workMinutes: number): number {
  return BREAK_RULES.find((r) => workMinutes >= r.minWorkMinutes)?.breakMinutes ?? 0;
}

export function checkBreak(c: ContractExtraction): RuleResult {
  const { known: days, unread, impossible } = splitSchedule(c.schedule);
  // 확인하지 못한 날이 있으면 나머지 날이 괜찮아도 "기준에 맞아요"라고 하지 않는다
  const unknown = unknownDayNotes(unread, impossible, "휴게시간을");
  const unknownNote = unknown.length > 0 ? ` ${unknown.join(" ")}` : "";
  if (days.length === 0) {
    return impossible.length > 0
      ? {
          ...base,
          status: "check",
          summary: "휴게시간이 근무시간보다 길게 적혀 있어 확인할 수 없어요.",
          detail: `${unknown.join(" ")} 확인 화면에서 근무 시간과 휴게시간을 다시 봐 주세요.`,
        }
      : {
          ...base,
          status: "check",
          summary: "근무 시간이 적혀 있지 않아 휴게시간을 확인할 수 없어요.",
          detail: "근무 시작·종료 시각이 있어야 휴게시간이 충분한지 알 수 있어요.",
        };
  }

  const short: string[] = [];
  const unstated: string[] = [];
  for (const entry of days) {
    const work = netWorkMinutes(entry)!;
    const required = requiredBreakMinutes(work);
    if (entry.break_minutes == null) {
      if (required > 0) unstated.push(entry.day);
    } else if (entry.break_minutes < required) {
      short.push(
        `${entry.day}요일은 ${formatDuration(work)} 일하는데 휴게가 ${entry.break_minutes}분이에요(${required}분 필요).`,
      );
    }
  }

  if (short.length > 0) {
    return {
      ...base,
      status: "problem",
      summary: "휴게시간이 기준보다 짧은 날이 있어요.",
      detail: `${short.join(" ")} 4시간 일하면 30분, 8시간 일하면 1시간 이상 쉬어야 해요.${unknownNote}`,
    };
  }
  if (unstated.length > 0) {
    return {
      ...base,
      status: "check",
      summary: "휴게시간이 적혀 있지 않아요.",
      detail: `${unstated.join("·")}요일은 4시간 이상 일하는데 휴게시간이 적혀 있지 않아요. 휴게시간은 계약서에 정해서 적는 게 원칙이에요. 안 적혀 있어도 가게에서 쉬는 시간을 정해 두고 매번 그때 쉬고 있다면 괜찮지만, ‘필요할 때 쉬세요’처럼 시간을 정하지 않으면 휴게시간을 줬다고 보기 어려워요.${unknownNote}`,
    };
  }
  if (unknown.length > 0) {
    const checked = [...new Set(days.map((e) => e.day))].join("·");
    return {
      ...base,
      status: "check",
      summary:
        unread.length > 0
          ? `${[...new Set(unread.map((e) => e.day))].join("·")}요일은 근무 시간을 몰라 휴게시간을 다 확인하지 못했어요.`
          : "휴게시간이 근무시간보다 길게 적힌 날이 있어 다 확인하지 못했어요.",
      detail: `${checked}요일은 기준에 맞아요. ${unknown.join(" ")} 확인 화면에서 시간을 넣으면 다시 볼 수 있어요.`,
    };
  }
  return {
    ...base,
    status: "ok",
    summary: "휴게시간이 기준에 맞아요.",
    detail: "근무일마다 근로시간에 맞는 휴게시간이 적혀 있어요.",
  };
}
