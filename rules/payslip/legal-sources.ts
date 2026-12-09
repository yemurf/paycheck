import { LAW_GO_KR, LEGAL_SOURCES, type LegalSource } from "../legal-sources";
import type { PayslipRuleId } from "./types";

// 급여명세서 대조(P1~P7)의 근거 조문과 원문. /legal 페이지의 "급여명세서 대조" 구역이 이 데이터를 그대로 보여 주고,
// 대조 결과 카드의 "조문 원문 보기"가 이 구역(/legal#P1 …)으로 간다.
// 계약서 점검의 조문(rules/legal-sources.ts)과 파일을 나눈 이유: 그 파일을 고치면 계약서 판정 기준 버전(RULES_VERSION)을
// 올려야 하는데(rules/rules.test.ts), 급여명세서 조문을 더하는 것은 계약서 판정과 상관이 없다.
//
// 원문은 국가법령정보센터(법제처) 현행 법령에서 옮겼다. 2026. 12. 7.에 아래 세 법령의 본문을 받아 글자 단위로 대조했다.
//   최저임금법 [법률 제17326호, 2020. 5. 26. 시행], 근로기준법 [법률 제21533호, 2026. 10. 8. 시행],
//   근로기준법 시행령 [대통령령 제35436호, 2025. 10. 23. 시행]
// 법이 바뀌면 이 파일과 rules/payslip/standards.ts의 PAYSLIP_BASIS를 같이 고친다.
export const PAYSLIP_LEGAL_VERIFIED_DATE = "2026-12-07";

export type PayslipLegalArticle = {
  ref: string; // 제43조 제1항
  jo: string; // 법제처 조문 주소용: 제43조
  title: string; // 조문 제목
  text: string; // 원문
  use: string; // 급여명세서 대조에서 이 조항을 어떻게 쓰는지
  rules: PayslipRuleId[]; // 이 조항을 쓰는 대조 항목
};

// 법령 이름·주소·시행일은 계약서 쪽 LegalSource와 같은 모양(name, path, version)으로 둔다.
export type PayslipLegalSource = Pick<LegalSource, "name" | "path" | "version"> & { articles: PayslipLegalArticle[] };

// 법제처의 법령·조문 주소 (계약서 쪽 lawUrl과 같은 모양)
export const payslipLawUrl = (s: PayslipLegalSource, a?: PayslipLegalArticle) =>
  `${LAW_GO_KR}/법령/${s.path}${a ? `/${a.jo}` : ""}`;

// 계약서 점검에서도 쓰는 조문은 원문을 두 번 적지 않고 rules/legal-sources.ts에서 가져온다.
function shared(sourceName: string, ref: string): Pick<PayslipLegalArticle, "ref" | "jo" | "title" | "text"> {
  const article = LEGAL_SOURCES.find((s) => s.name === sourceName)?.articles.find((a) => a.ref === ref);
  if (!article) throw new Error(`rules/legal-sources.ts에 ${sourceName} ${ref}가 없어요.`);
  return { ref: article.ref, jo: article.jo, title: article.title, text: article.text };
}

const versionOf = (sourceName: string) => {
  const source = LEGAL_SOURCES.find((s) => s.name === sourceName);
  if (!source) throw new Error(`rules/legal-sources.ts에 ${sourceName}이 없어요.`);
  return source.version;
};

export const PAYSLIP_LEGAL_SOURCES: PayslipLegalSource[] = [
  {
    name: "최저임금법",
    path: "최저임금법",
    version: versionOf("최저임금법"),
    articles: [
      {
        ...shared("최저임금법", "제6조 제1항"),
        use: "명세서의 시급을 일한 해의 최저시급과 비교해요. 명세서에 시급이 없으면 기본급을 근무시간으로 나눈 값으로 비교해요. 최저시급보다 낮으면 ‘기준과 달라요’로 알리고, 계약서에 수습이 있고 최저시급의 90% 이상이면 수습 기간이라 줄인 시급일 수 있어서 ‘확인이 필요해요’로 알려요.",
        rules: ["P1"],
      },
    ],
  },
  {
    name: "근로기준법",
    path: "근로기준법",
    version: versionOf("근로기준법"),
    articles: [
      {
        ref: "제43조 제1항",
        jo: "제43조",
        title: "임금 지급",
        text: "임금은 통화(通貨)로 직접 근로자에게 그 전액을 지급하여야 한다. 다만, 법령 또는 단체협약에 특별한 규정이 있는 경우에는 임금의 일부를 공제하거나 통화 이외의 것으로 지급할 수 있다.",
        use: "약속한 임금을 다 받았는지 보는 근거예요. 명세서의 시급이 계약서 시급보다 낮지 않은지(시급), 기본급이 시급 × 근무시간과 맞는지(기본급 계산), 명세서의 근무시간이 계약서 일정보다 많이 적지 않은지(근무시간)를 계산해요. 임금에서는 법령이나 단체협약으로 정한 것만 뗄 수 있어서, 세금·보험료가 아닌데 뗀 돈이 있으면 ‘확인이 필요해요’로 알려요(뗀 돈).",
        rules: ["P1", "P2", "P4", "P6"],
      },
      {
        ...shared("근로기준법", "제55조 제1항"),
        use: "주휴수당 대상인데 명세서의 주휴수당이 계산한 금액보다 적거나 아예 없는지 봐요. 명세서에 주마다 일한 시간이 적혀 있으면 주별로 계산하고, 없으면 계약서의 주 근무시간으로 4주치를 어림해요. 결근이 있었는지는 명세서로 알 수 없어서, 계산으로 확실한 경우가 아니면 ‘확인이 필요해요’로 알려요.",
        rules: ["P3"],
      },
      {
        ...shared("근로기준법", "제18조 제3항"),
        use: "일주일에 15시간 이상 일했는지로 주휴수당 대상인지 판단해요. 계약서 기준 주 근무시간이 15시간 미만이면 대상이 아니라고 보고, 명세서에 주마다 일한 시간이 적혀 있으면 15시간 이상 일한 주만 계산해요.",
        rules: ["P3"],
      },
      {
        ref: "제48조 제2항",
        jo: "제48조",
        title: "임금대장 및 임금명세서",
        text: "사용자는 임금을 지급하는 때에는 근로자에게 임금의 구성항목ㆍ계산방법, 제43조제1항 단서에 따라 임금의 일부를 공제한 경우의 내역 등 대통령령으로 정하는 사항을 적은 임금명세서를 서면(「전자문서 및 전자거래 기본법」 제2조제1호에 따른 전자문서를 포함한다)으로 교부하여야 한다.",
        use: "사장님은 임금을 줄 때 구성항목, 계산방법, 공제내역을 적은 임금명세서를 줘야 해요. 그래서 받은 돈을 항목별로 더한 값이 합계와 맞는지, 세금 떼기 전 월급에서 뗀 돈을 뺀 값이 통장에 들어온 돈과 맞는지 계산하고(합계), 꼭 적어야 하는 항목이 빠졌는지 봐요(명세서 필수 기재사항). 사진에서 잘렸을 수 있어서 안 맞아도 ‘확인이 필요해요’까지만 알려요.",
        rules: ["P5", "P7"],
      },
      {
        ref: "제2조 제1항 제1호",
        jo: "제2조",
        title: "정의",
        text: "“근로자”란 직업의 종류와 관계없이 임금을 목적으로 사업이나 사업장에 근로를 제공하는 사람을 말한다.",
        use: "세금을 3.3%로 뗀 명세서는 ‘확인이 필요해요’로 알려요. 3.3%는 프리랜서(사업소득)에게 쓰는 방식인데, 근로계약서를 쓰고 정해진 시간에 일한다면 근로자일 수 있고 근무시간에 따라 4대보험 가입 대상일 수 있어서예요. 근로자인지는 명세서만으로 정할 수 없어서 ‘기준과 달라요’로는 알리지 않아요.",
        rules: ["P6"],
      },
    ],
  },
  {
    name: "근로기준법 시행령",
    path: "근로기준법시행령",
    version: "대통령령 제35436호, 2025. 10. 23. 시행",
    articles: [
      {
        ref: "제27조의2",
        jo: "제27조의2",
        title: "임금명세서의 기재사항",
        text: "사용자는 법 제48조제2항에 따른 임금명세서에 다음 각 호의 사항을 적어야 한다. 1. 근로자의 성명, 생년월일, 사원번호 등 근로자를 특정할 수 있는 정보 2. 임금지급일 3. 임금 총액 4. 기본급, 각종 수당, 상여금, 성과금, 그 밖의 임금의 구성항목별 금액(통화 이외의 것으로 지급된 임금이 있는 경우에는 그 품명 및 수량과 평가총액을 말한다) 5. 임금의 구성항목별 금액이 출근일수ㆍ시간 등에 따라 달라지는 경우에는 임금의 구성항목별 금액의 계산방법(연장근로, 야간근로 또는 휴일근로의 경우에는 그 시간 수를 포함한다) 6. 법 제43조제1항 단서에 따라 임금의 일부를 공제한 경우에는 임금의 공제 항목별 금액과 총액 등 공제내역",
        use: "명세서에 임금 지급일, 임금 총액, 항목별 금액, 계산방법, 공제 내역(뗀 돈)이 보이는지 확인해요. 시급제처럼 일한 시간에 따라 임금이 달라지면 계산방법을 적어야 해서(제5호), 시급이나 근무시간이 안 보이면 ‘확인이 필요해요’로 알려요. 근로자를 알아볼 수 있는 정보(성명 등, 제1호)는 개인정보를 가리고 올리기 때문에 확인하지 않아요.",
        rules: ["P7"],
      },
    ],
  },
];

// 대조 항목 이름. 결과 카드 제목(rules/payslip/p1~p7의 title)과 같다.
export const PAYSLIP_RULE_TITLES: Record<PayslipRuleId, string> = {
  P1: "시급",
  P2: "기본급 계산",
  P3: "주휴수당",
  P4: "근무시간",
  P5: "합계",
  P6: "뗀 돈 (세금·보험료)",
  P7: "명세서 필수 기재사항",
};
