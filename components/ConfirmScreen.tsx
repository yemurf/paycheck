"use client";

import {
  CalendarCheck,
  CalendarRange,
  Check,
  ChevronDown,
  Clock,
  Coins,
  Plus,
  Sprout,
  TreePalm,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { ApiError, checkContract } from "@/lib/api-client";
import type { ContractExtraction } from "@/lib/contract-schema";
import type { CheckResult } from "@/rules";
import { formatPercent, formatWon, spanMinutes } from "@/rules/helpers";
import type { SaveInput } from "./saved-results-api";
import { dailyTimesWarning, dayWorkText, needsTimeCheck, scheduleWarning, timeRangeText } from "./schedule-hours";
import type { FlowStep } from "./flow-steps";
import { ErrorBox, PrimaryButton, ScreenHeader, useHideWhileWorking, WorkingScreen } from "./ui";

const CHECK_STEPS = [
  { at: 0, text: "근로기준법·최저임금법과 비교하고 있어요" },
  { at: 3, text: "결과를 쉬운 말로 풀어 쓰고 있어요" },
  { at: 8, text: "거의 다 됐어요" },
];

export type ConfirmState = {
  contract: ContractExtraction;
  weeklyHours: string; // 스케줄 근무이거나 근무 요일을 모를 때만 입력
  wageConfirmed: boolean; // 급여 금액은 값이 있어도 항상 확인받는다 (F4)
  // 근무 시작일에 만 18세 미만인지. 미리 고르지 않는다: "18세 이상"을 기본값으로 두면 청소년이 그냥 넘어가 경고를 못 받는다
  minor: boolean | null;
};

// 화면 문구. 기본은 AI가 방금 읽은 계약서를 확인하는 말이다.
// 저장한 계약서를 고칠 때(SavedEditFlow)는 AI가 읽은 것이 아니라 저장해 둔 내용이라 문구를 바꿔 준다.
export type ConfirmText = {
  title: string; // 화면 제목
  lead: string; // 맨 위 큰 문장
  body: string; // 그 아래 설명
  submit: string; // 아래 고정 버튼
  working: string; // 점검하는 동안 전체 화면 제목
};

const REVIEW_TEXT: ConfirmText = {
  title: "읽은 내용 확인하기",
  lead: "AI가 계약서에서 이렇게 읽었어요",
  body: "계약서와 다른 곳만 고쳐 주세요. 고친 값으로 점검해요.",
  submit: "점검하기",
  working: "계약서를 점검하고 있어요",
};

type Props = {
  state: ConfirmState;
  onChange: (state: ConfirmState) => void;
  isSample: boolean; // 샘플 계약서 체험인지 (이용 통계에서 실제 점검과 나눠 센다)
  // input: 이 결과를 낸 입력값. 결과를 저장할 때 그대로 보낸다 (확인 화면 값이 나중에 바뀌어도 결과와 어긋나지 않게)
  onChecked: (result: CheckResult, input: SaveInput) => void;
  onBack: () => void;
  // 점검하는 방법. 주지 않으면 /api/check만 부른다. 저장한 계약서를 고칠 때는 점검한 뒤 저장까지 한다.
  // 실패하면 ApiError를 던진다. 그 문구가 버튼 위에 그대로 보인다.
  check?: (input: SaveInput) => Promise<CheckResult>;
  text?: ConfirmText;
  step?: FlowStep; // 점검 흐름의 몇 단계인지. 흐름이 넘기고, 단계가 없는 흐름(계약 내용 고치기 등)은 주지 않는다
};

// 주 근로시간을 직접 입력받는 경우: 스케줄 근무이거나, 근무 요일과 시간이 하나도 없을 때.
// 서버도 같은 경우에만 입력한 값을 쓴다 (rules/index.ts).
const asksWeeklyHours = (c: ContractExtraction) => c.schedule_fixed === false || c.schedule.length === 0;

// 점검(와 저장)에 보내는 값. 요일·시간이 정해진 근무면 주 근로시간은 서버가 일정으로 계산하니 null.
export function checkInputOf(state: ConfirmState): SaveInput {
  return {
    contract: state.contract,
    weeklyHours: asksWeeklyHours(state.contract) ? toNumber(state.weeklyHours) : null,
    minor: state.minor === true,
  };
}

const DAYS = ["월", "화", "수", "목", "금", "토", "일"] as const;
type Schedule = ContractExtraction["schedule"];

// 판정에 쓰이는 값은 카드로 크게 보여주고, 고칠 때만 입력 칸을 연다 (설문지처럼 보이지 않게)
type CardKey = "wage" | "schedule" | "period" | "probation" | "holidayPay" | "leave";
const CARD_KEYS: CardKey[] = ["wage", "schedule", "period", "probation", "holidayPay", "leave"];
// 카드마다 보는 필드 경로. 카드의 '완료'를 누르면 이 경로에 붙은 "잘 안 보였어요" 표시를 지운다.
const CARD_PATHS: Record<CardKey, string[]> = {
  wage: ["wage.amount", "wage.type", "wage.other_pay", "wage.overtime_included"],
  schedule: ["schedule", "daily_work_hours", "daily_schedule"],
  period: ["contract_period"],
  probation: ["probation"],
  holidayPay: ["wage.weekly_holiday_pay"],
  leave: [],
};
// field가 path 자신이거나 그 아래 값인지 (schedule 아래에 schedule[0].break_minutes)
const under = (field: string, path: string) =>
  field === path || field.startsWith(`${path}.`) || field.startsWith(`${path}[`);

const WAGE_TYPE: Record<string, string> = { hourly: "시급", daily: "일급", monthly: "월급", other: "기타" };
const HOLIDAY_PAY: Record<string, string> = {
  separate: "따로 준다고 적혀 있어요",
  included: "에 포함이라고 적혀 있어요", // 앞에 급여 형태(시급, 월급, 일급)를 붙인다
  none: "없다고 적혀 있어요",
};
const WAGE_PLACEHOLDER: Record<string, string> = { hourly: "예: 10320", daily: "예: 90000", monthly: "예: 2200000" };
// 월급·일급은 시간당 금액으로 바꿔서 점검한다. 그때 필요한 두 가지를 더 묻는다 (rules/wage-basis.ts).
const isConverted = (type: ContractExtraction["wage"]["type"]) => type === "monthly" || type === "daily";

// 예 / 아니요 / 모름 세 가지를 고르는 칸의 값
const triValue = (v: boolean | null | undefined) => (v == null ? "" : v ? "yes" : "no");
const fromTri = (v: string) => (v === "" ? null : v === "yes");

// 입력 칸은 16px(iOS 자동 확대 방지), 높이 44px 이상. 안쪽 여백과 폭은 쓰는 곳마다 정한다(같은 속성 클래스가 겹치지 않게)
const inputBase =
  "min-h-11 squircle-xl border border-zinc-300 bg-white text-body outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const inputClass = `${inputBase} mt-1 w-full px-3 py-2`;
// 필수인데 아직 답하지 않은 것: 노란색(확인 필요)과 구분해 파란색으로
const REQUIRED_BADGE = "rounded-full bg-blue-100 px-2 py-0.5 text-caption font-semibold text-blue-700";

function toNumber(value: string): number | null {
  if (value.trim() === "") return null;
  const n = Number(value.replaceAll(",", ""));
  return Number.isFinite(n) ? n : null;
}

function toText(value: string): string | null {
  return value === "" ? null : value;
}

function formatDate(d: string | null): string | null {
  return d ? d.replaceAll("-", ".") : null;
}

// 같은 시간에 일하는 요일을 묶는다: 월·수·금 10:00–15:00
function scheduleGroups(schedule: Schedule) {
  const sorted = [...schedule].sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day));
  const groups = new Map<string, { days: string[]; time: string; rest: string }>();
  for (const e of sorted) {
    const key = `${e.start}|${e.end}|${e.break_minutes}`;
    // 자정을 넘기면 "다음 날"을 붙이고, 그 시간을 하루 몇 시간으로 계산하는지도 보여 준다 (schedule-hours.ts)
    const group = groups.get(key) ?? {
      days: [],
      time: timeRangeText(e),
      rest: [e.break_minutes == null ? "휴게시간 적혀 있지 않음" : `휴게 ${e.break_minutes}분`, dayWorkText(e)]
        .filter(Boolean)
        .join(" · "),
    };
    group.days.push(e.day);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function ConfirmScreen({ state, onChange, isSample, onChecked, onBack, check, text = REVIEW_TEXT, step }: Props) {
  const [loading, setLoading] = useState(false);
  const rememberScroll = useHideWhileWorking(loading); // 점검하는 동안 이 화면을 감추고, 실패하면 보던 자리로
  const [error, setError] = useState<string | null>(null);
  const [othersOpen, setOthersOpen] = useState(false);
  const c = state.contract;

  const set = (patch: Partial<ContractExtraction>) => onChange({ ...state, contract: { ...c, ...patch } });

  const isLow = (path: string) => c.low_confidence_fields.some((f) => under(f, path));
  const evidence = (path: string) => c.evidence.find((e) => under(e.field, path))?.quote;

  const fixed = c.schedule_fixed !== false;
  // 요일 없이 적힌 하루 근무 시각 (일용직 등). 요일별 일정이 없을 때만 쓴다 (rules/helpers.ts의 dailyWorkOf)
  const dailyTimes =
    c.schedule.length === 0 && c.daily_schedule != null && spanMinutes(c.daily_schedule) != null ? c.daily_schedule : null;
  const converted = isConverted(c.wage.type);
  const daily = c.wage.type === "daily";
  const wageLabel = c.wage.type && c.wage.type !== "other" ? WAGE_TYPE[c.wage.type] : "급여";
  const BLURRY = "잘 안 보였어요. 계약서와 같은지 확인해 주세요.";

  // 하루가 12시간을 넘거나 시작과 종료가 같은 근무일: 오전·오후를 잘못 넣었을 수 있어 확인받는다.
  // 긴 근무가 맞다면 카드의 '완료'를 누를 때 거둔다. 그 뒤에 시간을 다시 바꾸면 key가 달라져 다시 뜬다.
  const [confirmedTimes, setConfirmedTimes] = useState<string | null>(null);
  // 요일별 일정이 없으면 요일 없이 적힌 하루 근무 시각을 같은 기준으로 본다
  const timeWarning =
    c.schedule.length === 0 ? dailyTimesWarning(c.daily_schedule) : fixed ? scheduleWarning(c.schedule) : null;
  const timeWarningShown = timeWarning != null && (timeWarning.mustFix || timeWarning.key !== confirmedTimes);

  // 카드마다 확인이 필요한 이유 (없으면 null)
  const attention: Record<CardKey, string | null> = {
    wage:
      c.wage.amount == null
        ? "금액을 못 찾았어요. 계약서를 보고 입력해 주세요."
        : c.wage.type == null
          ? "시급인지 월급인지 못 찾았어요. 급여 형태를 골라야 금액을 점검할 수 있어요."
          : converted && (c.wage.other_pay == null || c.wage.overtime_included == null)
            ? `${WAGE_TYPE[c.wage.type]}은 시간당 금액으로 바꿔서 점검해요. 따로 받는 수당이 있는지, 연장근로수당이 포함된 금액인지 골라 주세요.`
            : isLow("wage.amount") || isLow("wage.type") || isLow("wage.other_pay") || isLow("wage.overtime_included")
              ? BLURRY
              : null,
    schedule: timeWarningShown
      ? timeWarning.text
      : fixed
      ? c.schedule.length === 0
        ? state.weeklyHours !== "" || dailyTimes != null || (daily && c.daily_work_hours != null)
          ? null
          : "근무 요일과 시간을 못 찾았어요. 계약서에 있다면 추가해 주세요."
        : timeWarningShown
          ? timeWarning.text
          : isLow("schedule")
            ? BLURRY
            : null
      : state.weeklyHours === ""
        ? "근무 시간이 주마다 달라요. 4주 동안 평균 일주일에 몇 시간 일하는지 입력해 주세요."
        : null,
    period:
      c.contract_period.start == null && c.contract_period.indefinite !== true
        ? "계약 시작일을 못 찾았어요."
        : isLow("contract_period")
          ? BLURRY
          : null,
    probation:
      c.probation.exists === true && (c.probation.months == null || c.probation.wage_rate == null)
        ? "수습 기간이나 수습 중 급여 비율을 못 찾았어요."
        : isLow("probation")
          ? BLURRY
          : null,
    holidayPay: isLow("wage.weekly_holiday_pay") ? BLURRY : null,
    leave: null,
  };
  const attentionCount = CARD_KEYS.filter((k) => attention[k]).length;

  // 확인이 필요한 카드를 위로. 고치는 도중에 순서가 바뀌면 헷갈리니 처음 한 번만 정한다.
  const [order] = useState(() => [...CARD_KEYS].sort((a, b) => Number(!attention[a]) - Number(!attention[b])));
  // 값이 비어 있어 입력이 필요한 카드는 처음부터 열어 둔다
  const [editing, setEditing] = useState<Set<CardKey>>(
    () =>
      new Set(
        CARD_KEYS.filter(
          (k) =>
            (k === "wage" &&
              (c.wage.amount == null ||
                c.wage.type == null ||
                (converted && (c.wage.other_pay == null || c.wage.overtime_included == null)))) ||
            (k === "schedule" && (!fixed || c.schedule.length === 0)) ||
            (k === "period" && attention.period != null && c.contract_period.start == null) ||
            (k === "probation" && attention.probation != null && !isLow("probation")),
        ),
      ),
  );
  // 사용자가 계약서와 맞춰 본 카드는 "잘 안 보였어요" 표시를 지운다(카드가 흰색으로 돌아가고 확인 필요 개수가 준다).
  // 맞춰 봤다고 보는 때: 카드의 '완료'를 눌렀을 때, 급여 카드의 '계약서의 금액과 같아요'에 체크했을 때.
  // 값이 비어서 뜬 안내("못 찾았어요")는 값을 채워야 사라진다.
  const lowWithout = (k: CardKey) =>
    c.low_confidence_fields.filter((f) => !CARD_PATHS[k].some((path) => under(f, path)));

  const toggle = (k: CardKey) => {
    const closing = editing.has(k);
    setEditing((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
    if (closing) set({ low_confidence_fields: lowWithout(k) });
    if (closing && k === "schedule" && timeWarning && !timeWarning.mustFix) setConfirmedTimes(timeWarning.key);
  };

  async function submit() {
    rememberScroll();
    setLoading(true);
    setError(null);
    try {
      const input = checkInputOf(state);
      const result = check
        ? await check(input)
        : await checkContract(input.contract, input.weeklyHours, input.minor, isSample);
      onChecked(result, input);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  function setSchedule(schedule: Schedule) {
    set({ schedule });
  }

  function setDailySchedule(patch: Partial<NonNullable<ContractExtraction["daily_schedule"]>>) {
    set({ daily_schedule: { start: null, end: null, break_minutes: null, ...c.daily_schedule, ...patch } });
  }

  // 요일별 일정이 없을 때 근무 일정 카드에 보여 줄 한 줄: "하루 8시간 · 주 40시간"
  // 근무 시각이 있으면 하루 근로시간은 시각으로 계산해 아래 dailyTimesValue에 보여 준다.
  const hoursSummary =
    [
      daily && !dailyTimes && c.daily_work_hours != null ? `하루 ${c.daily_work_hours}시간` : null,
      state.weeklyHours !== "" ? `주 ${state.weeklyHours}시간` : null,
    ]
      .filter(Boolean)
      .join(" · ") || null;

  // 요일 없이 적힌 근무 시각: "09:00–18:00" 아래에 "요일 정해지지 않음 · 휴게 60분 · 하루 8시간 근무"
  const dailyTimesValue = dailyTimes && (
    <span className="block">
      {!fixed && "스케줄 근무 · "}
      <span className="whitespace-nowrap tabular-nums">{timeRangeText(dailyTimes)}</span>
      <span className="block text-body-sm text-zinc-500">
        {[
          fixed ? "요일 정해지지 않음" : null,
          dailyTimes.break_minutes == null ? "휴게시간 적혀 있지 않음" : `휴게 ${dailyTimes.break_minutes}분`,
          dayWorkText(dailyTimes),
          state.weeklyHours !== "" ? `주 ${state.weeklyHours}시간` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </span>
  );

  // 요일별 일정이 없을 때 묻는 하루 근무 시각과 휴게시간. 일용직처럼 근무일을 그때그때 정하는 계약에 쓴다.
  const dailyTimesInput = c.schedule.length === 0 && (
    <div>
      <p className="text-body-sm text-zinc-600">요일 없이 근무 시각만 적혀 있다면</p>
      <div
        className={`mt-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-1 gap-y-2 squircle-xl p-2 ${
          isLow("daily_schedule") || timeWarningShown ? "bg-amber-50 ring-1 ring-amber-300" : "bg-zinc-50"
        }`}
      >
        <input
          aria-label="근무 시작"
          type="time"
          className={inputClass + " mt-0 min-w-0 px-1"}
          value={c.daily_schedule?.start ?? ""}
          onChange={(e) => setDailySchedule({ start: toText(e.target.value) })}
        />
        <input
          aria-label="근무 종료"
          type="time"
          className={inputClass + " mt-0 min-w-0 px-1"}
          value={c.daily_schedule?.end ?? ""}
          onChange={(e) => setDailySchedule({ end: toText(e.target.value) })}
        />
        <label className="col-span-2 flex items-center gap-2 text-body-sm text-zinc-600">
          휴게
          <input
            inputMode="numeric"
            placeholder="적혀 있지 않음"
            className={`${inputBase} w-36 px-2`}
            value={c.daily_schedule?.break_minutes ?? ""}
            onChange={(e) => setDailySchedule({ break_minutes: toNumber(e.target.value) })}
          />
          분
        </label>
      </div>
    </div>
  );

  // 일급은 하루 근로시간으로 나눠 시간당 금액을 구한다. 요일별 일정도 근무 시각도 없을 때만 직접 묻는다.
  const dailyHoursInput = daily && !dailyTimes && (
    <Labeled label="하루에 몇 시간 일하나요? (휴게시간 제외)">
      <input
        className={inputClass}
        inputMode="decimal"
        placeholder="예: 8"
        value={c.daily_work_hours ?? ""}
        onChange={(e) => set({ daily_work_hours: toNumber(e.target.value) })}
      />
    </Labeled>
  );

  const cards: Record<CardKey, ReactNode> = {
    wage: (
      <ReviewCard
        icon={Coins}
        title="급여"
        attention={attention.wage}
        evidence={evidence("wage.amount")}
        editing={editing.has("wage")}
        onToggle={() => toggle("wage")}
        value={
          c.wage.amount == null ? (
            <Missing>금액 못 찾음</Missing>
          ) : (
            <>
              <span className="mr-2 text-body font-semibold text-zinc-500">
                {c.wage.type ? WAGE_TYPE[c.wage.type] : "급여"}
              </span>
              {formatWon(c.wage.amount)}
              {converted && (
                <span className="mt-1 block text-body-sm text-zinc-500">
                  따로 받는 수당 {c.wage.other_pay == null ? "모름" : c.wage.other_pay ? "있음" : "없음"} · 연장근로수당{" "}
                  {c.wage.overtime_included == null ? "모름" : c.wage.overtime_included ? "포함" : "포함 안 됨"}
                </span>
              )}
            </>
          )
        }
        editor={
          <>
            <Labeled label="급여 형태">
              <select
                className={inputClass}
                value={c.wage.type ?? ""}
                onChange={(e) =>
                  set({ wage: { ...c.wage, type: toText(e.target.value) as ContractExtraction["wage"]["type"] } })
                }
              >
                <option value="">모름</option>
                <option value="hourly">시급</option>
                <option value="daily">일급</option>
                <option value="monthly">월급</option>
                <option value="other">기타</option>
              </select>
            </Labeled>
            <Labeled label="금액 (원)">
              <input
                className={inputClass}
                inputMode="numeric"
                placeholder={WAGE_PLACEHOLDER[c.wage.type ?? ""] ?? "예: 10320"}
                value={c.wage.amount ?? ""}
                onChange={(e) => set({ wage: { ...c.wage, amount: toNumber(e.target.value) } })}
              />
            </Labeled>
            {converted && (
              <>
                <Labeled label="식대·교통비·상여금 같은 수당을 따로 받나요?">
                  <select
                    className={inputClass}
                    value={triValue(c.wage.other_pay)}
                    onChange={(e) => set({ wage: { ...c.wage, other_pay: fromTri(e.target.value) } })}
                  >
                    <option value="">모름</option>
                    <option value="no">따로 받는 수당이 없어요</option>
                    <option value="yes">따로 받는 수당이 있어요</option>
                  </select>
                </Labeled>
                <Labeled label="위 금액에 연장·야간·휴일근로수당이 포함돼 있나요?">
                  <select
                    className={inputClass}
                    value={triValue(c.wage.overtime_included)}
                    onChange={(e) => set({ wage: { ...c.wage, overtime_included: fromTri(e.target.value) } })}
                  >
                    <option value="">모름</option>
                    <option value="no">포함돼 있지 않아요</option>
                    <option value="yes">포함돼 있어요</option>
                  </select>
                </Labeled>
                <p className="text-caption text-zinc-500">
                  계약서에 &lsquo;포괄임금&rsquo;, &lsquo;제수당 포함&rsquo;, &lsquo;연장수당 포함&rsquo;이라고 적혀 있으면 포함된 거예요.
                </p>
              </>
            )}
          </>
        }
      >
        <label
          className={`mt-4 block squircle-xl p-3 text-body font-semibold transition ${
            state.wageConfirmed ? "bg-blue-50 text-blue-800" : "bg-white text-zinc-900 ring-1 ring-blue-300"
          }`}
        >
          <span className="flex items-center gap-2">
            <input
              id="wage-confirm"
              type="checkbox"
              className="size-5 accent-blue-600"
              checked={state.wageConfirmed}
              onChange={(e) =>
                onChange({
                  ...state,
                  wageConfirmed: e.target.checked,
                  contract: e.target.checked ? { ...c, low_confidence_fields: lowWithout("wage") } : c,
                })
              }
            />
            계약서의 금액과 같아요
            <span className={REQUIRED_BADGE}>필수</span>
          </span>
          {!state.wageConfirmed && (
            // 쉼표 뒤에서만 줄이 바뀌게 두 묶음으로 나눈다 ("점검할 수 / 있어요"로 끊기지 않게)
            <span className="mt-1 block pl-7 text-body-sm text-zinc-600">
              <span className="inline-block text-balance">숫자를 잘못 읽을 수 있어서,</span>{" "}
              <span className="inline-block text-balance">체크해야 점검할 수 있어요.</span>
            </span>
          )}
        </label>
      </ReviewCard>
    ),

    schedule: (
      <ReviewCard
        icon={Clock}
        title="근무 일정"
        attention={attention.schedule}
        evidence={evidence("schedule")}
        editing={editing.has("schedule")}
        onToggle={() => toggle("schedule")}
        value={
          dailyTimesValue ? (
            dailyTimesValue
          ) : !fixed ? (
            hoursSummary ? (
              `스케줄 근무 · ${hoursSummary}`
            ) : (
              <Missing>스케줄 근무</Missing>
            )
          ) : c.schedule.length === 0 ? (
            hoursSummary ?? <Missing>근무 일정 못 찾음</Missing>
          ) : (
            <span className="block space-y-1">
              {scheduleGroups(c.schedule).map((g) => (
                <span key={g.days.join()} className="block">
                  {/* 좁은 화면에서 "다음 날"과 종료 시각이 줄을 달리하지 않게 시간은 통째로 넘긴다 */}
                  {g.days.join("·")} <span className="whitespace-nowrap tabular-nums">{g.time}</span>
                  <span className="block text-body-sm text-zinc-500">{g.rest}</span>
                </span>
              ))}
            </span>
          )
        }
        editor={
          <>
            <label className="flex min-h-11 items-center gap-2 text-body">
              <input
                type="checkbox"
                className="size-5 accent-blue-600"
                checked={fixed}
                onChange={(e) => set({ schedule_fixed: e.target.checked })}
              />
              요일과 시간이 정해진 근무예요
            </label>
            {fixed ? (
              <>
                {c.schedule.map((entry, i) => (
                  <div
                    key={i}
                    className={`grid grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-x-1 gap-y-2 squircle-xl p-2 ${
                      isLow(`schedule[${i}]`) || (timeWarningShown && needsTimeCheck(entry))
                        ? "bg-amber-50 ring-1 ring-amber-300"
                        : "bg-zinc-50"
                    }`}
                  >
                    <select
                      aria-label="요일"
                      className={`${inputBase} w-full px-1`}
                      value={entry.day}
                      onChange={(e) =>
                        setSchedule(c.schedule.map((s, j) => (j === i ? { ...s, day: e.target.value as typeof s.day } : s)))
                      }
                    >
                      {DAYS.map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                    <input
                      aria-label="시작"
                      type="time"
                      className={inputClass + " mt-0 min-w-0 px-1"}
                      value={entry.start ?? ""}
                      onChange={(e) =>
                        setSchedule(c.schedule.map((s, j) => (j === i ? { ...s, start: toText(e.target.value) } : s)))
                      }
                    />
                    <input
                      aria-label="종료"
                      type="time"
                      className={inputClass + " mt-0 min-w-0 px-1"}
                      value={entry.end ?? ""}
                      onChange={(e) =>
                        setSchedule(c.schedule.map((s, j) => (j === i ? { ...s, end: toText(e.target.value) } : s)))
                      }
                    />
                    {/* 시간 칸 폭을 지키려고 가로는 36px, 세로는 44px */}
                    <button
                      aria-label="이 근무일 삭제"
                      className="flex h-11 w-9 items-center justify-center text-zinc-500"
                      onClick={() => setSchedule(c.schedule.filter((_, j) => j !== i))}
                    >
                      <X aria-hidden className="size-5" />
                    </button>
                    <label className="col-span-4 flex items-center gap-2 text-body-sm text-zinc-600">
                      휴게
                      <input
                        inputMode="numeric"
                        placeholder="적혀 있지 않음"
                        className={`${inputBase} w-36 px-2`}
                        value={entry.break_minutes ?? ""}
                        onChange={(e) =>
                          setSchedule(
                            c.schedule.map((s, j) => (j === i ? { ...s, break_minutes: toNumber(e.target.value) } : s)),
                          )
                        }
                      />
                      분
                    </label>
                  </div>
                ))}
                <button
                  className="flex min-h-11 w-full items-center justify-center gap-1 squircle-xl border border-dashed border-zinc-300 text-body-sm font-semibold text-zinc-600 active:bg-zinc-50"
                  onClick={() => {
                    const used = new Set(c.schedule.map((s) => s.day));
                    const day = DAYS.find((d) => !used.has(d)) ?? "월";
                    const last = c.schedule[c.schedule.length - 1] ?? c.daily_schedule;
                    setSchedule([
                      ...c.schedule,
                      { day, start: last?.start ?? null, end: last?.end ?? null, break_minutes: last?.break_minutes ?? null },
                    ]);
                  }}
                >
                  <Plus aria-hidden className="size-4" />
                  근무일 추가
                </button>
                {c.schedule.length === 0 && (
                  <>
                    {dailyTimesInput}
                    <Labeled label="요일이 정해져 있지 않다면, 일주일에 몇 시간 일하나요?">
                      <input
                        className={inputClass}
                        inputMode="decimal"
                        placeholder="예: 40"
                        value={state.weeklyHours}
                        onChange={(e) => onChange({ ...state, weeklyHours: e.target.value })}
                      />
                    </Labeled>
                    {dailyHoursInput}
                  </>
                )}
              </>
            ) : (
              <>
                {dailyTimesInput}
                <Labeled
                  label="4주 동안 평균 일주일에 몇 시간 일하나요?"
                  note="4주 합계가 60시간 이상(주 평균 15시간 이상)이면 주휴수당 대상이에요."
                >
                  <input
                    className={inputClass}
                    inputMode="decimal"
                    placeholder="예: 16"
                    value={state.weeklyHours}
                    onChange={(e) => onChange({ ...state, weeklyHours: e.target.value })}
                  />
                </Labeled>
                {dailyHoursInput}
              </>
            )}
          </>
        }
      />
    ),

    period: (
      <ReviewCard
        icon={CalendarRange}
        title="계약기간"
        attention={attention.period}
        evidence={evidence("contract_period")}
        editing={editing.has("period")}
        onToggle={() => toggle("period")}
        value={
          c.contract_period.start == null && c.contract_period.indefinite !== true ? (
            <Missing>시작일 못 찾음</Missing>
          ) : (
            <span className="tabular-nums">
              {formatDate(c.contract_period.start) ?? "시작일 모름"} –{" "}
              {c.contract_period.indefinite ? "기간 정함 없음" : (formatDate(c.contract_period.end) ?? "종료일 모름")}
            </span>
          )
        }
        editor={
          <>
            <Labeled label="시작일">
              <input
                type="date"
                className={inputClass}
                value={c.contract_period.start ?? ""}
                onChange={(e) => set({ contract_period: { ...c.contract_period, start: toText(e.target.value) } })}
              />
            </Labeled>
            <label className="flex min-h-11 items-center gap-2 text-body">
              <input
                type="checkbox"
                className="size-5 accent-blue-600"
                checked={c.contract_period.indefinite === true}
                onChange={(e) =>
                  set({
                    contract_period: {
                      ...c.contract_period,
                      indefinite: e.target.checked,
                      end: e.target.checked ? null : c.contract_period.end,
                    },
                  })
                }
              />
              기간을 정하지 않은 계약이에요
            </label>
            {c.contract_period.indefinite !== true && (
              <Labeled label="종료일">
                <input
                  type="date"
                  className={inputClass}
                  value={c.contract_period.end ?? ""}
                  onChange={(e) => set({ contract_period: { ...c.contract_period, end: toText(e.target.value) } })}
                />
              </Labeled>
            )}
          </>
        }
      />
    ),

    probation: (
      <ReviewCard
        icon={Sprout}
        title="수습"
        attention={attention.probation}
        evidence={evidence("probation")}
        editing={editing.has("probation")}
        onToggle={() => toggle("probation")}
        value={
          c.probation.exists !== true
            ? "수습 없음"
            : [
                c.probation.months != null ? `${c.probation.months}개월` : "기간 모름",
                c.probation.wage_rate != null ? `급여 ${formatPercent(c.probation.wage_rate)}` : "급여 비율 모름",
              ].join(" · ")
        }
        editor={
          <>
            <label className="flex min-h-11 items-center gap-2 text-body">
              <input
                type="checkbox"
                className="size-5 accent-blue-600"
                checked={c.probation.exists === true}
                onChange={(e) =>
                  set({
                    probation: e.target.checked
                      ? { ...c.probation, exists: true }
                      : { exists: false, months: null, wage_rate: null },
                  })
                }
              />
              수습 기간이 있어요
            </label>
            {c.probation.exists === true && (
              <div className="grid grid-cols-2 gap-3">
                <Labeled label="기간 (개월)">
                  <input
                    className={inputClass}
                    inputMode="numeric"
                    value={c.probation.months ?? ""}
                    onChange={(e) => set({ probation: { ...c.probation, months: toNumber(e.target.value) } })}
                  />
                </Labeled>
                <Labeled label="수습 중 급여 (%)">
                  <input
                    className={inputClass}
                    inputMode="numeric"
                    placeholder="예: 90"
                    // 89.5%를 90으로 보여주면 사용자가 확인한 값과 판정에 쓰는 값이 달라진다
                    value={c.probation.wage_rate == null ? "" : Math.round(c.probation.wage_rate * 10_000) / 100}
                    onChange={(e) => {
                      const pct = toNumber(e.target.value);
                      set({ probation: { ...c.probation, wage_rate: pct == null ? null : pct / 100 } });
                    }}
                  />
                </Labeled>
              </div>
            )}
          </>
        }
      />
    ),

    holidayPay: (
      <ReviewCard
        icon={CalendarCheck}
        title="주휴수당"
        attention={attention.holidayPay}
        evidence={evidence("wage.weekly_holiday_pay")}
        editing={editing.has("holidayPay")}
        onToggle={() => toggle("holidayPay")}
        value={
          c.wage.weekly_holiday_pay
            ? `${c.wage.weekly_holiday_pay === "included" ? wageLabel : ""}${HOLIDAY_PAY[c.wage.weekly_holiday_pay]}`
            : "계약서에 언급 없음"
        }
        editor={
          <select
            aria-label="주휴수당"
            className={inputClass}
            value={c.wage.weekly_holiday_pay ?? ""}
            onChange={(e) =>
              set({
                wage: {
                  ...c.wage,
                  weekly_holiday_pay: toText(e.target.value) as ContractExtraction["wage"]["weekly_holiday_pay"],
                },
              })
            }
          >
            <option value="">언급 없음</option>
            <option value="separate">따로 준다고 적혀 있음</option>
            <option value="included">{wageLabel}에 포함이라고 적혀 있음</option>
            <option value="none">없다고 적혀 있음</option>
          </select>
        }
      />
    ),

    leave: (
      <ReviewCard
        icon={TreePalm}
        title="휴일과 휴가"
        attention={attention.leave}
        editing={editing.has("leave")}
        onToggle={() => toggle("leave")}
        value={
          <span className="block space-y-1 text-body">
            <YesNo yes={c.weekly_holiday.mentioned}>주휴일(쉬는 날)</YesNo>
            <YesNo yes={c.annual_leave_mentioned}>연차유급휴가</YesNo>
          </span>
        }
        editor={
          <>
            <label className="flex min-h-11 items-center gap-2 text-body">
              <input
                type="checkbox"
                className="size-5 accent-blue-600"
                checked={c.weekly_holiday.mentioned}
                onChange={(e) => set({ weekly_holiday: { ...c.weekly_holiday, mentioned: e.target.checked } })}
              />
              주휴일(쉬는 날)이 적혀 있어요
            </label>
            <label className="flex min-h-11 items-center gap-2 text-body">
              <input
                type="checkbox"
                className="size-5 accent-blue-600"
                checked={c.annual_leave_mentioned}
                onChange={(e) => set({ annual_leave_mentioned: e.target.checked })}
              />
              연차유급휴가가 적혀 있어요
            </label>
          </>
        }
      />
    ),
  };

  const others: { label: string; value: string | null; low: boolean; onChange: (v: string | null) => void }[] = [
    { label: "근무 장소", value: c.workplace, low: isLow("workplace"), onChange: (v) => set({ workplace: v }) },
    {
      label: "업무 내용",
      value: c.job_description,
      low: isLow("job_description"),
      onChange: (v) => set({ job_description: v }),
    },
    {
      label: "임금 구성항목",
      value: c.wage_components,
      low: isLow("wage_components"),
      onChange: (v) => set({ wage_components: v }),
    },
    {
      label: "임금 지급일",
      value: c.pay_method.payday,
      low: isLow("pay_method.payday"),
      onChange: (v) => set({ pay_method: { ...c.pay_method, payday: v } }),
    },
    {
      label: "임금 지급방법",
      value: c.pay_method.method,
      low: isLow("pay_method.method"),
      onChange: (v) => set({ pay_method: { ...c.pay_method, method: v } }),
    },
  ];
  const othersMissing = others.filter((o) => o.value == null).length;

  return (
    // 점검하는 동안에는 이 화면을 감춘다. 덮개(WorkingScreen, body에 뜬다) 아래에서 스크롤되며 꺼진 점검하기 버튼이 비치지 않게
    <div className={loading ? "hidden" : undefined}>
      {loading && <WorkingScreen title={text.working} steps={CHECK_STEPS} expectedSeconds={8} />}
      <ScreenHeader title={text.title} onBack={loading ? undefined : onBack} step={step} />

      <div className="mb-6">
        <p className="text-title3">{text.lead}</p>
        <p className="mt-1 text-body text-zinc-600">
          <Sentences text={text.body} />
        </p>
        {attentionCount > 0 && (
          <p className="mt-3 flex items-center gap-2 text-body-sm font-semibold text-amber-800">
            <TriangleAlert aria-hidden className="size-4" />
            확인이 필요한 항목 {attentionCount}개
          </p>
        )}
        {c.low_confidence_fields.length >= 3 && (
          <p className="mt-3 squircle-2xl bg-amber-50 px-4 py-3 text-body text-amber-900">
            <Sentences text="잘 안 보이는 항목이 있어요. 노란 카드를 직접 확인해 주세요." />
          </p>
        )}
      </div>

      <AgeQuestion value={state.minor} onChange={(minor) => onChange({ ...state, minor })} />

      <ul className="mt-4 space-y-4">
        {order.map((k) => (
          <li key={k}>{cards[k]}</li>
        ))}
      </ul>

      <div className="mt-4 overflow-hidden squircle-2xl bg-white ring-1 ring-zinc-200">
        <button
          className="flex min-h-14 w-full items-center justify-between gap-2 px-4 py-3 text-left active:bg-zinc-50"
          onClick={() => setOthersOpen(!othersOpen)}
          aria-expanded={othersOpen}
        >
          <span>
            <span className="text-headline">나머지 항목</span>
            <span className="ml-2 text-body-sm text-zinc-500">
              {othersMissing > 0 ? `못 찾은 항목 ${othersMissing}개` : "근무 장소, 업무 내용 등"}
            </span>
          </span>
          <ChevronDown aria-hidden className={`size-5 text-zinc-400 transition-transform ${othersOpen ? "rotate-180" : ""}`} />
        </button>
        {othersOpen && (
          <div className="animate-screen-in space-y-3 border-t border-zinc-100 p-4">
            {others.map((o) => (
              <Labeled key={o.label} label={o.label} note={o.low ? BLURRY : o.value == null ? "계약서에서 못 찾았어요" : undefined}>
                <input
                  className={inputClass + (o.low || o.value == null ? " border-amber-300 bg-amber-50" : "")}
                  value={o.value ?? ""}
                  onChange={(e) => o.onChange(toText(e.target.value))}
                />
              </Labeled>
            ))}
          </div>
        )}
      </div>

      <div className="sticky bottom-0 z-10 -mx-5 mt-8 space-y-2 border-t border-zinc-100 bg-white/95 px-5 pt-3 pb-4 backdrop-blur">
        {error && <ErrorBox>{error}</ErrorBox>}
        {!state.wageConfirmed && (
          <button
            type="button"
            className="w-full py-1 text-center text-body-sm text-blue-700 underline underline-offset-2"
            onClick={() => {
              const box = document.getElementById("wage-confirm");
              box?.closest("label")?.scrollIntoView({ behavior: "smooth", block: "center" });
              box?.focus({ preventScroll: true });
            }}
          >
            급여 카드의 &lsquo;계약서의 금액과 같아요&rsquo;를 체크해 주세요 (필수)
          </button>
        )}
        {state.minor == null && (
          <button
            type="button"
            className="w-full py-1 text-center text-body-sm text-blue-700 underline underline-offset-2"
            onClick={() => document.getElementById("age-question")?.scrollIntoView({ behavior: "smooth", block: "center" })}
          >
            나이를 골라 주세요 (필수)
          </button>
        )}
        <PrimaryButton arrow disabled={!state.wageConfirmed || state.minor == null || loading} onClick={submit}>
          {text.submit}
        </PrimaryButton>
      </div>
    </div>
  );
}

// 계약서에는 없는 정보라 직접 묻는다. 18세 미만이면 근로시간·야간 근로·서류 기준(R7)을 더 본다.
function AgeQuestion({ value, onChange }: { value: boolean | null; onChange: (minor: boolean) => void }) {
  const option = (minor: boolean, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={value === minor}
      onClick={() => onChange(minor)}
      className={`min-h-11 flex-1 squircle-xl px-3 py-2 text-body font-semibold transition active:scale-[0.98] ${
        value === minor ? "bg-blue-600 text-white" : "bg-white text-zinc-700 ring-1 ring-zinc-300"
      }`}
    >
      {label}
    </button>
  );

  return (
    <section
      id="age-question"
      className={`scroll-mt-6 squircle-2xl bg-white p-4 shadow-sm ring-1 ${value == null ? "ring-blue-300" : "ring-zinc-200"}`}
    >
      <h2 className="flex items-center gap-2 text-body-sm font-semibold text-zinc-500">
        나이
        <span className={REQUIRED_BADGE}>필수</span>
      </h2>
      <p className="mt-1 text-headline text-zinc-900">근무를 시작하는 날, 만 18세 미만인가요?</p>
      <div role="radiogroup" aria-label="만 18세 미만인지" className="mt-3 flex gap-2">
        {option(true, "18세 미만이에요")}
        {option(false, "18세 이상이에요")}
      </div>
      {value === true && (
        <p className="mt-3 text-body-sm text-zinc-600">
          18세 미만은 일할 수 있는 시간과 필요한 서류가 따로 있어서 함께 확인해 드려요.
        </p>
      )}
    </section>
  );
}

// AI가 읽은 값 한 덩어리. 평소에는 값만 크게 보이고, "수정"을 누르면 입력 칸이 열린다.
function ReviewCard({
  icon: Icon,
  title,
  value,
  evidence,
  attention,
  editing,
  onToggle,
  editor,
  children,
}: {
  icon: LucideIcon;
  title: string;
  value: ReactNode;
  evidence?: string;
  attention: string | null;
  editing: boolean;
  onToggle: () => void;
  editor: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section
      className={`squircle-2xl p-4 shadow-sm ring-1 ${attention ? "bg-amber-50/70 ring-amber-300" : "bg-white ring-zinc-200"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-body-sm font-semibold text-zinc-500">
          <Icon aria-hidden className="size-4" />
          {title}
        </h2>
        {/* 보이는 알약은 30px, 누르는 영역은 바깥 8px씩 더해 46px. 음수 여백으로 줄 높이는 그대로 */}
        <button onClick={onToggle} aria-expanded={editing} className="group -my-2 -mr-2 p-2">
          <span
            className={`block rounded-full px-3 py-1 text-body-sm font-semibold transition group-active:scale-95 ${
              editing ? "bg-blue-600 text-white" : "bg-zinc-100 text-zinc-700"
            }`}
          >
            {editing ? "완료" : "수정"}
          </span>
        </button>
      </div>

      <div className="mt-1 text-title2 text-zinc-900">{value}</div>
      {evidence && <p className="mt-2 text-caption text-zinc-500">계약서: “{evidence}”</p>}
      {attention && (
        <p className="mt-2 flex gap-2 text-body text-amber-800">
          <span className="flex h-[1lh] shrink-0 items-center">
            <TriangleAlert aria-hidden className="size-4" />
          </span>
          <span>
            <Sentences text={attention} />
          </span>
        </p>
      )}

      {editing && <div className="mt-4 animate-screen-in space-y-3 border-t border-zinc-200/70 pt-4">{editor}</div>}
      {children}
    </section>
  );
}

// 안내문을 문장마다 줄을 나눠 보여 준다. 문장 중간에서 줄이 바뀌지 않고, 한 문장이 두 줄이 되면 길이를 비슷하게 맞춘다.
function Sentences({ text }: { text: string }) {
  const parts = text.split(". ");
  return parts.map((part, i) => (
    <span key={part} className="block text-balance">
      {i < parts.length - 1 ? `${part}.` : part}
    </span>
  ));
}

function Labeled({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <div>
      <label className="block text-body-sm text-zinc-600">
        {label}
        {children}
      </label>
      {note && <p className="mt-1 text-caption text-amber-800">{note}</p>}
    </div>
  );
}

function Missing({ children }: { children: ReactNode }) {
  return <span className="text-amber-700">{children}</span>;
}

function YesNo({ yes, children }: { yes: boolean; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2 font-semibold">
      {yes ? (
        <Check aria-hidden className="size-4 text-green-600" />
      ) : (
        <X aria-hidden className="size-4 text-zinc-400" />
      )}
      {children}
      <span className="font-normal text-zinc-500">{yes ? "적혀 있음" : "안 보임"}</span>
    </span>
  );
}
