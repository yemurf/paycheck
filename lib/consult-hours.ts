// 고용노동부 고객상담센터(1350)에 지금 전화할 수 있는지, 아니면 언제부터 되는지.
// 상담시간은 평일 오전 9시~오후 6시(공휴일 제외, 정책브리핑 korea.kr 안내). 판단은 사용자 기기 시간대와 상관없이 한국 시간으로 한다.

export const CONSULT_PHONE = "1350";
// 상담시간이 아닐 때 대신 남길 수 있는 곳: 고용노동부 민원마당 > 민원신청 > 빠른인터넷상담 (100자 이내 질문, 1~2일 안에 답변)
export const CONSULT_ONLINE_URL = "https://www.moel.go.kr/minwon/fastcounsel/fastcounselList.do";

const OPEN_HOUR = 9;
const CLOSE_HOUR = 18;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

// 평일에 걸리는 공휴일. 주말과 겹치는 날은 어차피 쉬는 날이라 적지 않는다(대체공휴일은 적는다).
// 출처: 한국천문연구원 달력자료(월력요항). 해가 바뀌기 전에 다음 해 목록을 더한다. 목록에 없는 해는 주말만 쉬는 날로 본다.
export const HOLIDAYS = new Set([
  "2026-12-25", // 기독탄신일
  "2027-01-01", // 신정
  "2027-02-08", // 설날 연휴
  "2027-02-09", // 대체공휴일(설날)
  "2027-03-01", // 삼일절
  "2027-05-03", // 대체공휴일(노동절, 2027년부터 공휴일)
  "2027-05-05", // 어린이날
  "2027-05-13", // 부처님오신날
  "2027-07-19", // 대체공휴일(제헌절, 2027년부터 공휴일)
  "2027-08-16", // 대체공휴일(광복절)
  "2027-09-14", // 추석 연휴
  "2027-09-15", // 추석
  "2027-09-16", // 추석 연휴
  "2027-10-04", // 대체공휴일(개천절)
  "2027-10-11", // 대체공휴일(한글날)
  "2027-12-27", // 대체공휴일(기독탄신일)
]);

export type ConsultStatus = { open: true } | { open: false; next: string };

// 한국 시간 날짜를 UTC 자리에 담아 다룬다 (getUTC*로 읽으면 한국 시간 값이 나온다)
const dateKey = (d: Date) => d.toISOString().slice(0, 10);
const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;
const isWorkday = (d: Date) => !isWeekend(d) && !HOLIDAYS.has(dateKey(d));

export function consultStatus(now: Date): ConsultStatus {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  const hour = kst.getUTCHours();
  if (isWorkday(kst) && hour >= OPEN_HOUR && hour < CLOSE_HOUR) return { open: true };

  // 다음에 상담이 열리는 날: 오늘이 평일이고 아직 9시 전이면 오늘, 아니면 다음 평일
  const today = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()));
  let days = isWorkday(today) && hour < OPEN_HOUR ? 0 : 1;
  let skippedHoliday = false;
  while (!isWorkday(new Date(today.getTime() + days * DAY_MS))) {
    if (HOLIDAYS.has(dateKey(new Date(today.getTime() + days * DAY_MS)))) skippedHoliday = true;
    days++;
  }
  const next = new Date(today.getTime() + days * DAY_MS);
  const weekday = `${WEEKDAYS[next.getUTCDay()]}요일`;

  // 오늘·내일은 그대로, 주말만 건너뛰면 요일로("월요일"), 공휴일을 건너뛰면 헷갈리지 않게 날짜까지 적는다
  const when =
    days === 0
      ? "오늘"
      : days === 1
        ? "내일"
        : skippedHoliday
          ? `${next.getUTCMonth() + 1}월 ${next.getUTCDate()}일 ${weekday}`
          : weekday;
  return { open: false, next: `${when} 오전 ${OPEN_HOUR}시부터 통화할 수 있어요.` };
}
