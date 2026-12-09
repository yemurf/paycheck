// 월급·일급 급여명세서 시험 문서와, AI가 읽은 값·대조 판정이 맞는지 확인하는 기준.
// 지어낸 가게와 이름으로 만들었다. 사진은 make-images.ts가 이 내용으로 그린다. (계약서 쪽 시험은 scripts/wage-types)
// 모두 2026년 6월에 일한 급여이고 2026년 최저시급은 10,320원이다.
//   월급: 주 40시간이면 한 달 기준 시간은 209시간(2,156,880원), 소수점까지 계산하면 2,152,458원이다.
//   일급: 하루 8시간이면 82,560원 이상이어야 한다. 2026년 6월은 토요일과 일요일이 4번씩이라 주말 근무일이 8일이다.
import type { PayslipExtraction } from "../../lib/payslip-schema";
import type { PayslipCheckResult } from "../../rules/payslip";
import type { ContractForPayslip } from "../../rules/payslip/types";
import type { Status } from "../../rules/types";

export type Check = { name: string; pass: boolean; got: string };

export type PayslipCase = {
  id: string;
  title: string; // 무엇을 보려는 문서인지
  html: string;
  contract: ContractForPayslip; // 대조 기준이 되는 저장한 계약 내용
  read: (p: PayslipExtraction) => Check[]; // AI가 읽은 값
  judged: (r: PayslipCheckResult) => Check[]; // 읽은 값 그대로 대조했을 때의 판정
};

const eq = (name: string, got: unknown, want: unknown): Check => ({ name, pass: got === want, got: String(got) });
const oneOf = (name: string, got: unknown, wants: unknown[]): Check => ({ name, pass: wants.includes(got), got: String(got) });
const status = (r: PayslipCheckResult, id: string, want: Status): Check =>
  eq(`${id} 판정 ${want}`, r.results.find((x) => x.id === id)?.status, want);
// 종류별 금액 합계
const amount = (p: PayslipExtraction, kind: PayslipExtraction["earnings"][number]["kind"]) =>
  p.earnings.filter((e) => e.kind === kind).reduce((a, e) => a + e.amount, 0);
const month = (p: PayslipExtraction) => `${p.work_month.year}-${p.work_month.month}`;

const PAGE_STYLE = `
  * { box-sizing: border-box; }
  body { margin: 0; width: 794px; height: 1123px; padding: 56px 56px; background: #fff; color: #111;
    font-family: "Apple SD Gothic Neo", "Pretendard", "Malgun Gothic", sans-serif; font-size: 15px; line-height: 1.6; position: relative; }
  h1 { text-align: center; font-size: 28px; letter-spacing: 10px; margin: 28px 0 6px; }
  .sub { text-align: center; margin-bottom: 22px; font-size: 16px; }
  .badge { position: absolute; top: 28px; right: 40px; border: 1.5px solid #c62828; color: #c62828; font-weight: 700; font-size: 11px; padding: 3px 9px; border-radius: 4px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 18px; } td, th { border: 1px solid #333; padding: 7px 10px; font-size: 14px; }
  th { background: #ececec; font-weight: 700; } td.n { text-align: right; font-variant-numeric: tabular-nums; }
  .foot { margin-top: 26px; text-align: center; }
`;

const won = (n: number) => n.toLocaleString("ko-KR");
type Line = [name: string, amount: number];
type Doc = {
  title?: string;
  employer: string;
  worker: string;
  info: [label: string, value: string][]; // 지급일, 근무일수, 근무시간처럼 위쪽 표에 적는 값
  earnings: Line[];
  deductions: Line[];
  method?: string[]; // 계산방법 칸
};

function payslipPage(d: Doc): string {
  const gross = d.earnings.reduce((a, [, n]) => a + n, 0);
  const deducted = d.deductions.reduce((a, [, n]) => a + n, 0);
  const rows = Array.from({ length: Math.max(d.earnings.length, d.deductions.length) }, (_, i) => {
    const e = d.earnings[i];
    const x = d.deductions[i];
    return `<tr><td>${e?.[0] ?? ""}</td><td class="n">${e ? won(e[1]) : ""}</td><td>${x?.[0] ?? ""}</td><td class="n">${x ? won(x[1]) : ""}</td></tr>`;
  }).join("");
  const info = d.info.map(([k, v]) => `<tr><th style="width:22%">${k}</th><td>${v}</td></tr>`).join("");
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${PAGE_STYLE}</style></head><body>
    <div class="badge">시험용 · 실제 문서 아님</div>
    <h1>${d.title ?? "임금명세서"}</h1>
    <div class="sub">2026년 6월분</div>
    <table><tr><th style="width:22%">사업장</th><td>${d.employer}</td></tr><tr><th>성명</th><td>${d.worker}</td></tr>${info}</table>
    <table>
      <tr><th colspan="2">지급 내역</th><th colspan="2">공제 내역</th></tr>
      <tr><th>항목</th><th style="width:22%">금액(원)</th><th>항목</th><th style="width:22%">금액(원)</th></tr>
      ${rows}
      <tr><th>지급 합계</th><td class="n">${won(gross)}</td><th>공제 합계</th><td class="n">${won(deducted)}</td></tr>
      <tr><th colspan="2">실지급액</th><td colspan="2" class="n"><b>${won(gross - deducted)}</b></td></tr>
    </table>
    ${d.method ? `<table><tr><th style="width:22%">계산방법</th><td>${d.method.join("<br>")}</td></tr></table>` : ""}
    <div class="foot">귀하의 노고에 감사드립니다. &nbsp; ${d.employer}</div>
  </body></html>`;
}

// ── 월급: 월~금 09:00~18:00(휴게 1시간) 주 40시간, 월급 2,200,000원 ──
const weekday = (day: "월" | "화" | "수" | "목" | "금") => ({ day, start: "09:00", end: "18:00", break_minutes: 60 });
const OFFICE_CONTRACT: ContractForPayslip = {
  contract_period: { start: "2026-01-02", end: "2026-12-31", indefinite: false },
  wage: { type: "monthly", amount: 2_200_000, weekly_holiday_pay: null, other_pay: false, overtime_included: false },
  probation: { exists: false, months: null, wage_rate: null },
  schedule: [weekday("월"), weekday("화"), weekday("수"), weekday("목"), weekday("금")],
  schedule_fixed: true,
};
const OFFICE = { employer: "주식회사 새봄기획", worker: "이서준" };
const INSURANCE: Line[] = [
  ["국민연금", 99_000],
  ["건강보험", 77_990],
  ["장기요양보험", 10_090],
  ["고용보험", 19_800],
  ["소득세", 23_870],
  ["지방소득세", 2_380],
];

// ── 일급: 토·일 09:00~18:00(휴게 1시간) 하루 8시간 주 16시간, 일급 100,000원, 주휴수당 따로 ──
const weekend = (day: "토" | "일") => ({ day, start: "09:00", end: "18:00", break_minutes: 60 });
const CAFE_CONTRACT: ContractForPayslip = {
  contract_period: { start: "2026-03-07", end: "2026-12-27", indefinite: false },
  wage: { type: "daily", amount: 100_000, weekly_holiday_pay: "separate", other_pay: false, overtime_included: false },
  probation: { exists: false, months: null, wage_rate: null },
  schedule: [weekend("토"), weekend("일")],
  schedule_fixed: true,
};
const CAFE = { employer: "카페 온결", worker: "박하린" };

export const CASES: PayslipCase[] = [
  {
    id: "p1-monthly-plain",
    title: "월급: 기본급만 있는 명세서. 근무시간 칸의 209시간은 월급 계산 기준 시간이다",
    contract: OFFICE_CONTRACT,
    html: payslipPage({
      ...OFFICE,
      info: [
        ["지급일", "2026년 7월 10일"],
        ["근무시간", "209시간"],
      ],
      earnings: [["기본급", 2_200_000]],
      deductions: INSURANCE,
    }),
    read: (p) => [
      eq("일한 달 2026-6", month(p), "2026-6"),
      eq("기본급 2,200,000", amount(p, "base"), 2_200_000),
      eq("시급을 만들어 내지 않음", p.hourly_wage, null),
      eq("일급을 만들어 내지 않음", p.daily_wage, null),
      eq("근무시간 209", p.work_hours, 209),
      eq("실지급액", p.net_pay, 2_200_000 - 233_130),
    ],
    judged: (r) => [status(r, "P1", "ok"), status(r, "P3", "ok"), status(r, "P4", "ok"), status(r, "P5", "ok"), status(r, "P7", "ok"), eq("덜 받은 금액 0", r.shortfall, 0)],
  },
  {
    id: "p2-monthly-meal",
    title: "월급: 기본급 2,000,000원 + 식대 200,000원. 식대를 더해야 계약서 월급과 최저임금 기준이 된다",
    contract: OFFICE_CONTRACT,
    html: payslipPage({
      ...OFFICE,
      info: [["지급일", "2026년 7월 10일"]],
      earnings: [
        ["기본급", 2_000_000],
        ["식대", 200_000],
      ],
      deductions: INSURANCE,
    }),
    read: (p) => [
      eq("기본급 2,000,000", amount(p, "base"), 2_000_000),
      eq("식대는 수당", amount(p, "allowance"), 200_000),
      eq("시급을 만들어 내지 않음", p.hourly_wage, null),
      eq("근무시간 없음", p.work_hours, null),
      eq("지급 합계", p.gross_total, 2_200_000),
    ],
    judged: (r) => [
      status(r, "P1", "ok"),
      status(r, "P3", "ok"),
      eq("근무시간 항목 없음", r.results.some((x) => x.id === "P4"), false),
      status(r, "P7", "ok"),
      eq("덜 받은 금액 0", r.shortfall, 0),
    ],
  },
  {
    id: "p3-monthly-low",
    title: "월급: 계약서 월급보다 200,000원 적은 기본급 + 연장근로수당. 연장수당으로 메워지지 않는다",
    contract: OFFICE_CONTRACT,
    html: payslipPage({
      ...OFFICE,
      info: [
        ["지급일", "2026년 7월 10일"],
        ["연장근로", "8시간"],
      ],
      earnings: [
        ["기본급", 2_000_000],
        ["연장근로수당", 123_840],
      ],
      deductions: INSURANCE,
      method: ["연장근로수당 : 8시간 × 10,320원 × 1.5"],
    }),
    read: (p) => [
      eq("기본급 2,000,000", amount(p, "base"), 2_000_000),
      eq("연장근로수당은 연장수당", amount(p, "overtime"), 123_840),
      // 연장근로 8시간을 한 달 근무시간으로 옮기면 안 된다
      eq("연장 8시간을 총 근무시간으로 적지 않음", p.work_hours, null),
      eq("일급을 만들어 내지 않음", p.daily_wage, null),
    ],
    judged: (r) => [status(r, "P1", "problem"), eq("덜 받은 금액 200,000", r.shortfall, 200_000)],
  },
  {
    id: "p4-daily-plain",
    title: "일급: 일급 100,000원 × 8일과 4주치 주휴수당이 맞게 들어 있다",
    contract: CAFE_CONTRACT,
    html: payslipPage({
      ...CAFE,
      info: [
        ["지급일", "2026년 7월 5일"],
        ["일급", "100,000원"],
        ["근무일수", "8일"],
      ],
      earnings: [
        ["기본급", 800_000],
        ["주휴수당", 160_000],
      ],
      deductions: [["고용보험", 8_640]],
      method: ["기본급 : 일급 100,000원 × 8일", "주휴수당 : 주 16시간 ÷ 40 × 8 × 12,500원 × 4주"],
    }),
    read: (p) => [
      eq("일급 100,000", p.daily_wage, 100_000),
      eq("근무일수 8", p.work_days, 8),
      // 계산방법의 12,500원은 일급을 시간으로 나눈 금액이라 시급으로 읽어도 틀리지 않는다
      oneOf("시급은 없거나 12,500", p.hourly_wage, [null, 12_500]),
      eq("기본급 800,000", amount(p, "base"), 800_000),
      eq("주휴수당 160,000", amount(p, "weekly_holiday"), 160_000),
    ],
    judged: (r) => [status(r, "P1", "ok"), status(r, "P2", "ok"), status(r, "P3", "ok"), status(r, "P4", "ok"), status(r, "P7", "ok"), eq("덜 받은 금액 0", r.shortfall, 0)],
  },
  {
    id: "p5-daily-low",
    title: "일급: '일당 90,000원'으로 계약서 일급보다 낮고 주휴수당이 없다",
    contract: CAFE_CONTRACT,
    html: payslipPage({
      ...CAFE,
      info: [
        ["지급일", "2026년 7월 5일"],
        ["일당", "90,000원"],
        ["출근일수", "8일"],
      ],
      earnings: [["일급여", 720_000]],
      deductions: [["고용보험", 6_480]],
    }),
    read: (p) => [
      eq("일당을 일급으로 읽음", p.daily_wage, 90_000),
      eq("출근일수 8", p.work_days, 8),
      eq("시급을 만들어 내지 않음", p.hourly_wage, null),
      eq("일급여는 기본급", amount(p, "base"), 720_000),
    ],
    // 일급 차이 10,000원 × 8일 = 80,000원, 주휴수당 4주치 (16 ÷ 40 × 8 × 11,250원) × 4 = 144,000원
    judged: (r) => [status(r, "P1", "problem"), status(r, "P2", "ok"), status(r, "P3", "problem"), eq("덜 받은 금액 224,000", r.shortfall, 224_000)],
  },
  {
    id: "p6-daily-labor",
    title: "일용직: 근로일수 1, 총 근무시간 0.00으로 적힌 하루치 명세서. 0시간을 일한 시간으로 계산하지 않는다",
    contract: {
      contract_period: { start: "2026-06-06", end: "2026-06-06", indefinite: false },
      wage: { type: "daily", amount: 78_700, weekly_holiday_pay: null, other_pay: false, overtime_included: false },
      probation: { exists: false, months: null, wage_rate: null },
      schedule: [],
      schedule_fixed: null,
      daily_schedule: { start: "09:00", end: "18:00", break_minutes: 60 },
    },
    html: payslipPage({
      title: "일용근로자 임금명세서",
      employer: "온결의원",
      worker: "최다온",
      info: [
        ["지급일", "2026년 6월 6일"],
        ["근로일수", "1"],
        ["총 근무시간", "0.00"],
      ],
      earnings: [["정상근로", 78_700]],
      deductions: [["고용보험", 700]],
    }),
    read: (p) => [
      eq("근로일수 1", p.work_days, 1),
      // 0으로 적힌 시간은 적힌 대로 0이거나 비워 둔다. 다른 숫자를 만들어 내면 안 된다
      oneOf("총 근무시간은 0이거나 없음", p.work_hours, [0, null]),
      eq("정상근로는 기본급", amount(p, "base"), 78_700),
      eq("시급을 만들어 내지 않음", p.hourly_wage, null),
      eq("실지급액 78,000", p.net_pay, 78_000),
    ],
    // 78,700원 ÷ 8시간 = 9,837원 < 10,320원. 하루 82,560원 이상이어야 해서 3,860원이 모자란다
    judged: (r) => [status(r, "P1", "problem"), status(r, "P3", "check"), status(r, "P5", "ok"), eq("덜 받은 금액 3,860", r.shortfall, 3_860)],
  },
];
