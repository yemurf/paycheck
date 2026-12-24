import { ChevronRight, Lock } from "lucide-react";
import Link from "next/link";
import { CARD_STEP } from "./styles";

// 연파랑 띠: 사용 방법 3단계 + 사진을 남기지 않는다는 약속 + 계약서를 못 받았을 때의 길.
// 화면 끝까지 닿는 띠라 모서리를 두지 않는다(DESIGN.md 3장). 단계 번호는 상자 없이 숫자만(6장).
// 홈 첫 방문 화면(components/home/HomeScreen.tsx)도 같은 세 단계를 같은 말로 보여 준다.
export const STEPS = [
  {
    title: "계약서 사진 올리기",
    body: "사진이나 PDF를 고르고 주민등록번호, 계좌번호, 주소, 연락처, 서명, 사업주 정보를 바로 가려요. 30장까지 돼요.",
  },
  // 월급·일급 계약도 점검하므로 "시급"이 아니라 "급여"
  { title: "읽은 내용 확인", body: "AI가 읽은 급여, 근무시간, 계약기간을 보고 다른 곳만 고쳐요." },
  { title: "결과와 요청 문장", body: "기준과 다른 조항, 근거 조문, 쉬운 설명과 사장님께 보낼 문장까지 받아요." },
];

export function StepsBand() {
  return (
    <section className="bg-blue-50 py-16 md:py-24">
      <div className="mx-auto max-w-5xl px-5">
        <h2 className="text-center text-title1 text-balance lg:text-title1-lg">계약서 사진만 있으면 돼요</h2>
        <ol className="mt-8 grid gap-4 md:mt-12 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className={`squircle-3xl p-6 ${CARD_STEP}`}>
              <p aria-hidden className="text-title3 text-blue-600 tabular-nums">
                {i + 1}
              </p>
              <h3 className="mt-1 text-title3">{s.title}</h3>
              <p className="mt-2 text-body-sm text-zinc-600">{s.body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-8 flex flex-col items-center text-center md:mt-12 md:flex-row md:justify-center md:gap-6">
          <p className="inline-flex min-h-11 items-center gap-2 text-body-sm font-semibold text-zinc-700">
            <Lock aria-hidden className="size-4 shrink-0" />
            사진은 남기지 않아요
          </p>
          <Link
            href="/no-contract"
            className="inline-flex min-h-11 items-center gap-1 text-body-sm font-semibold text-blue-700 transition-colors hover:text-blue-800"
          >
            계약서를 아직 못 받았나요? 요청 문장 보기
            <ChevronRight aria-hidden className="size-4 shrink-0" />
          </Link>
        </div>
      </div>
    </section>
  );
}
