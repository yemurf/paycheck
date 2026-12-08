import type { ContractExtraction } from "../lib/contract-schema";
import { dailyWorkOf, formatDuration, netWorkMinutes, splitSchedule, unknownDayNotes, type DailyWork } from "./helpers";
import { REQUEST_BREAK_NOT_WAIVED, REQUEST_BREAK_UNSTATED } from "./correction-requests";
import { BASIS, BREAK_RULES, BREAK_WAIVABLE_WORK_MINUTES } from "./standards";
import type { RuleResult } from "./types";

const base = { id: "R4", title: "휴게시간", basis: BASIS.R4 } as const;

// 근로기준법 제54조 제1항 단서 (2026. 12. 10. 시행): 근로시간이 딱 4시간이면 근로자가 명시적으로 요청할 때 휴게를 주지 않아도 된다.
// 본인이 요청했는지는 계약서만으로 알 수 없어서, 딱 4시간인 날의 휴게 부족은 "기준과 달라요"가 아니라 "확인이 필요해요"로 알린다.
// 시행일 전후로 판정을 나누지 않고, 언제부터인지를 문구에 적는다 (같은 계약서에는 같은 결과).
const WAIVER_PREMISE =
  "2026년 12월 10일부터 딱 4시간 일하는 날은 본인이 쉬지 않겠다고 직접 요청한 경우에만 휴게 없이 일할 수 있어요.";
const WAIVER_NOTE =
  "딱 4시간 일하는 날은 2026년 12월 10일부터 본인이 쉬지 않겠다고 직접 요청한 경우에만 휴게 없이 일할 수 있어요.";

export function requiredBreakMinutes(workMinutes: number): number {
  return BREAK_RULES.find((r) => workMinutes >= r.minWorkMinutes)?.breakMinutes ?? 0;
}

const UNSTATED_DETAIL =
  "휴게시간은 계약서에 정해서 적는 게 원칙이에요. 안 적혀 있어도 가게에서 쉬는 시간을 정해 두고 매번 그때 쉬고 있다면 괜찮지만, ‘필요할 때 쉬세요’처럼 시간을 정하지 않으면 휴게시간을 줬다고 보기 어려워요.";

// 요일 없이 하루 근무만 적힌 계약 (일용직 등). 근무일마다 같다고 보고 하루를 한 번 본다.
function checkDailyBreak(dw: DailyWork): RuleResult {
  if (dw.impossible) {
    return {
      ...base,
      status: "check",
      summary: "휴게시간이 근무시간보다 길게 적혀 있어 확인할 수 없어요.",
      detail: "확인 화면에서 근무 시간과 휴게시간을 다시 봐 주세요.",
    };
  }
  const work = dw.workMinutes;
  if (work == null) {
    return {
      ...base,
      status: "check",
      summary: "근무 시간이 적혀 있지 않아 휴게시간을 확인할 수 없어요.",
      detail: "하루 몇 시간 일하는지 알아야 휴게시간이 충분한지 알 수 있어요. 확인 화면에서 근무 시각을 넣으면 다시 볼 수 있어요.",
    };
  }
  const hours = formatDuration(work);
  const required = requiredBreakMinutes(work);
  const rest = dw.breakMinutes;
  const canWaive = work === BREAK_WAIVABLE_WORK_MINUTES;

  if (rest == null) {
    if (required === 0) {
      return {
        ...base,
        status: "ok",
        summary: "휴게시간이 기준에 맞아요.",
        detail: `하루 ${hours} 일해서 휴게시간이 없어도 되는 근무예요.`,
      };
    }
    return {
      ...base,
      status: "check",
      summary: "휴게시간이 적혀 있지 않아요.",
      detail: `하루 ${hours} 일하는데 휴게시간이 적혀 있지 않아요. ${UNSTATED_DETAIL}${canWaive ? ` ${WAIVER_NOTE}` : ""}`,
      request: REQUEST_BREAK_UNSTATED,
    };
  }
  if (rest < required) {
    if (canWaive) {
      return {
        ...base,
        status: "check",
        summary: "딱 4시간 일하는 날의 휴게시간이 30분보다 짧아요.",
        premise: WAIVER_PREMISE,
        detail: `${WAIVER_PREMISE} 하루 ${hours} 일하는데 휴게가 ${rest}분이에요. 본인이 요청한 거라면 괜찮아요. 요청한 적이 없다면 30분 이상 쉬는 시간을 받아야 해요. 계약서에 미리 적어 둘 때는 나중에 요청을 거둘 수 있다는 문구도 함께 적는 게 좋아요.`,
        request: REQUEST_BREAK_NOT_WAIVED,
      };
    }
    return {
      ...base,
      status: "problem",
      summary: "휴게시간이 기준보다 짧아요.",
      detail: `하루 ${hours} 일하는데 휴게가 ${rest}분이에요(${required}분 필요). 4시간 일하면 30분, 8시간 일하면 1시간 이상 쉬어야 해요.`,
    };
  }
  return {
    ...base,
    status: "ok",
    summary: "휴게시간이 기준에 맞아요.",
    detail: `하루 ${hours} 일하는데 휴게 ${rest}분이 적혀 있어 기준에 맞아요.`,
  };
}

export function checkBreak(c: ContractExtraction): RuleResult {
  // 요일별 일정이 없으면, 요일 없이 적힌 하루 근무로 본다
  const dw = dailyWorkOf(c);
  if (dw != null) return checkDailyBreak(dw);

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

  const short: string[] = []; // 휴게가 기준보다 짧은 날 (본인이 요청해도 줄일 수 없는 날)
  // 딱 4시간 일하는데 휴게가 30분보다 짧은 날 (본인이 요청했다면 괜찮은 날). 적힌 휴게 분 → 요일들.
  // 주 5일 4시간 알바처럼 같은 날이 여러 개면 한 문장으로 묶으려고 분 단위로 모은다.
  const waivableByBreak = new Map<number, string[]>();
  const unstated: string[] = [];
  let unstatedWaivable = false;
  for (const entry of days) {
    const work = netWorkMinutes(entry)!;
    const required = requiredBreakMinutes(work);
    const canWaive = work === BREAK_WAIVABLE_WORK_MINUTES;
    if (entry.break_minutes == null) {
      if (required > 0) {
        unstated.push(entry.day);
        if (canWaive) unstatedWaivable = true;
      }
    } else if (entry.break_minutes < required) {
      if (canWaive) {
        waivableByBreak.set(entry.break_minutes, [...(waivableByBreak.get(entry.break_minutes) ?? []), entry.day]);
      } else {
        short.push(
          `${entry.day}요일은 ${formatDuration(work)} 일하는데 휴게가 ${entry.break_minutes}분이에요(${required}분 필요).`,
        );
      }
    }
  }

  const waivableDays = [...waivableByBreak.values()].flat();
  const waivable = [...waivableByBreak].map(
    ([minutes, list]) =>
      `${list.join("·")}요일은 ${formatDuration(BREAK_WAIVABLE_WORK_MINUTES)} 일하는데 휴게가 ${minutes}분이에요.`,
  );

  if (short.length > 0) {
    const waiverNote = waivableDays.length > 0 ? ` ${waivableDays.join("·")}요일처럼 ${WAIVER_NOTE}` : "";
    return {
      ...base,
      status: "problem",
      summary: "휴게시간이 기준보다 짧은 날이 있어요.",
      detail: `${short.join(" ")} 4시간 일하면 30분, 8시간 일하면 1시간 이상 쉬어야 해요.${waiverNote}${unknownNote}`,
    };
  }
  if (waivable.length > 0) {
    const unstatedNote =
      unstated.length > 0 ? ` ${unstated.join("·")}요일은 4시간 이상 일하는데 휴게시간이 적혀 있지 않아요.` : "";
    return {
      ...base,
      status: "check",
      summary: "딱 4시간 일하는 날의 휴게시간이 30분보다 짧아요.",
      premise: WAIVER_PREMISE,
      detail: `${WAIVER_PREMISE} ${waivable.join(" ")} 본인이 요청한 거라면 괜찮아요. 요청한 적이 없다면 30분 이상 쉬는 시간을 받아야 해요. 계약서에 미리 적어 둘 때는 나중에 요청을 거둘 수 있다는 문구도 함께 적는 게 좋아요.${unstatedNote}${unknownNote}`,
      request: REQUEST_BREAK_NOT_WAIVED,
    };
  }
  if (unstated.length > 0) {
    const waiverNote = unstatedWaivable ? ` ${WAIVER_NOTE}` : "";
    return {
      ...base,
      status: "check",
      summary: "휴게시간이 적혀 있지 않아요.",
      detail: `${unstated.join("·")}요일은 4시간 이상 일하는데 휴게시간이 적혀 있지 않아요. ${UNSTATED_DETAIL}${waiverNote}${unknownNote}`,
      request: REQUEST_BREAK_UNSTATED,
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
