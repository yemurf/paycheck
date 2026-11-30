import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "개인정보 처리 안내 | 페이체크",
};

// 사실과 다르면 안 되는 문서다. 처리 방식(전송처, 저장 여부)을 바꾸면 이 페이지도 같이 고친다.
export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-md px-5 py-6 text-body text-zinc-700">
      <Link href="/" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-body-sm text-blue-600">
        <ChevronLeft aria-hidden className="size-4" />
        페이체크로 돌아가기
      </Link>
      <h1 className="mt-2 text-title2 text-zinc-900">개인정보 처리 안내</h1>
      <p className="mt-2 text-body-sm text-zinc-500">페이체크는 회원가입 없이 쓸 수 있고, 로그인하지 않으면 사진과 계약 내용을 서버에 저장하지 않아요.</p>

      <Section title="무엇을 받나요">
        <ul className="list-disc space-y-1 pl-5">
          <li>근로계약서 사진 (주민등록번호·계좌번호는 올리기 전에 사진 앱에서 직접 가려 주세요. 올린 사진은 크기만 줄여서 보내요)</li>
          <li>
            근로계약서 PDF (휴대폰에서 앞 2쪽을 이미지로 바꿔 사진과 같은 방식으로 보내요. PDF는 가리지 않고 올린 그대로
            보내니, 주민등록번호·계좌번호가 가려진 PDF만 올려 주세요)
          </li>
          <li>
            급여명세서 사진 (로그인해서 급여명세서를 대조할 때. 계약서 사진과 같은 방식으로 보내고, 주민등록번호·계좌번호는
            올리기 전에 가려 주세요)
          </li>
          <li>확인 화면에서 직접 고치거나 입력한 값</li>
          <li>카카오로 로그인한 경우: 카카오 회원번호와 닉네임 (이메일, 전화번호는 받지 않아요)</li>
        </ul>
      </Section>

      <Section title="어디에 쓰나요">
        <p>
          계약서 내용을 읽고 점검 결과와 설명을 보여주는 데에만 써요. 로그인해서 결과를 저장했다면, 저장한 계약 내용을
          급여명세서 대조처럼 내 점검에 다시 써요.
        </p>
      </Section>

      <Section title="어디로 보내나요">
        <p>
          사진과 입력값은 분석을 위해 미국의 AI 중개 서비스 <strong>OpenRouter</strong>로 보내지고, OpenRouter는 이를
          Claude AI를 제공하는 회사(Anthropic 또는 Claude를 운영하는 클라우드 회사)에 전달해요. 사진에 주민등록번호,
          계좌번호처럼 민감한 정보가 있다면 올리기 전에 꼭 가려 주세요. 페이체크는 사진을 따로 가려 주지 않아요.
        </p>
        <p className="mt-2">로그인해서 저장한 결과와 이용 기록은 데이터베이스 서비스 <strong>Supabase</strong>에 보관돼요.</p>
      </Section>

      <Section title="얼마나 보관하나요">
        <ul className="list-disc space-y-1 pl-5">
          <li>로그인하지 않으면 사진과 계약 내용(읽은 값, 입력값)을 서버에 저장하지 않아요.</li>
          <li>
            서비스가 얼마나 쓰이는지 보려고 이용 기록을 남겨요. 방문과 점검 횟수, 어디서 들어왔는지(예: 인스타그램
            링크), 점검 항목별 판정(기준과 달라요·확인이 필요해요·문제 없어요), 걸린 시간과 AI 사용량이에요. 누가
            했는지는 남기지 않아요. 접속 IP, 로그인 정보, 시급 같은 계약 내용은 이 기록에 없어요.
          </li>
          <li>
            새로고침해도 이어서 볼 수 있게, 읽은 계약 내용과 점검 결과, 급여명세서에서 읽은 값과 대조 결과(글자만)를 지금
            쓰는 브라우저 탭에 잠깐 둬요.
            사진은 두지 않고, 탭을 닫으면 사라져요. 다른 사람과 같이 쓰는 기기라면 다 본 뒤 탭을 닫아 주세요.
          </li>
          <li>
            로그인하고 저장한 경우, 확인한 계약 내용(시급, 근무 요일과 시간, 계약기간 등)과 점검 결과를 보관해요. 사진과
            계약서 원문 문장은 저장하지 않아요. 저장한 결과는 언제든 직접 지울 수 있어요.
          </li>
          <li>급여명세서 사진, 읽은 값, 대조 결과는 서버에 저장하지 않아요. 탭을 닫으면 사라져요.</li>
          <li>로그인 상태를 기억하려고 30일 동안 브라우저 쿠키를 써요.</li>
          <li>너무 많은 요청을 막기 위해 접속 IP를 1분 동안 서버 메모리에서만 써요.</li>
          <li>
            AI 서비스와 서버 호스팅(Vercel)은 각 회사의 정책에 따라 처리 기록을 일정 기간 보관할 수 있어요.
          </li>
        </ul>
      </Section>

      <Section title="점검 결과에 대해">
        <p>
          페이체크의 결과는 참고용 점검이며 법률 판단이 아니에요. 정확한 확인은 고용노동부 고객상담센터(국번 없이
          1350)에 문의해 주세요.
        </p>
      </Section>

      <Section title="만든 사람">
        <p>내돈내놔 팀 (AI:ON 2026 출품작)</p>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-headline text-zinc-900">{title}</h2>
      {children}
    </section>
  );
}
