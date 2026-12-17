// 알바 소식 (/news, /news/[slug]). 1차는 이 파일 하나로 관리한다(docs/plan-home.md 7단계).
//
// 소식을 더할 때 지킬 것:
// - 공식 출처(정부 누리집, 보도자료, 국가법령정보센터, 정책브리핑)가 있는 소식만 올린다. 출처를 직접 열어 보고 확인한 날을 checkedOn에 적는다.
// - 확정되지 않은 것(정부 예산안, 계획)은 "예정"이라고 쓰고, when을 "예산안 기준"으로 두고, 본문에 바뀔 수 있다고 적는다.
// - 판정 기준과 같은 숫자(최저시급 등)는 rules/standards.ts에서 가져온다. 글에 숫자를 직접 쓰면 기준을 고칠 때 어긋난다.
// - slug는 주소에 들어가므로 영어 소문자와 숫자, 하이픈만 쓰고, 한 번 올린 소식의 slug는 바꾸지 않는다(공유한 링크가 깨진다).
// - 신청 기간이 지난 소식은 고치거나 지운다(지난 날짜를 앞으로 할 일처럼 두지 않는다). 홈에 최신 세 개가 걸리니 더 신경 쓴다.
// - 상세 화면에는 when이 보이지 않는다(목록 카드에만 있다). 언제부터·언제까지인지는 본문(body)에 꼭 적는다.
// - 늘 보는 안내 글(입사 서류 등)은 category를 비우고 hideOnHome을 켠다. 칩 "전체"에서만 보이고, 홈의 최신 소식을 밀어내지 않는다.
import { formatWon } from "../rules/helpers";
import { BREAK_WAIVABLE_WORK_MINUTES, MIN_WAGE_BY_YEAR, WEEKS_PER_MONTH } from "../rules/standards";

export const NEWS_CATEGORIES = ["바뀌는 법", "신청 · 신고", "청년 혜택"] as const;
export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

export type NewsItem = {
  slug: string;
  category?: NewsCategory; // 비우면 칩 "전체"에서만 보이고, 상세 머리줄에는 "알바 소식"이 적힌다(늘 보는 안내 글)
  title: string;
  summary: string; // 목록 카드와 상세의 "한 줄 요약"
  body: string[]; // 상세 본문. 문단마다 하나
  when: string; // 언제부터·언제 하는지. 목록과 상세의 작은 글씨 "바뀌는 법 · 2027년 1월 1일부터"
  postedOn: string; // 올린 날(YYYY-MM-DD). 홈의 "최신 소식"은 이 순서로 고른다
  checkedOn: string; // 출처를 열어 내용을 확인한 날(YYYY-MM-DD)
  // name은 버튼 "{name} 안내 보기"에 들어간다. date는 출처 글이 나온 날("2026. 8. 5."), 날짜가 없는 안내 페이지는 비운다
  source: { name: string; title: string; date?: string; url: string };
  action?: { label: string; href: string }; // 페이체크 안에서 이어서 할 일 (상세 아래 보조 버튼)
  hideOnHome?: boolean; // 켜면 홈의 "알바 소식" 섹션(latestNews)에 고르지 않는다. 늘 보는 안내 글이 새 소식을 밀어내지 않게
  isNew?: boolean; // 켜면 소식 목록과 홈의 알바 소식 섹션에서 제목 끝에 빨간 "N" 배지가 붙는다(화면 낭독기는 "새 소식")
};

const won = (n: number) => formatWon(n);

// ── 2027년 최저시급 ──
const WAGE_YEAR = 2027;
const NEW_WAGE = MIN_WAGE_BY_YEAR[WAGE_YEAR];
const OLD_WAGE = MIN_WAGE_BY_YEAR[WAGE_YEAR - 1];
const RAISE = NEW_WAGE - OLD_WAGE;
// 예: 하루 4시간, 주 4일(주 16시간). 주 15시간 이상이라 주휴시간(16 ÷ 40 × 8 = 3.2시간)도 같이 오른다.
const EXAMPLE_WEEKLY_HOURS = 16;
const EXAMPLE_PAID_WEEKLY_HOURS = EXAMPLE_WEEKLY_HOURS + (EXAMPLE_WEEKLY_HOURS / 40) * 8;
const EXAMPLE_MONTHLY_RAISE = Math.floor((RAISE * EXAMPLE_PAID_WEEKLY_HOURS * WEEKS_PER_MONTH) / 1000) * 1000;
// 주 40시간 일하는 월급(유급 주휴 포함 한 달 209시간). 고용노동부 보도자료의 월 환산액과 같다.
const MONTHLY_FULLTIME = NEW_WAGE * 209;

const BREAK_HOURS = BREAK_WAIVABLE_WORK_MINUTES / 60;

// 2026-12-10에 모든 출처를 열어 본문과 대조했다.
export const NEWS: NewsItem[] = [
  {
    slug: "break-time-4-hours",
    category: "바뀌는 법",
    title: `${BREAK_HOURS}시간 일하는 날은 쉬는 시간 없이 끝낼 수 있어요`,
    summary: "내가 먼저 쉬지 않겠다고 요청한 경우에만 그래요.",
    body: [
      `지금까지는 ${BREAK_HOURS}시간을 일해도 중간에 30분 이상 꼭 쉬어야 해서, 실제로는 ${BREAK_HOURS}시간 30분을 가게에 있어야 했어요. 2026년 12월 10일부터는 하루 근로시간이 딱 ${BREAK_HOURS}시간인 날, 내가 쉬지 않겠다고 직접 요청하면 휴게시간 없이 일하고 일찍 끝낼 수 있어요.`,
      "사장님이 내 요청 없이 휴게시간을 빼거나, 모든 직원을 똑같이 휴게 없이 일하게 할 수는 없어요. 요청은 그때그때 하는 게 원칙이에요. 입사할 때 근로계약서에 요청을 적어 둘 수도 있는데, 이때는 필요하면 요청을 철회할 수 있다고 같이 적어 두는 게 좋아요.",
      `요청해도 가게 사정이나 안전 때문에 사장님이 휴게시간을 줄 수는 있어요. ${BREAK_HOURS}시간을 조금이라도 넘게 일하면(연장근로 포함) 지금처럼 30분 이상 쉬어야 하고, 8시간이면 1시간 이상이에요.`,
      `페이체크는 딱 ${BREAK_HOURS}시간인 날 휴게시간이 없으면, 내가 요청한 것인지 계약서만으로는 알 수 없어서 ‘확인이 필요해요’로 알려 줘요.`,
    ],
    when: "2026년 12월 10일부터",
    postedOn: "2026-12-10",
    checkedOn: "2026-12-10",
    source: {
      name: "고용노동부",
      title: "노동자의 휴게시간 선택권 관련 개정 근로기준법 설명자료",
      date: "2026. 12.",
      url: "https://www.moel.go.kr/policy/policydata/view.do?bbs_seq=20261200141",
    },
    action: { label: "내 계약서 다시 확인하기", href: "/my" },
    isNew: true,
  },
  {
    slug: "minimum-wage-2027",
    category: "바뀌는 법",
    title: `최저시급이 ${won(NEW_WAGE)}으로 올라요`,
    summary: `올해 ${won(OLD_WAGE)}보다 ${won(RAISE)} 올라요.`,
    body: [
      `${WAGE_YEAR}년 1월 1일부터 업종과 상관없이 모든 사업장에 적용돼요. 하루 4시간, 주 4일 일하면 주휴수당까지 합쳐 한 달에 ${won(EXAMPLE_MONTHLY_RAISE)} 넘게 늘어요. 주 40시간 일하는 월급으로는 ${won(MONTHLY_FULLTIME)}(한 달 209시간)이에요.`,
      `계약서에 적힌 시급이 ${won(NEW_WAGE)}보다 낮다면, 1월부터는 새 시급을 받아야 해요. 계약서를 다시 쓰지 않았어도 마찬가지예요.`,
    ],
    when: `${WAGE_YEAR}년 1월 1일부터`,
    postedOn: "2026-12-10",
    checkedOn: "2026-12-10",
    source: {
      name: "고용노동부",
      title: `${WAGE_YEAR}년도 적용 최저임금 시간급 ${won(NEW_WAGE)}`,
      date: "2026. 8. 5.",
      url: "https://www.moel.go.kr/news/enews/report/enewsView.do?news_seq=19744",
    },
    action: { label: "내 계약서 다시 확인하기", href: "/my" },
  },
  {
    slug: "earned-income-credit-2027-march",
    category: "신청 · 신고",
    title: "근로장려금 하반기분, 3월 1~15일에 신청해요",
    summary: "근로소득만 있다면 2026년 하반기에 번 돈으로 신청할 수 있어요.",
    body: [
      "근로장려금은 일하지만 소득이 적은 가구에 나라가 주는 돈이에요. 가구의 소득과 재산이 기준 안에 들어야 받을 수 있어요.",
      "근로소득만 있으면 1년을 반으로 나눠 신청할 수 있어요(반기 신청). 2026년 하반기 소득분은 2027년 3월 1일부터 15일까지 신청해요. 반기 신청은 기간이 지나면 할 수 없어요.",
      "2026년 9월에 상반기분을 이미 신청했다면 하반기분은 따로 신청하지 않아도 돼요. 상반기분을 놓쳤다면 이번에 신청해서 1년 전체 소득분을 받을 수 있어요.",
      "3.3%를 뗀 사업소득이 있으면 반기 신청은 할 수 없고, 5월 정기신청을 해야 해요. 근로소득만 있는 사람도 반기 신청 대신 5월 정기신청을 고를 수 있어요.",
    ],
    when: "2027년 3월 1~15일 신청",
    postedOn: "2026-12-10",
    checkedOn: "2026-12-10",
    source: {
      name: "국세청",
      title: "근로·자녀장려금 신청기간 및 방법",
      url: "https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=238977&mi=40397",
    },
  },
  {
    slug: "income-tax-refund-may",
    category: "신청 · 신고",
    title: "3.3% 뗀 알바비, 5월에 돌려받을 수 있어요",
    summary: "미리 뗀 세금이 실제 세금보다 많으면, 신고해서 그만큼 돌려받아요.",
    body: [
      "알바비에서 3.3%를 뗐다면 사업소득(인적용역)으로 처리된 거예요. 3.3%는 소득세 3%와 지방소득세 0.3%를 미리 낸 세금이에요.",
      "다음 해 5월 종합소득세 신고 때 1년 소득을 정산해서, 미리 낸 세금이 실제로 내야 할 세금보다 많으면 차액을 돌려받아요. 소득과 경비에 따라 다르고, 더 내야 할 때도 있어요.",
      "국세청이 금액을 미리 계산한 ‘모두채움’ 안내문을 보내 주면 ARS 전화(1544-9944) 한 통이나 홈택스·손택스로 신고할 수 있어요. 2026년에 번 돈은 2027년 5월에 신고해요.",
    ],
    when: "2027년 5월 신고",
    postedOn: "2026-12-10",
    checkedOn: "2026-12-10",
    source: {
      name: "국세청",
      title: "5월 종합소득세·지방소득세 신고, 개선된 홈택스·ARS·국민비서로 더 쉽고 편리하게",
      date: "2026. 4. 29.",
      url: "https://sc.nts.go.kr/nts/na/ntt/selectNttInfo.do?mi=2201&bbsId=1028&nttSn=1350715",
    },
  },
  // ── 입사 서류: 늘 보는 안내 글이라 카테고리가 없고 홈에 띄우지 않는다(목록에서는 이 자리). 2026-12-18에 법령 원문과 대조했다 ──
  {
    slug: "health-certificate",
    title: "카페·음식점 알바는 일하기 전에 보건증부터 받아요",
    summary: "음식을 만들거나 파는 일은 첫 출근 전에 건강진단을 받아야 해요.",
    body: [
      "보건증의 정식 이름은 ‘식품위생 분야 종사자 건강진단 결과서’예요. 카페, 음식점, 빵집, 아이스크림 가게처럼 음식을 만들거나 보관하거나 파는 일을 직접 한다면, 일을 시작하기 전에 미리 건강진단을 받아야 해요. 사장님도 건강진단을 받지 않은 사람에게 이 일을 맡길 수 없어요.",
      "완전히 포장된 음식만 나르거나 파는 일은 빠져요. 편의점처럼 대부분 포장된 물건을 팔아도 가게에서 직접 만드는 음식이 있으면 달라질 수 있으니, 사장님께 물어보세요.",
      "검사는 장티푸스, 파라티푸스, 폐결핵 세 가지이고, 보건소나 병원·의원에서 받아요. 보건소 수수료는 지역마다 달라요. 결과를 언제 받을 수 있는지와 함께 가까운 보건소에 미리 물어보면 좋아요.",
      "보건증은 1년 동안 유효해요. 계속 일한다면 유효기간이 끝나는 날 앞뒤 30일 안에 다시 받아야 해요.",
    ],
    when: "일하기 전에 미리",
    postedOn: "2026-12-18",
    checkedOn: "2026-12-18",
    source: {
      name: "국가법령정보센터",
      title: "식품위생법 시행규칙 제49조(건강진단 대상자)",
      url: "https://www.law.go.kr/법령/식품위생법시행규칙/제49조",
    },
    hideOnHome: true,
  },
  {
    slug: "background-check-consent",
    title: "학원·PC방 알바는 범죄경력 조회 동의서를 써요",
    summary: "아동·청소년이 오는 곳은 법에 따라 일할 사람의 성범죄 경력을 꼭 확인해요.",
    body: [
      "아이들이 다니는 학원, 아동·청소년을 가르치는 과외, PC방, 청소년실이 있는 노래방, 아이들이 이용하는 체육시설, 어린이집, 아이돌봄 기관처럼 아동·청소년이 오는 곳은 법에서 ‘아동·청소년 관련기관’으로 정해 두었어요. 이런 곳은 일하는 사람의 성범죄 경력을 꼭 확인해야 해요.",
      "경력 조회는 본인이 동의해야 할 수 있어서, 입사할 때 동의서를 받아요. 이상한 서류가 아니라 법에 따른 절차예요. 학원·어린이집·체육시설처럼 아동학대 범죄 경력도 확인해야 하는 곳은 그 동의서도 함께 받을 수 있어요.",
      "법에는 내가 직접 조회 회신서를 떼어 내는 방법도 있어요. 동의서를 쓸지 회신서를 낼지는 일할 곳에 물어보세요.",
      "가정집에서 직접 구한 베이비시터 일은 이 목록에 없어요. 아이돌봄 기관을 통해 일한다면 조회 대상이에요.",
    ],
    when: "입사할 때",
    postedOn: "2026-12-18",
    checkedOn: "2026-12-18",
    source: {
      name: "국가법령정보센터",
      title: "아동ㆍ청소년의 성보호에 관한 법률 제56조(아동ㆍ청소년 관련기관등에의 취업제한 등)",
      url: "https://www.law.go.kr/법령/아동ㆍ청소년의성보호에관한법률/제56조",
    },
    hideOnHome: true,
  },
  {
    slug: "youth-future-savings",
    category: "청년 혜택",
    title: "청년미래적금",
    summary: "매달 50만 원까지 3년 저축하면 정부가 돈을 보태 줘요.",
    body: [
      "만 19~34세 청년이 매달 50만 원까지 자유롭게 넣는 3년짜리 적금이에요. 넣은 돈에 정부가 6%(중소기업 재직자·소상공인 등은 12%)를 더 넣어 주고, 이자에 세금을 떼지 않아요. 군 복무 기간은 최대 6년까지 나이에서 빼 줘요.",
      "2026년에는 6월과 10월 두 번 가입을 받았어요. 직전 연도 소득이 확인되고 소득 기준에 맞아야 가입할 수 있었어요.",
      "정부는 2027년부터 소득 기준을 없애 모든 청년이 가입할 수 있게 하는 예산안을 냈어요. 예산안 기준이라 바뀔 수 있으니, 다음 가입 일정과 조건은 금융위원회 발표를 확인하세요.",
    ],
    when: "2027년 예산안 기준",
    postedOn: "2026-12-10",
    checkedOn: "2026-12-10",
    source: {
      name: "금융위원회",
      title: "청년미래적금 출시, 6월 22일부터 7.3일까지 가입신청",
      date: "2026. 6. 22.",
      url: "https://fsc.go.kr/no010101/87158",
    },
  },
  {
    slug: "youth-monthly-rent",
    category: "청년 혜택",
    title: "청년월세 지원",
    summary: "2027년부터 소득 기준이 넓어질 예정이에요.",
    body: [
      "부모와 따로 사는 만 19~34세 무주택 청년에게 월세를 매달 최대 20만 원, 최대 2년 동안 지원해요. 2026년에는 청년 가구와 부모 가구의 소득·재산 기준이 있었고, 3월 30일부터 5월 29일까지 신청을 받았어요.",
      "확정된 2027년 예산에는 부모와 따로 사는 청년의 소득 기준을 완화하고, 군 복무한 청년이 나이 때문에 손해 보지 않도록 나이 상한을 늘리는 내용이 들어갔어요.",
      "얼마나 넓어지는지와 신청 기간은 아직 발표되지 않았어요. 발표되면 복지로나 마이홈포털에서 신청할 수 있어요.",
    ],
    when: "2027년 예산 기준",
    postedOn: "2026-12-10",
    checkedOn: "2026-12-10",
    source: {
      name: "국토교통부",
      title: "[2027년 국토교통부 예산] 역대 최대 69.4조 원 확정",
      date: "2026. 12. 7.",
      url: "https://www.korea.kr/multi/visualNewsView.do?newsId=148977390",
    },
  },
  {
    slug: "youth-culture-pass",
    category: "청년 혜택",
    title: "청년문화패스",
    summary: "2027년부터 19~34세 청년으로 넓어질 예정이에요.",
    body: [
      "지금은 ‘청년문화예술패스’라는 이름으로 19·20세 청년에게 공연·전시·영화·도서에 쓰는 문화비를 줘요.",
      "정부 예산안은 이름을 ‘청년문화패스’로 바꾸고, 대상을 19~34세로 넓히고, 체육활동에도 쓸 수 있게 하는 내용이에요. 1인당 국비 지원액은 수도권 10만 원, 비수도권 15만 원이에요.",
      "예산안 기준이라 확정 내용과 신청 시기는 바뀔 수 있어요. 문화체육관광부 발표를 확인하세요.",
    ],
    when: "2027년 예산안 기준",
    postedOn: "2026-12-10",
    checkedOn: "2026-12-10",
    source: {
      name: "문화체육관광부",
      title: "문체부 내년 예산 첫 9조 원 돌파…청년문화패스, 19~34세로 확대",
      date: "2026. 9. 4.",
      url: "https://www.korea.kr/news/policyNewsView.do?newsId=148971276",
    },
  },
];

// "바뀌는 법 · 2027년 1월 1일부터". 카테고리가 없는 안내 글은 "입사할 때"처럼 언제만
export function newsMeta(item: Pick<NewsItem, "category" | "when">): string {
  return item.category ? `${item.category} · ${item.when}` : item.when;
}

export function findNews(slug: string): NewsItem | undefined {
  return NEWS.find((item) => item.slug === slug);
}

// 홈의 "알바 소식" 섹션: 최근에 올린 순서로 n개. 같은 날 올렸으면 파일에 적은 순서. hideOnHome인 안내 글은 고르지 않는다
export function latestNews(n: number): NewsItem[] {
  return NEWS.map((item, i) => ({ item, i }))
    .filter(({ item }) => !item.hideOnHome)
    .sort((a, b) => b.item.postedOn.localeCompare(a.item.postedOn) || a.i - b.i)
    .slice(0, n)
    .map(({ item }) => item);
}
