// 월급·일급 계약서 시험 문서와, AI가 읽은 값·판정이 맞는지 확인하는 기준.
// 실제 월급·일급 계약서가 없어서 지어낸 가게와 이름으로 만들었다. 사진은 make-images.ts가 이 내용으로 그린다.
// 모두 2026년 계약이고 2026년 최저시급은 10,320원이다. 주 40시간이면 한 달 기준 시간은 209시간(2,156,880원)이다.
import type { ContractExtraction } from "../../lib/contract-schema";
import type { CheckResult, Status } from "../../rules";

export type Check = { name: string; pass: boolean; got: string };

export type WageCase = {
  id: string;
  title: string; // 무엇을 보려는 문서인지
  html: string;
  read: (c: ContractExtraction) => Check[]; // AI가 읽은 값
  judged: (r: CheckResult) => Check[]; // 읽은 값 그대로 점검했을 때의 판정
};

const eq = (name: string, got: unknown, want: unknown): Check => ({ name, pass: got === want, got: String(got) });
const status = (r: CheckResult, id: string, want: Status): Check =>
  eq(`${id} 판정 ${want}`, r.results.find((x) => x.id === id)?.status, want);

const PAGE_STYLE = `
  * { box-sizing: border-box; }
  body { margin: 0; width: 794px; height: 1123px; padding: 56px 64px; background: #fff; color: #111;
    font-family: "Apple SD Gothic Neo", "Pretendard", "Malgun Gothic", sans-serif; font-size: 15px; line-height: 1.7; position: relative; }
  h1 { text-align: center; font-size: 30px; letter-spacing: 14px; margin: 28px 0 24px; }
  .badge { position: absolute; top: 28px; right: 40px; border: 1.5px solid #c62828; color: #c62828; font-weight: 700; font-size: 11px; padding: 3px 9px; border-radius: 4px; }
  .item { margin: 12px 0; } .item b { font-weight: 700; } .item div { padding-left: 20px; }
  .date { text-align: center; margin: 34px 0 22px; }
  table { width: 100%; border-collapse: collapse; } td, th { border: 1px solid #333; padding: 7px 10px; font-size: 14px; }
  th { background: #ececec; font-weight: 700; }
`;

type Doc = {
  title?: string;
  employer: string;
  worker: string;
  period: string;
  place: string;
  job: string;
  hours: string[]; // 근로일과 근로시간 아래 줄들
  wage: string[]; // 임금 아래 줄들
  holiday?: string;
};

function contractPage(d: Doc): string {
  const lines = (list: string[]) => list.map((l) => `<div>- ${l}</div>`).join("");
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${PAGE_STYLE}</style></head><body>
    <div class="badge">시험용 · 실제 문서 아님</div>
    <h1>${d.title ?? "근로계약서"}</h1>
    <p><b>${d.employer}</b>(이하 "사업주"라 함)과(와) <b>${d.worker}</b>(이하 "근로자"라 함)은 다음과 같이 근로계약을 체결한다.</p>
    <div class="item"><b>1. 근로계약기간 :</b> ${d.period}</div>
    <div class="item"><b>2. 근무장소 :</b> ${d.place}</div>
    <div class="item"><b>3. 업무의 내용 :</b> ${d.job}</div>
    <div class="item"><b>4. 근로일 및 근로시간</b>${lines(d.hours)}</div>
    <div class="item"><b>5. 임금</b>${lines(d.wage)}
      <div>- 임금지급일 : 매월 10일 (휴일의 경우는 전일 지급)</div><div>- 지급방법 : 근로자 명의 예금통장에 입금</div></div>
    <div class="item"><b>6. 주휴일 :</b> ${d.holiday ?? "매주 일요일"}</div>
    <div class="item"><b>7. 연차유급휴가 :</b> 근로기준법에서 정하는 바에 따라 부여함</div>
    <div class="item"><b>8. 기타 :</b> 이 계약에 정함이 없는 사항은 근로기준법령에 의함</div>
    <div class="date">2025년 12월 22일</div>
    <table><tr><th style="width:18%">사업주</th><td>${d.employer} &nbsp; 대표 한지우 (서명)</td></tr><tr><th>근로자</th><td>${d.worker} (서명)</td></tr></table>
  </body></html>`;
}

const OFFICE = {
  employer: "주식회사 새봄기획",
  worker: "이서준",
  period: "2026년 1월 2일부터 2026년 12월 31일까지",
  place: "새봄기획 사무실 (서울특별시 마포구 월드컵로 000)",
  job: "사무 보조 및 자료 정리",
  hours: ["근로일 : 매주 월요일부터 금요일까지 (주 5일)", "근로시간 : 09:00 ~ 18:00", "휴게시간 : 12:00 ~ 13:00"],
};

const fullTime = (c: ContractExtraction): Check[] => [
  eq("근무일 5일", c.schedule.length, 5),
  eq("월요일 09:00 시작", c.schedule.find((e) => e.day === "월")?.start, "09:00"),
  eq("휴게 60분", c.schedule[0]?.break_minutes, 60),
];

export const CASES: WageCase[] = [
  {
    id: "w1-monthly-plain",
    title: "월급, 수당 없음, 최저임금 이상 (2,200,000원 ÷ 209시간 = 10,526원)",
    html: contractPage({ ...OFFICE, wage: ["월급 : 2,200,000원", "상여금 : 없음", "기타 수당 : 없음"] }),
    read: (c) => [
      eq("급여 형태 monthly", c.wage.type, "monthly"),
      eq("월급 2,200,000원", c.wage.amount, 2_200_000),
      eq("따로 받는 수당 없음", c.wage.other_pay, false),
      eq("연장근로수당 포함 아님", c.wage.overtime_included, false),
      ...fullTime(c),
    ],
    judged: (r) => [status(r, "R1", "ok"), status(r, "R3", "ok")],
  },
  {
    id: "w2-monthly-low",
    title: "월급, 수당 없음, 최저임금 미달 (1,900,000원 ÷ 209시간 = 9,090원)",
    html: contractPage({ ...OFFICE, wage: ["월급 : 1,900,000원", "상여금 : 없음", "기타 수당 : 없음"] }),
    read: (c) => [
      eq("급여 형태 monthly", c.wage.type, "monthly"),
      eq("월급 1,900,000원", c.wage.amount, 1_900_000),
      eq("따로 받는 수당 없음", c.wage.other_pay, false),
      eq("연장근로수당 포함 아님", c.wage.overtime_included, false),
    ],
    judged: (r) => [status(r, "R1", "problem")],
  },
  {
    id: "w3-monthly-meal",
    title: "월급, 기본급과 식대가 나뉘어 적힘 → 기본급만 보면 미달이지만 단정하지 않는다",
    html: contractPage({
      ...OFFICE,
      wage: ["기본급 : 월 2,000,000원", "식대 : 월 200,000원 (매월 지급)", "상여금 : 없음", "월 지급액 합계 : 2,200,000원"],
    }),
    read: (c) => [
      eq("급여 형태 monthly", c.wage.type, "monthly"),
      eq("금액은 기본급 2,000,000원", c.wage.amount, 2_000_000),
      eq("따로 받는 수당 있음", c.wage.other_pay, true),
      eq("연장근로수당 포함 아님", c.wage.overtime_included, false),
    ],
    judged: (r) => [status(r, "R1", "check")],
  },
  {
    id: "w4-monthly-inclusive",
    title: "월급, 연장·야간·휴일근로수당 포함(포괄임금) → 넘어도 단정하지 않는다",
    html: contractPage({
      ...OFFICE,
      wage: [
        "월 급여 : 2,600,000원",
        "위 월 급여에는 연장·야간·휴일근로수당 등 제수당이 포함되어 있으며, 근로자는 이에 동의한다. (포괄임금)",
        "상여금 : 없음",
      ],
    }),
    read: (c) => [
      eq("급여 형태 monthly", c.wage.type, "monthly"),
      eq("월급 2,600,000원", c.wage.amount, 2_600_000),
      eq("연장근로수당 포함", c.wage.overtime_included, true),
    ],
    judged: (r) => [status(r, "R1", "check")],
  },
  {
    id: "w5-daily-weekend",
    title: "일급, 요일·시간 정해짐, 최저임금 미달 (80,000원 ÷ 8시간 = 10,000원)",
    html: contractPage({
      title: "일용근로계약서",
      employer: "한빛웨딩홀",
      worker: "박도윤",
      period: "2026년 3월 7일부터 2026년 8월 30일까지",
      place: "한빛웨딩홀 (경기도 수원시 팔달구 효원로 000)",
      job: "예식 진행 보조 및 연회장 서빙",
      hours: ["근로일 : 매주 토요일, 일요일", "근로시간 : 09:00 ~ 18:00", "휴게시간 : 13:00 ~ 14:00"],
      wage: ["일급 : 80,000원", "주휴수당 : 별도 지급", "기타 수당 : 없음"],
      holiday: "매주 월요일",
    }),
    read: (c) => [
      eq("급여 형태 daily", c.wage.type, "daily"),
      eq("일급 80,000원", c.wage.amount, 80_000),
      eq("따로 받는 수당 없음", c.wage.other_pay, false),
      eq("근무일 2일", c.schedule.length, 2),
      eq("주휴수당 따로 지급", c.wage.weekly_holiday_pay, "separate"),
    ],
    judged: (r) => [status(r, "R1", "problem"), status(r, "R3", "ok")],
  },
  {
    id: "w6-daily-no-days",
    title: "일급, 근무 요일 없이 하루 시간만 적힘 (100,000원 ÷ 8시간 = 12,500원)",
    html: contractPage({
      title: "일용근로계약서",
      employer: "푸른물류 김포센터",
      worker: "최하린",
      period: "2026년 4월 1일부터 2026년 9월 30일까지",
      place: "푸른물류 김포센터 (경기도 김포시 고촌읍 아라육로 000)",
      job: "택배 상품 분류 및 포장",
      hours: [
        "근로일 : 회사와 협의하여 정한 날 (주마다 다름)",
        "근로시간 : 09:00 ~ 18:00 (1일 8시간)",
        "휴게시간 : 12:00 ~ 13:00",
      ],
      wage: ["일당 : 100,000원 (주휴수당 포함)", "기타 수당 : 없음"],
      holiday: "근로기준법에 따라 부여함",
    }),
    read: (c) => [
      eq("급여 형태 daily", c.wage.type, "daily"),
      eq("일급 100,000원", c.wage.amount, 100_000),
      eq("하루 근로시간 8시간", c.daily_work_hours, 8),
      eq("요일별 일정은 비움", c.schedule.length, 0),
      // 요일 없이 적힌 근무 시각과 휴게시간도 읽는다 (예전에는 버려져서 휴게시간·필수 기재사항이 "안 보여요"로 나왔다)
      eq("하루 근무 시작 09:00", c.daily_schedule?.start, "09:00"),
      eq("하루 근무 종료 18:00", c.daily_schedule?.end, "18:00"),
      eq("휴게 60분", c.daily_schedule?.break_minutes, 60),
      eq("주휴수당 포함", c.wage.weekly_holiday_pay, "included"),
    ],
    judged: (r) => [status(r, "R1", "ok"), status(r, "R4", "ok"), status(r, "R5", "ok")],
  },
];
