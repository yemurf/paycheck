import Link from "next/link";
import type { ReactNode } from "react";
import { NewCheckLink } from "@/components/NewCheckLink";

const GITHUB_URL = "https://github.com/yemurf/paycheck";

// 짙은 회색 푸터. 모바일은 2열(서비스·안내)이고 "만든 사람들"은 아래 한 줄 전체, md부터 3열.
// 링크는 손가락으로 누르는 기기에서 44px, 마우스를 쓰는 기기에서만 32px로 줄인다.
// 면책 문구와 1350 안내는 빼지 않는다.
const LINK = "inline-flex min-h-11 items-center transition-colors hover:text-white pointer-fine:min-h-8";

export function Footer() {
  return (
    <footer className="bg-zinc-700 text-body-sm text-zinc-300">
      <div className="mx-auto max-w-5xl px-5 py-12">
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3">
          <FooterGroup title="서비스">
            <li>
              <NewCheckLink className={LINK}>내 계약서 점검</NewCheckLink>
            </li>
            <li>
              <Link href="/check/sample" className={LINK}>
                샘플 계약서 체험
              </Link>
            </li>
            <li>
              <Link href="/no-contract" className={LINK}>
                계약서를 못 받았어요
              </Link>
            </li>
          </FooterGroup>
          <FooterGroup title="안내">
            <li>
              <Link href="/news" className={LINK}>
                알바 소식
              </Link>
            </li>
            <li>
              <Link href="/legal" className={LINK}>
                법적 근거
              </Link>
            </li>
            <li>
              <Link href="/privacy" className={LINK}>
                개인정보처리방침
              </Link>
            </li>
            <li>
              <a href={GITHUB_URL} className={LINK}>
                GitHub
              </a>
            </li>
          </FooterGroup>
          <FooterGroup title="만든 사람들" className="col-span-2 md:col-span-1">
            <li className="flex min-h-8 items-center">페이체크, 내돈내놔 팀</li>
            <li className="flex min-h-8 items-center">AI:ON 2026 출품작</li>
          </FooterGroup>
        </div>
        <p className="mt-8 border-t border-white/10 pt-6 text-caption">
          페이체크의 결과는 참고용 점검이며 법률 판단이 아니에요. 정확한 확인은 고용노동부 고객상담센터(국번 없이
          1350)에 문의해 주세요.
        </p>
      </div>
    </footer>
  );
}

function FooterGroup({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <h2 className="mb-1 text-headline text-white">{title}</h2>
      <ul>{children}</ul>
    </div>
  );
}
