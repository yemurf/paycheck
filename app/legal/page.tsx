import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { CallConsult } from "@/components/CallConsult";
import { CONSULTATION_DATES, CONSULTATIONS, LEGAL_SOURCES, LEGAL_VERIFIED_ON, RULE_TITLES, lawUrl } from "@/rules/legal-sources";
import { formatWon } from "@/rules/helpers";
import { PAYSLIP_LEGAL_SOURCES, PAYSLIP_LEGAL_VERIFIED_DATE, PAYSLIP_RULE_TITLES, payslipLawUrl } from "@/rules/payslip/legal-sources";
import type { PayslipRuleId } from "@/rules/payslip";
import { MIN_WAGE_BY_YEAR } from "@/rules/standards";
import type { RuleId } from "@/rules";

export const metadata: Metadata = {
  title: "법적 근거 | 페이체크",
  description: "페이체크가 근로계약서를 점검하고 급여명세서를 대조할 때 쓰는 법 조항과 원문 (출처: 국가법령정보센터)",
};

const RULE_IDS: RuleId[] = ["R1", "R2", "R3", "R4", "R5", "R7"];
const PAYSLIP_RULE_IDS: PayslipRuleId[] = ["P1", "P2", "P3", "P4", "P5", "P6", "P7"];

// "2026-12-07" → "2026년 12월 7일"
const koreanDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
};

export default function LegalPage() {
  const minWages = Object.entries(MIN_WAGE_BY_YEAR)
    .map(([year, wage]) => ({ year: Number(year), wage }))
    .filter((m) => m.year >= 2020) // 표는 2020년부터만 보여준다 (판정은 그 이전 연도 값도 쓴다)
    .sort((a, b) => b.year - a.year);

  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-6 text-body text-zinc-700">
      <Link href="/" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-body-sm text-blue-600">
        <ChevronLeft aria-hidden className="size-4" />
        페이체크로 돌아가기
      </Link>
      <h1 className="mt-2 text-title1 text-zinc-900">법적 근거</h1>
      <p className="mt-2">
        페이체크가 근로계약서를 점검하고 급여명세서를 대조할 때 쓰는 법 조항과 그 원문이에요. 판정은 아래 조항을 옮긴
        규칙 코드가 하고, AI는 계약서와 명세서를 읽고 계약서 점검 결과를 쉽게 풀어 쓰는 일만 해요.
      </p>
      <p className="mt-3 rounded-2xl bg-zinc-50 px-4 py-3 text-body-sm ring-1 ring-zinc-200">
        출처: <a href={LAW_HOME} className="font-semibold text-blue-700 underline underline-offset-2">국가법령정보센터(법제처)</a>{" "}
        현행 법령 · {LEGAL_VERIFIED_ON} 확인{" "}
        <span className="whitespace-nowrap">(급여명세서 대조 조항은 {koreanDate(PAYSLIP_LEGAL_VERIFIED_DATE)} 확인)</span>
      </p>

      {/* 점검별 근거 한눈에 */}
      <section className="mt-8">
        <h2 className="text-title3 text-zinc-900">계약서 점검별 근거 조항</h2>
        <p className="mt-1 text-body-sm">조항을 누르면 아래 원문으로 가요.</p>
        <ul className="mt-3 divide-y divide-zinc-100 rounded-2xl ring-1 ring-zinc-200">
          {RULE_IDS.map((id) => (
            <li key={id} id={id} className="flex scroll-mt-6 gap-3 px-4 py-3 text-body-sm">
              <span className="w-24 shrink-0 font-semibold text-zinc-900">{RULE_TITLES[id]}</span>
              {/* 조문마다 아래 원문 카드로 바로 간다 (급여명세서 목록과 같은 방식) */}
              <span>
                {LEGAL_SOURCES.flatMap((s) =>
                  s.articles
                    .filter((a) => a.rules.includes(id) && !a.reference)
                    .map((a) => ({ id: articleId("contract", s.path, a.ref), label: `${shortName(s.name)} ${a.ref}` })),
                ).map((link, i) => (
                  <span key={link.id}>
                    {i > 0 && ", "}
                    <a href={`#${link.id}`} className="text-blue-700 underline underline-offset-2">
                      {link.label}
                    </a>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* 급여명세서 대조 항목별 근거. 대조 결과 카드의 "조문 원문 보기"가 여기(#P1 …)로 온다 */}
      <section className="mt-8">
        <h2 className="text-title3 text-zinc-900">급여명세서 대조 항목별 근거 조항</h2>
        <p className="mt-1 text-body-sm">
          저장한 계약서를 기준으로 급여명세서를 대조할 때 쓰는 조항이에요. 조항을 누르면 아래 원문으로 가요.
        </p>
        <ul className="mt-3 divide-y divide-zinc-100 rounded-2xl ring-1 ring-zinc-200">
          {PAYSLIP_RULE_IDS.map((id) => (
            <li key={id} id={id} className="flex scroll-mt-6 gap-3 px-4 py-3 text-body-sm">
              <span className="w-24 shrink-0 font-semibold text-zinc-900">{PAYSLIP_RULE_TITLES[id]}</span>
              {/* 조문마다 아래 원문 카드로 바로 간다. 결과 카드에서 넘어온 사람이 그 항목의 조문을 바로 찾게 한다 */}
              <span>
                {PAYSLIP_LEGAL_SOURCES.flatMap((s) =>
                  s.articles.filter((a) => a.rules.includes(id)).map((a) => ({ id: articleId("payslip", s.path, a.ref), label: `${s.name} ${a.ref}` })),
                ).map((link, i) => (
                  <span key={link.id}>
                    {i > 0 && ", "}
                    <a href={`#${link.id}`} className="text-blue-700 underline underline-offset-2">
                      {link.label}
                    </a>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* 법령별 원문 */}
      {LEGAL_SOURCES.map((source) => (
        <section key={source.name} className="mt-8">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="text-title3 text-zinc-900">{source.name}</h2>
            <a href={lawUrl(source)} className="text-body-sm text-blue-700 underline underline-offset-2">
              법제처에서 전문 보기
            </a>
          </div>
          <p className="text-caption text-zinc-500">{source.version}</p>

          <div className="mt-3 space-y-3">
            {source.articles.map((a) => (
              <article
                key={a.ref}
                id={articleId("contract", source.path, a.ref)}
                className="scroll-mt-6 rounded-2xl p-4 ring-1 ring-zinc-200"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-zinc-900">
                    {a.ref} <span className="font-semibold text-zinc-500">({a.title})</span>
                  </h3>
                  {a.rules.map((r) => (
                    <span key={r} className="rounded-full bg-blue-50 px-2 py-0.5 text-caption font-semibold text-blue-700">
                      {RULE_TITLES[r]}
                    </span>
                  ))}
                  {a.reference && (
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-caption font-semibold text-zinc-600">
                      참고 · 판정에 미반영
                    </span>
                  )}
                </div>
                <blockquote className="mt-2 border-l-4 border-zinc-200 pl-3 text-body-sm text-zinc-800">{a.text}</blockquote>
                {a.note && <p className="mt-2 text-caption text-zinc-500">{a.note}</p>}
                <p className="mt-3 text-body-sm">
                  <span className="font-semibold text-zinc-900">페이체크에서는 </span>
                  {a.use}
                </p>
                <a href={lawUrl(source, a)} className="mt-2 inline-block text-caption text-blue-700 underline underline-offset-2">
                  {shortName(source.name)} {a.jo} 원문 보기
                </a>
              </article>
            ))}
          </div>
        </section>
      ))}

      {/* 급여명세서 대조에 쓰는 조항의 원문. 계약서 점검과 같이 쓰는 조항도 대조에서 어떻게 쓰는지와 함께 다시 보여 준다 */}
      <section id="payslip-articles" className="mt-12 scroll-mt-6">
        <h2 className="text-title2 text-zinc-900">급여명세서 대조에 쓰는 조항</h2>
        <p className="mt-1 text-body-sm">
          명세서에 적힌 값과 저장한 계약 내용으로 계산해요. 실제로 일한 시간은 페이체크가 알 수 없어서, 계산으로 확실한
          경우가 아니면 ‘확인이 필요해요’까지만 알려요.
        </p>
        {PAYSLIP_LEGAL_SOURCES.map((source) => (
          <div key={source.name} className="mt-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 className="text-title3 text-zinc-900">{source.name}</h3>
              <a href={payslipLawUrl(source)} className="text-body-sm text-blue-700 underline underline-offset-2">
                법제처에서 전문 보기
              </a>
            </div>
            <p className="text-caption text-zinc-500">{source.version}</p>

            <div className="mt-3 space-y-3">
              {source.articles.map((a) => (
                <article
                  key={a.ref}
                  id={articleId("payslip", source.path, a.ref)}
                  className="scroll-mt-6 rounded-2xl p-4 ring-1 ring-zinc-200"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-bold text-zinc-900">
                      {a.ref} <span className="font-semibold text-zinc-500">({a.title})</span>
                    </h4>
                    {a.rules.map((r) => (
                      <span key={r} className="rounded-full bg-blue-50 px-2 py-0.5 text-caption font-semibold text-blue-700">
                        {PAYSLIP_RULE_TITLES[r]}
                      </span>
                    ))}
                  </div>
                  <blockquote className="mt-2 border-l-4 border-zinc-200 pl-3 text-body-sm text-zinc-800">{a.text}</blockquote>
                  <p className="mt-3 text-body-sm">
                    <span className="font-semibold text-zinc-900">급여명세서 대조에서는 </span>
                    {a.use}
                  </p>
                  <a href={payslipLawUrl(source, a)} className="mt-2 inline-block text-caption text-blue-700 underline underline-offset-2">
                    {source.name} {a.jo} 원문 보기
                  </a>
                </article>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* 1350 상담 */}
      <section className="mt-8">
        <h2 className="text-title3 text-zinc-900">고용노동부 상담센터에 확인한 내용</h2>
        <p className="mt-1 text-body-sm">
          법 조문만으로 정하기 어려운 부분은 고용노동부 고객상담센터(<Tel1350 />)에 전화로 물어보고 판정 기준에 반영했어요. (
          {CONSULTATION_DATES.join(", ")} 상담)
        </p>
        <ul className="mt-3 space-y-2">
          {CONSULTATIONS.map((c) => (
            <li key={c.q} className="rounded-2xl p-4 text-body-sm ring-1 ring-zinc-200">
              <p className="font-semibold text-zinc-900">Q. {c.q}</p>
              <p className="mt-1">A. {c.a}</p>
              <p className="mt-2 flex flex-wrap gap-1">
                {c.rules.map((r) => (
                  <span key={r} className="rounded-full bg-blue-50 px-2 py-0.5 text-caption font-semibold text-blue-700">
                    {RULE_TITLES[r]}
                  </span>
                ))}
                <span className="px-1 py-0.5 text-caption text-zinc-500">{koreanDate(c.on)} 상담</span>
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-caption text-zinc-500">전화 상담 답변은 일반적인 안내라서, 개별 사안은 다르게 판단될 수 있어요.</p>
        <CallConsult title="내 상황은 직접 물어볼 수 있어요" tone="primary" heading="h3" className="mt-4" />
      </section>

      {/* 최저임금액 */}
      <section className="mt-8">
        <h2 className="text-title3 text-zinc-900">연도별 최저임금 (시간급)</h2>
        <p className="mt-1 text-body-sm">
          최저임금액은 법 조문이 아니라 고용노동부 장관이 해마다 고시해요. 최저임금·수습 기간 급여 점검은 아래 금액을 써요.{" "}
          <a href="https://www.minimumwage.go.kr" className="text-blue-700 underline underline-offset-2">
            최저임금위원회
          </a>
        </p>
        <table className="mt-3 w-full overflow-hidden rounded-2xl text-body-sm ring-1 ring-zinc-200">
          <thead className="bg-zinc-50 text-zinc-500">
            <tr>
              <th className="px-4 py-2 text-left font-semibold">연도</th>
              <th className="px-4 py-2 text-right font-semibold">시간급</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {minWages.map((m) => (
              <tr key={m.year}>
                <td className="px-4 py-2">{m.year}년</td>
                <td className="px-4 py-2 text-right font-semibold tabular-nums text-zinc-900">{formatWon(m.wage)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <p className="mt-8 border-t border-zinc-200 pt-4 text-caption text-zinc-500">
        페이체크의 결과는 참고용 점검이며 법률 판단이 아니에요. 법령은 바뀔 수 있으니 정확한 확인은 고용노동부
        고객상담센터(국번 없이 <Tel1350 />)에 문의해 주세요.
      </p>
    </main>
  );
}

const LAW_HOME = "https://www.law.go.kr";

// 글 속의 "1350". 휴대폰에서 누르면 바로 전화 앱이 열린다
function Tel1350() {
  return (
    <a href="tel:1350" className="text-blue-700 underline underline-offset-2">
      1350
    </a>
  );
}

// 조문 원문 카드의 위치 이름. 같은 조문이 계약서 구역과 급여명세서 구역에 따로 있어서 앞에 구역을 붙인다.
// 예: contract-근로기준법-제55조제1항, payslip-근로기준법-제43조제1항
function articleId(block: "contract" | "payslip", path: string, ref: string) {
  return `${block}-${path}-${ref.replaceAll(" ", "")}`;
}

function shortName(name: string) {
  return name.includes("(기간제법)") ? "기간제법" : name;
}
