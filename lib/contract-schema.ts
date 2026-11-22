import { z } from "zod";
import { parseDate, parseTime, spanMinutes } from "../rules/helpers";

// PRD 8장 "추출 데이터" 스키마. 모든 값은 null 허용(못 읽으면 null).
// evidence는 PRD 예시의 { "wage.amount": "..." } 맵 대신 배열로 받는다.
// 구조화 출력은 고정 키 객체만 강제할 수 있어서다.

const DAYS = ["월", "화", "수", "목", "금", "토", "일"] as const;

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
    type: z.enum(["hourly", "daily", "monthly", "other"]).nullable(),
    amount: z.number().int().nullable().describe("원 단위 정수"),
    weekly_holiday_pay: z
      .enum(["separate", "included", "none"])
      .nullable()
      .describe(
        "주휴수당을 따로 준다고 적혀 있으면 separate, '시급에 주휴수당 포함'이면 included, '주휴수당 없음/미지급'이면 none, 언급 없으면 null",
      ),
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
  // 비율은 0.9처럼 0~1로 받는다. 90이 들어오면 "감액 없음"으로 읽힌다.
  if (wage_rate != null && (wage_rate < 0 || wage_rate > 1)) {
    issue(["probation", "wage_rate"], "수습 중 급여 비율은 0~100% 사이로 입력해 주세요.");
  }

  c.schedule.forEach((entry, i) => {
    if ((entry.start != null && parseTime(entry.start) == null) || (entry.end != null && parseTime(entry.end) == null)) {
      issue(["schedule", i], `${entry.day}요일 근무 시간을 다시 확인해 주세요.`);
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

// 위 검사에 걸렸을 때 사용자에게 보여줄 문구. 모양이 틀린 요청(직접 만든 요청 등)이면 null.
export function firstIssueMessage(error: z.ZodError): string | null {
  return error.issues.find((i) => i.code === "custom")?.message ?? null;
}

// 모델에게 보내는 스키마.
// 구조화 출력은 null 허용(union) 필드를 16개까지만 받는데 위 스키마는 19개라 400 오류가 난다.
// 그래서 글자 필드 9개는 "모르면 빈 문자열"로 받고, fromModelExtraction에서 null로 되돌린다.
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
    pay_method: {
      payday: orNull(m.pay_method.payday),
      method: orNull(m.pay_method.method),
    },
  };
}
