import { z } from "zod";
import { parseDate, parseTime, spanMinutes } from "../rules/helpers";

// PRD 8장 "추출 데이터" 스키마. 모든 값은 null 허용(못 읽으면 null).
// evidence는 PRD 예시의 { "wage.amount": "..." } 맵 대신 배열로 받는다.
// 구조화 출력은 고정 키 객체만 강제할 수 있어서다.

const DAYS = ["월", "화", "수", "목", "금", "토", "일"] as const;

// 월급·일급 점검에 쓰는 값의 설명. 저장·점검용 스키마와 모델에게 보내는 스키마(ModelExtractionSchema)가 같이 쓴다.
const OTHER_PAY_DESC =
  "amount에 넣은 금액과 별도로 매달 주는 수당(식대, 교통비, 상여금, 직책수당 등)이 계약서에 적혀 있으면 true, 적혀 있지 않으면 false. 연장·야간·휴일근로수당과 주휴수당은 세지 않는다. '상여금: 없음'처럼 없다고 적힌 것도 false";
const OVERTIME_INCLUDED_DESC =
  "amount에 넣은 금액 안에 연장·야간·휴일근로수당이 포함돼 있다고 계약서에 적혀 있으면 true (포괄임금, '제수당 포함', 고정 연장수당 포함 등), 그런 말이 적혀 있지 않으면 false";
// 사용자가 확인 화면에서 "모름"을 고를 수 있어서 null도 받는다. null이면 조심스럽게 판정한다 (rules/wage-basis.ts)
const OtherPay = z.boolean().nullable().describe(OTHER_PAY_DESC);
const OvertimeIncluded = z.boolean().nullable().describe(OVERTIME_INCLUDED_DESC);
const DailyWorkHours = z
  .number()
  .nullable()
  .describe(
    "근무 요일 없이 하루 근로시간만 적혀 있을 때('1일 8시간', 요일 없이 '09:00~18:00, 휴게 1시간' 등) 휴게시간을 뺀 하루 근로시간. 시간 단위 숫자이고 7시간 30분이면 7.5. schedule에 요일별로 적었거나 적혀 있지 않으면 null",
  );
// 일용직처럼 근무 요일 없이 시각만 적힌 계약의 하루 근무 시각 (rules/helpers.ts의 dailyWorkOf)
const DAILY_SCHEDULE_DESC =
  "근무 요일 없이 근무 시각만 적혀 있을 때('근로일: 협의하여 정한 날, 근로시간 09:00~18:00, 휴게 12:00~13:00' 등) 그 시작·종료 시각과 휴게시간. schedule에 요일별로 적었으면 쓰지 않는다";
const BREAK_DESC = "휴게시간(분). '12:00~13:00'이나 '1시간'이면 60. 적혀 있지 않으면 null";
const DailySchedule = z.object({
  start: z.string().nullable().describe("HH:MM, 24시간제"),
  end: z.string().nullable().describe("HH:MM, 24시간제"),
  break_minutes: z.number().int().nullable().describe(BREAK_DESC),
});

export const ContractExtractionSchema = z.object({
  is_contract: z
    .boolean()
    .describe("사진이 근로계약서이면 true, 아니면 false"),
  contract_period: z.object({
    start: z.string().nullable().describe("YYYY-MM-DD"),
    end: z.string().nullable().describe("YYYY-MM-DD"),
    indefinite: z
      .boolean()
      .nullable()
      .describe("기간의 정함이 없는 계약이면 true"),
  }),
  workplace: z.string().nullable().describe("근무 장소"),
  job_description: z.string().nullable().describe("업무 내용"),
  wage: z.object({
    type: z
      .enum(["hourly", "daily", "monthly", "other"])
      .nullable()
      .describe(
        "임금을 정한 단위. 시급이면 hourly, 일급(일당)이면 daily, 월급이면 monthly, 주급·건당 등 그 밖이면 other. 시급을 적어 두고 '일급은 시급 × 근로시간'처럼 계산 방법만 설명한 계약서는 hourly",
      ),
    amount: z
      .number()
      .int()
      .nullable()
      .describe(
        "원 단위 정수. 월급·일급에서 기본급과 수당이 나뉘어 적혀 있으면 기본급만 넣고, 나뉘어 있지 않으면 적힌 월급·일급을 그대로 넣는다",
      ),
    weekly_holiday_pay: z
      .enum(["separate", "included", "none"])
      .nullable()
      .describe(
        "주휴수당을 따로 준다고 적혀 있으면 separate, '시급에 주휴수당 포함'처럼 시급·일급·월급에 포함이라고 적혀 있으면 included, '주휴수당 없음/미지급'이면 none, 언급 없으면 null",
      ),
    // 아래 둘은 월급·일급을 시간당 금액으로 바꿀 때 쓴다 (rules/wage-basis.ts).
    // 예전에 저장한 계약에는 없는 값이라 없어도 되게(optional) 둔다. 없거나 null이면 "모름"으로 보고 조심스럽게 판정한다.
    other_pay: OtherPay.optional(),
    overtime_included: OvertimeIncluded.optional(),
  }),
  wage_components: z.string().nullable().describe("임금 구성항목 원문 요약"),
  probation: z.object({
    exists: z.boolean().nullable(),
    months: z.number().nullable(),
    wage_rate: z
      .number()
      .nullable()
      .describe("수습 중 지급 비율. 90%면 0.9"),
  }),
  schedule: z.array(
    z.object({
      day: z.enum(DAYS),
      start: z.string().nullable().describe("HH:MM, 24시간제"),
      end: z.string().nullable().describe("HH:MM, 24시간제"),
      break_minutes: z.number().int().nullable(),
    }),
  ),
  schedule_fixed: z
    .boolean()
    .nullable()
    .describe("요일·시간이 정해져 있으면 true, '스케줄 근무'처럼 주마다 다르면 false"),
  // 일급을 시간당 금액으로 바꿀 때, 요일별 근무시간이 없으면 이 값으로 나눈다. 예전에 저장한 계약에는 없다.
  daily_work_hours: DailyWorkHours.optional(),
  // 요일 없이 적힌 하루 근무 시각. 요일별 일정이 없을 때만 쓴다. 예전에 저장한 계약에는 없다.
  daily_schedule: DailySchedule.nullable().optional().describe(DAILY_SCHEDULE_DESC),
  weekly_holiday: z.object({
    mentioned: z.boolean(),
    day: z.enum(DAYS).nullable(),
  }),
  annual_leave_mentioned: z.boolean(),
  pay_method: z.object({
    payday: z.string().nullable(),
    method: z.string().nullable(),
  }),
  deduction_notes: z
    .array(z.string())
    .describe("'3.3%', '사업소득', '프리랜서', '업무위탁' 등 공제·계약 형태 관련 문구 원문"),
  evidence: z
    .array(
      z.object({
        field: z.string().describe("필드 경로. 예: wage.amount, schedule[0].start"),
        quote: z.string().describe("계약서에 적힌 원문 구절 그대로"),
      }),
    )
    .describe("값을 채운 필드마다 근거가 된 원문 구절"),
  low_confidence_fields: z
    .array(z.string())
    .describe("흐리거나 손글씨라 확실하지 않은 필드 경로"),
});

export type ContractExtraction = z.infer<typeof ContractExtractionSchema>;

// 점검·저장 API가 받는 계약 내용. 모양은 위와 같고, 있을 수 없는 값을 걸러낸다.
// 걸러내지 않으면 휴게 1,000분이 "근로시간 0분 → 문제 없음"처럼 정상 판정으로 이어진다.
// 모델에게 보내는 스키마에는 영향이 없게 따로 둔다. 문구는 확인 화면에 그대로 보인다.
const DAY_MINUTES = 24 * 60;
const MAX_WAGE = 1_000_000_000; // 이보다 큰 급여는 잘못 들어온 값으로 본다
const MAX_PROBATION_MONTHS = 120;

export const CheckableContractSchema = ContractExtractionSchema.superRefine((c, ctx) => {
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });

  const { start, end } = c.contract_period;
  const startDate = parseDate(start);
  const endDate = parseDate(end);
  if (start != null && !startDate) issue(["contract_period", "start"], "계약 시작일이 달력에 없는 날짜예요. 다시 확인해 주세요.");
  if (end != null && !endDate) issue(["contract_period", "end"], "계약 종료일이 달력에 없는 날짜예요. 다시 확인해 주세요.");
  if (startDate && endDate && endDate < startDate) {
    issue(["contract_period", "end"], "계약 종료일이 시작일보다 앞서 있어요. 다시 확인해 주세요.");
  }

  const amount = c.wage.amount;
  if (amount != null && (amount < 0 || amount > MAX_WAGE)) issue(["wage", "amount"], "급여 금액을 다시 확인해 주세요.");

  const { months, wage_rate } = c.probation;
  if (months != null && (months < 0 || months > MAX_PROBATION_MONTHS)) {
    issue(["probation", "months"], "수습 기간을 다시 확인해 주세요.");
  }
  // 비율은 0.9처럼 0~1로 받는다. 90이 들어오면 "급여 그대로"으로 읽힌다.
  if (wage_rate != null && (wage_rate < 0 || wage_rate > 1)) {
    issue(["probation", "wage_rate"], "수습 중 급여 비율은 0~100% 사이로 입력해 주세요.");
  }

  const dailyHours = c.daily_work_hours;
  if (dailyHours != null && (dailyHours <= 0 || dailyHours > 24)) {
    issue(["daily_work_hours"], "하루 근무 시간을 다시 확인해 주세요.");
  }

  const ds = c.daily_schedule;
  if (ds != null) {
    if ((ds.start != null && parseTime(ds.start) == null) || (ds.end != null && parseTime(ds.end) == null)) {
      issue(["daily_schedule"], "하루 근무 시각을 다시 확인해 주세요.");
    } else if (ds.start != null && parseTime(ds.start) === parseTime(ds.end)) {
      issue(["daily_schedule"], "근무 시작과 종료 시각이 같아요. 다시 확인해 주세요.");
    } else if (ds.break_minutes != null) {
      const span = spanMinutes(ds);
      if (ds.break_minutes < 0 || ds.break_minutes > DAY_MINUTES) {
        issue(["daily_schedule", "break_minutes"], "휴게시간을 다시 확인해 주세요.");
      } else if (span != null && ds.break_minutes >= span) {
        issue(["daily_schedule", "break_minutes"], "휴게시간이 근무시간보다 길어요. 다시 확인해 주세요.");
      }
    }
  }

  c.schedule.forEach((entry, i) => {
    if ((entry.start != null && parseTime(entry.start) == null) || (entry.end != null && parseTime(entry.end) == null)) {
      issue(["schedule", i], `${entry.day}요일 근무 시간을 다시 확인해 주세요.`);
      return;
    }
    // 시작과 종료가 같으면 자정을 넘긴 24시간 근무로 계산된다. 잘못 넣은 값으로 보고 다시 받는다.
    if (entry.start != null && parseTime(entry.start) === parseTime(entry.end)) {
      issue(["schedule", i], `${entry.day}요일 근무 시작과 종료 시각이 같아요. 다시 확인해 주세요.`);
      return;
    }
    const rest = entry.break_minutes;
    if (rest == null) return;
    const span = spanMinutes(entry);
    if (rest < 0 || rest > DAY_MINUTES) {
      issue(["schedule", i, "break_minutes"], `${entry.day}요일 휴게시간을 다시 확인해 주세요.`);
    } else if (span != null && rest >= span) {
      issue(["schedule", i, "break_minutes"], `${entry.day}요일 휴게시간이 근무시간보다 길어요. 다시 확인해 주세요.`);
    }
  });
});

// 점검·저장·고치기 요청의 모양 (POST /api/check, POST /api/results, PUT /api/results/:id). 세 API가 같은 값을 받는다:
// 사용자가 확인한 계약 내용, 평소 주 근로시간(모르면 null), 18세 미만인지. 판정 결과는 받지 않는다(서버가 다시 판정한다).
export const CheckRequestSchema = z.object({
  contract: CheckableContractSchema,
  weeklyHours: z.number().min(0).max(168).nullable().optional(),
  minor: z.boolean().optional(),
});

// 위 검사에 걸렸을 때 사용자에게 보여줄 문구. 모양이 틀린 요청(직접 만든 요청 등)이면 null.
export function firstIssueMessage(error: z.ZodError): string | null {
  return error.issues.find((i) => i.code === "custom")?.message ?? null;
}

// 모델에게 보내는 스키마.
// 구조화 출력은 null 허용(union) 필드를 16개까지만 받는데 위 스키마는 22개라 400 오류가 난다.
// 그래서 글자 필드 11개는 "모르면 빈 문자열"로 받고, fromModelExtraction에서 null로 되돌린다 (남는 null 허용 필드는 12개).
// daily_schedule도 모델에게는 null 없이 늘 채우게 하고(시각은 빈 문자열), 아무것도 없으면 fromModelExtraction에서 null로 바꾼다.
// 위에서 없어도 되게(optional) 둔 값도 모델에게는 꼭 채우게 한다. 수당 두 값은 "모름" 없이 적혀 있는지만 답하게 한다
// (모름을 허용하면 그런 말이 없는 평범한 계약서에도 모름이라고 답해서, 판정이 필요 이상으로 "확인이 필요해요"가 된다).
const text = (desc?: string) =>
  z
    .string()
    .describe(`${desc ? `${desc}. ` : ""}적혀 있지 않거나 읽을 수 없으면 빈 문자열`);

const base = ContractExtractionSchema.shape;

export const ModelExtractionSchema = ContractExtractionSchema.extend({
  contract_period: base.contract_period.extend({
    start: text("YYYY-MM-DD"),
    end: text("YYYY-MM-DD"),
  }),
  workplace: text("근무 장소"),
  job_description: text("업무 내용"),
  wage: base.wage.extend({
    other_pay: z.boolean().describe(OTHER_PAY_DESC),
    overtime_included: z.boolean().describe(OVERTIME_INCLUDED_DESC),
  }),
  daily_work_hours: DailyWorkHours,
  daily_schedule: z
    .object({
      start: text("HH:MM, 24시간제"),
      end: text("HH:MM, 24시간제"),
      break_minutes: z.number().int().nullable().describe(BREAK_DESC),
    })
    .describe(DAILY_SCHEDULE_DESC),
  wage_components: text("임금 구성항목 원문 요약"),
  schedule: z.array(
    base.schedule.element.extend({
      start: text("HH:MM, 24시간제"),
      end: text("HH:MM, 24시간제"),
    }),
  ),
  pay_method: z.object({
    payday: text(),
    method: text(),
  }),
});

export type ModelExtraction = z.infer<typeof ModelExtractionSchema>;

const orNull = (s: string) => (s.trim() === "" ? null : s);
// 달력에 없는 날짜나 없는 시각은 못 읽은 것으로 돌린다. 확인 화면에서 사용자가 직접 넣게 된다.
const dateOrNull = (s: string) => (parseDate(s) ? s : null);
const timeOrNull = (s: string) => (parseTime(s) != null ? s : null);

// 요일별 일정을 읽었거나 하루 근무 시각이 하나도 없으면 null
function dailyScheduleOrNull(m: ModelExtraction): ContractExtraction["daily_schedule"] {
  if (m.schedule.length > 0) return null;
  const start = timeOrNull(m.daily_schedule.start);
  const end = timeOrNull(m.daily_schedule.end);
  const breakMinutes = m.daily_schedule.break_minutes;
  if (start == null && end == null && breakMinutes == null) return null;
  return { start, end, break_minutes: breakMinutes };
}

export function fromModelExtraction(m: ModelExtraction): ContractExtraction {
  return {
    ...m,
    contract_period: {
      ...m.contract_period,
      start: dateOrNull(m.contract_period.start),
      end: dateOrNull(m.contract_period.end),
    },
    workplace: orNull(m.workplace),
    job_description: orNull(m.job_description),
    wage_components: orNull(m.wage_components),
    schedule: m.schedule.map((s) => ({ ...s, start: timeOrNull(s.start), end: timeOrNull(s.end) })),
    daily_schedule: dailyScheduleOrNull(m),
    pay_method: {
      payday: orNull(m.pay_method.payday),
      method: orNull(m.pay_method.method),
    },
  };
}
