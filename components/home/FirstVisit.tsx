import { ArrowRight, ChevronRight, Info } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { LandingLoginButton } from "@/components/AuthArea";
import { HeroArt } from "@/components/landing/Hero";
import { STEPS } from "@/components/landing/StepsBand";
import { NewCheckLink } from "@/components/NewCheckLink";
import { HomeHeader } from "./HomeHeader";

// 홈의 첫 방문 화면: 저장한 계약서가 없는 사람에게 계약서 점검을 먼저 권한다. 두 가지가 있다.
// - 로그인 전(guest): 시안 docs/design/home/home-first.png. 오른쪽 위에 "로그인", 저장은 로그인하면 된다고 알린다.
// - 로그인했지만 저장한 계약서가 없을 때: 시안 home-login-first-visit.png. 이름을 붙여 인사한다.
// 그림, 버튼, 세 단계는 같고 글만 다르다. note: 제목 위에 띄울 안내(저장한 계약서를 불러오지 못했을 때).
export function FirstVisit({ guest, name, note }: { guest: boolean; name?: string | null; note?: ReactNode }) {
  return (
    <>
      <HomeHeader right={guest ? <LandingLoginButton /> : undefined} />
      {note}

      <h1 className="mt-6 text-display">
        {guest ? (
          <>
            알바 계약서,
            <br />
            사진 한 장으로
            <br />
            확인해요
          </>
        ) : (
          <>
            {name && <>{name}님, </>}
            반가워요.
            <br />첫 계약서를
            <br />
            확인해 볼까요?
          </>
        )}
      </h1>
      <p className="mt-3 text-body text-zinc-600">
        <span className="block">{guest ? "로그인 없이 바로 해볼 수 있어요." : "사진 한 장이면 30초 만에 확인해요."}</span>
        <span className="block">사진은 남기지 않아요.</span>
      </p>

      {/* 랜딩 히어로와 같은 문서 카드. 오른쪽으로 밀린 그림자(8px)와 체크 배지가 화면 여백을 넘지 않게 오른쪽을 띄운다 */}
      <HeroArt className="mt-8 mr-6 mb-3 w-[170px] self-end" sizes="109px" />

      {/* 새 점검을 시작하는 버튼이라 이전 점검을 이어 보여 주지 않는다(NewCheckLink) */}
      <NewCheckLink
        data-press
        className="group mt-8 flex min-h-14 w-full items-center justify-center gap-1 squircle-2xl bg-blue-600 px-4 py-3 text-center text-headline text-white shadow-sm shadow-blue-600/20 transition duration-200 ease-out hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-lg hover:shadow-blue-600/30 active:scale-[0.98] active:bg-blue-700"
      >
        내 계약서 확인하기
        <ArrowRight aria-hidden className="size-5 shrink-0 transition-transform duration-200 ease-out group-hover:translate-x-1" />
      </NewCheckLink>
      <Link
        href="/check/sample"
        className="mt-3 inline-flex min-h-11 items-center justify-center gap-1 text-body-sm text-zinc-600 transition-colors hover:text-zinc-900"
      >
        샘플 계약서로 먼저 해볼게요
        <ChevronRight aria-hidden className="size-4 shrink-0" />
      </Link>

      <section className="mt-12">
        <h2 className="text-title2">계약서 사진만 있으면 돼요</h2>
        {/* 단계 번호는 상자 없이 숫자만(DESIGN.md 6장). 말은 랜딩의 세 단계와 같다 */}
        <ol className="mt-4 space-y-4 squircle-3xl bg-white p-4 ring-1 ring-zinc-200">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span aria-hidden className="w-4 shrink-0 text-headline font-bold text-blue-600 tabular-nums">
                {i + 1}
              </span>
              <div>
                <h3 className="text-headline">{s.title}</h3>
                <p className="mt-1 text-body-sm text-zinc-600">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-4 flex gap-2 squircle-2xl bg-blue-50 p-4">
          <span className="flex h-[1lh] shrink-0 items-center text-headline text-blue-700">
            <Info aria-hidden className="size-5" />
          </span>
          <div>
            <h3 className="text-headline text-blue-800">
              {guest ? "로그인하면 결과를 저장해요" : "저장해 두면 급여명세서도 확인해요"}
            </h3>
            <p className="mt-1 text-body-sm text-zinc-600">
              <span className="block">저장해 두면, 급여명세서를 받을 때마다</span>
              <span className="block">이 계약서 기준으로 점검할 수 있어요.</span>
            </p>
          </div>
        </div>
      </section>

      <div className="mt-8 flex flex-col items-center text-center">
        <Link
          href="/no-contract"
          className="inline-flex min-h-11 items-center gap-1 text-body-sm font-semibold text-blue-700 transition-colors hover:text-blue-800"
        >
          계약서를 아직 못 받았나요? 요청 문장 보기
          <ChevronRight aria-hidden className="size-4 shrink-0" />
        </Link>
        <HomeDisclaimer />
      </div>
    </>
  );
}

// 홈 맨 아래의 참고용 안내 (첫 방문 화면과 기록이 있을 때의 화면이 같이 쓴다)
export function HomeDisclaimer() {
  return (
    <p className="mt-2 text-center text-caption text-zinc-500">
      <span className="block">페이체크의 결과는 참고용이에요.</span>
      <span className="block">정확한 확인은 고용노동부 고객상담센터에 물어보세요.</span>
    </p>
  );
}
