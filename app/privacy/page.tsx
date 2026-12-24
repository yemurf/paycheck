import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "개인정보처리방침 | 페이체크",
};

const OWNER_EMAIL = "yejin@mjc.ac.kr";
const EFFECTIVE_DATE = "2026년 12월 24일"; // 바꾸면 11장의 "바뀐 내용"도 같이 고친다

// 개인정보 보호법 제30조의 개인정보처리방침이다. 사실과 다르면 안 되는 문서라,
// 가리기는 lib/mask.ts와 components/MaskEditor.tsx, AI 서비스의 보관 설정은 lib/claude.ts의 noRetention, 외부 전송 차단은 next.config.ts의 CSP다.
// 처리 방식(받는 값, 전송처, 저장 여부, 보관 기간, 쿠키)을 바꾸면 이 페이지도 같이 고친다.
// 탈퇴(app/api/auth/withdraw)의 처리 순서를 바꾸면 '2. 보관 기간'과 '5. 이용자의 권리'도 같이 고친다.
// 급여명세서 대조 결과 저장(lib/payslip-results.ts)이나 지우는 곳(화면)이 바뀌어도 '2'와 '5'를 같이 고친다.
export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-md px-5 py-6 text-body text-zinc-700">
      <Link href="/" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-body-sm text-blue-600">
        <ChevronLeft aria-hidden className="size-4" />
        페이체크로 돌아가기
      </Link>
      <h1 className="mt-2 text-title2 text-zinc-900">개인정보처리방침</h1>
      <p className="mt-2 text-body-sm text-zinc-500">
        내돈내놔 팀(이하 &lsquo;페이체크&rsquo;)은 개인정보 보호법에 따라 이용자의 개인정보를 이렇게 다뤄요. 페이체크는
        회원가입 없이 쓸 수 있고, 로그인하지 않으면 사진과 계약 내용을 서버에 저장하지 않아요.
      </p>

      <Section title="1. 받는 정보와 쓰는 곳">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>근로계약서 사진·PDF</strong>: 계약 내용을 읽어 점검 결과와 설명을 보여주는 데 써요. 주민등록번호,
            계좌번호, 주소, 연락처, 서명, 사업주 정보(상호, 대표자 이름, 사업장 주소와 전화번호)는 사진이나 PDF를 고르면
            나오는 가리기 화면에서 직접 가려 주세요. 가리기는 이용자의 기기 안에서 해요. &lsquo;분석하기&rsquo;를 누르면 가린
            곳을 검게 칠한 사진을 크기를 줄여 보내고, PDF는 앞 30쪽까지 사진으로 바꿔 보내요. 가리지 않은 곳은 그대로 보내져요.
          </li>
          <li>
            <strong>급여명세서 사진·PDF</strong>(로그인해서 급여명세서를 확인할 때): 저장한 계약 내용으로 제대로 받았는지 계산하는 데 써요.
            계산 결과는 내 계정에 자동으로 저장해요(2번 참고). 주민등록번호와 계좌번호는 같은 방법으로 직접 가려
            주세요.
          </li>
          <li>
            <strong>확인 화면에서 고치거나 입력한 값</strong>(시급, 근무 요일과 시간, 계약기간, 18세 미만 여부 등): 점검에
            써요.
          </li>
          <li>
            <strong>로그인 정보</strong>: 카카오로 로그인하면 카카오 회원번호와 닉네임(닉네임은 동의한 경우만), 구글로
            로그인하면 구글 회원번호와 구글 계정의 이름을 받아요. 저장한 결과를 내 것으로 묶어 다시 보여주는 데 써요.
            로그인해서 쓰는 결과 저장(계약서 저장, 급여명세서 계산 결과 자동 저장)에 꼭 필요한 정보라, 개인정보 보호법
            제15조 제1항 제4호에 따라 따로 동의를 받지
            않아요. 처음 로그인하면 회원번호와 가입한 때를 남겨요. 가입한 사람 수를 세고 같은 사람을 두 번 세지 않으려는
            거예요. 이메일과 전화번호는 받지 않아요. 카카오와 구글로 각각 로그인하면 서로 다른 회원으로 봐요.
          </li>
          <li>
            <strong>이용 기록</strong>: 서비스가 얼마나 쓰이는지 보려고 방문·가입·점검 횟수, 어디서 들어왔는지(예: 인스타그램
            링크), 점검 항목별 판정, 걸린 시간과 AI 사용량을 남겨요. 누가 했는지 알 수 있는 정보(접속 IP, 로그인 정보,
            계약 내용, 사진)는 이 기록에 넣지 않아요.
          </li>
        </ul>
        <p className="mt-2">
          가리지 못한 정보가 사진에 남아 있어도 점검에만 쓰고 저장하지 않아요. 다만 아래 4번처럼 해외 AI 서비스로
          보내지니 꼭 가린 뒤 분석해 주세요.
        </p>
      </Section>

      <Section title="2. 보관 기간과 지우는 방법">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>사진</strong>: 저장하지 않아요. 분석하는 동안만 서버 메모리에 있고, 결과를 보내면 사라져요.
          </li>
          <li>
            <strong>로그인하지 않은 경우</strong>: 읽은 값과 입력값을 서버에 저장하지 않아요. 새로고침해도 이어서 볼 수
            있게 글자만 지금 쓰는 브라우저 탭에 잠깐 두고, 탭을 닫으면 사라져요. 다른 사람과 같이 쓰는 기기라면 다 본 뒤
            탭을 닫아 주세요.
          </li>
          <li>
            <strong>로그인하고 저장한 결과</strong>: 확인한 계약 내용(시급, 근무 요일과 시간, 계약기간, 근무 장소 등)과
            점검 결과, 급여명세서 계산 결과, &lsquo;해결됐어요&rsquo;로 표시한 항목을 이용자가 지우거나 탈퇴할 때까지
            보관해요. 사진과 계약서 원문 문장은 저장하지 않아요. &lsquo;내 계약서&rsquo;에서 지우거나 탈퇴하면 바로
            데이터베이스에서 지워지고 되살릴 수 없어요. 계약서를 지우면 그 계약서로 계산한 급여명세서 결과도 함께
            지워져요.
          </li>
          <li>
            <strong>급여명세서</strong>: 사진과 명세서에서 읽은 값(항목 이름, 지급일 등)은 서버에 저장하지 않아요.
            로그인해서 급여명세서를 확인하면 계산 결과(일한 달, 항목별 판정과 설명 문장, 사장님께 보낼 문장, 덜 받은 금액)를 자동으로
            저장해요. 설명 문장과 사장님께 보낼 문장에는 시급·금액 같은 숫자가 들어 있어요. 일한 연도와 달을 모르면 저장하지 않아요. 계산 결과를
            지우거나, 계산에 쓴 계약서를 지우거나, 그 계약서의 계약 내용을 고치거나, 탈퇴하면 바로 지워져요.
          </li>
          <li>
            <strong>회원번호와 닉네임·이름</strong>(카카오 또는 구글): 로그인 상태를 기억하는 쿠키에 30일 동안 담겨요.
            로그아웃하거나 30일이 지나면 사라져요. 데이터베이스에는 회원번호와 가입한 때가 남고, 저장한 결과에는
            회원번호만 함께 남아요. 닉네임·이름은 데이터베이스에 남기지 않아요. 탈퇴하면 모두 바로 지워요.
          </li>
          <li>
            <strong>접속 IP</strong>: 너무 많은 요청을 막으려고 1분 동안 서버 메모리에서만 쓰고 저장하지 않아요.
          </li>
          <li>
            <strong>이용 기록</strong>: 누구인지 알 수 없는 통계라 서비스를 운영하는 동안 보관해요.
          </li>
          <li>
            서비스를 끝내면 저장한 결과를 모두 지워요. 서버 호스팅 회사는 회사의 정책에 따라 처리 기록을 일정 기간 보관할
            수 있어요. AI 서비스의 보관은 4번에 적었어요.
          </li>
        </ul>
      </Section>

      <Section title="3. 다른 곳에 주는 정보">
        <p>
          개인정보를 다른 사람이나 회사에 제공하지 않아요. 법령에 따라 수사기관 등이 요구하는 경우는 예외예요. 서비스를
          운영하려고 아래 회사에 처리를 맡겨요.
        </p>
        <ul className="mt-2 list-disc space-y-2 pl-5">
          <li>
            <strong>Vercel Inc.</strong>: 웹사이트와 서버 운영. 올린 사진과 입력값이 이 서버를 거쳐 가요.
          </li>
          <li>
            <strong>OpenRouter, Inc.</strong>: 사진과 입력값을 Claude AI로 전달해 계약서를 읽고 설명을 만들어요.
            Claude AI는 Google LLC와 Amazon Web Services, Inc.의 클라우드에서 돌아가요.
          </li>
          <li>
            <strong>Supabase, Inc.</strong>: 로그인해서 저장한 결과(계약 내용과 점검 결과, 급여명세서 계산 결과), 가입
            기록(회원번호와 가입한 때), 이용 기록 보관.
            데이터는 한국(서울) 지역 서버에 저장돼요.
          </li>
        </ul>
      </Section>

      <Section title="4. 해외로 보내는 정보">
        <p>사진을 분석하려면 해외 서비스로 보내야 해요. 개인정보 보호법 제28조의8에 따라 알려 드려요.</p>
        <ul className="mt-2 list-disc space-y-2 pl-5">
          <li>
            <strong>보내는 정보</strong>: 근로계약서·급여명세서 사진(가린 곳은 검게 칠해서 보내고, 가리지 않은
            정보는 그대로 들어 있어요), 확인 화면에서 입력한 값
          </li>
          <li>
            <strong>받는 곳</strong>: OpenRouter, Inc.(미국, privacy@openrouter.ai)와, OpenRouter가 연결하는 Claude AI
            클라우드 회사 두 곳 가운데 하나(Google LLC, 미국, googlekrsupport@google.com. 또는 Amazon Web Services,
            Inc., 미국, aws-korea-privacy@amazon.com). 두 회사는 미국이 아닌 나라의 데이터센터에서 처리할 수도 있어요.
            서버 호스팅은 Vercel Inc.(미국, privacy@vercel.com)
          </li>
          <li>
            <strong>보내는 때와 방법</strong>: &lsquo;분석하기&rsquo;, &lsquo;점검하기&rsquo;, &lsquo;계산해 보기&rsquo;를 누를 때마다 암호화된
            인터넷 연결(HTTPS)로 보내요.
          </li>
          <li>
            <strong>쓰는 곳과 보관 기간</strong>: 계약서·명세서를 읽고 설명을 만드는 데에만 써요. 보낸 사진은 페이체크가
            저장하지 않아요(로그인해서 저장하는 결과는 2번). AI 서비스에는 사진과 입력값을 처리한 뒤 보관하지 않는
            곳으로만 보내도록 설정했어요. 다만 아동 성착취물로 의심되는 내용은 검토와 신고를 위해 보관될 수 있고, 요청한
            때와 사용량 같은 처리 기록(사진과 입력값은 빼고)은 남을 수 있어요.
          </li>
          <li>
            <strong>거부하는 방법</strong>: 사진을 올리지 않으면 해외로 보내지 않아요. 이 경우 계약서 점검은 쓸 수 없어요.
          </li>
        </ul>
      </Section>

      <Section title="5. 이용자의 권리">
        <p>
          이용자는 언제든 내 개인정보를 보거나, 고치거나, 지우거나, 처리를 멈춰 달라고 요청할 수 있어요. 14세 미만이면
          보호자가 대신 요청할 수 있어요.
        </p>
        <ul className="mt-2 list-disc space-y-2 pl-5">
          <li>
            저장한 결과는 로그인한 뒤 &lsquo;마이&rsquo;에서 직접 보고 지울 수 있어요. 저장한 계약 내용이 계약서와
            다르면 &lsquo;계약 내용 고치기&rsquo;로 바로잡을 수 있어요. 고친 내용으로 다시 점검해서 저장해요.
            급여명세서 계산 결과는 &lsquo;마이&rsquo;의 &lsquo;지난 급여명세서&rsquo;나 계산한 직후의 결과 화면에서 보고 지울
            수 있고, 그 계약서를 지우면 함께 지워져요.
          </li>
          <li>
            회원번호를 포함해 내 정보를 모두 지우고 싶다면 &lsquo;마이&rsquo; 맨 아래 &lsquo;회원 탈퇴&rsquo;를 눌러 주세요.
            저장한 결과(계약서 점검 결과와 급여명세서 계산 결과)와 가입 기록(회원번호, 가입한 때)을 바로 모두 지우고, 카카오로 로그인했다면 카카오 연결을 끊고,
            로그아웃해요. 구글로 로그인했다면 구글 연결은 아래처럼 직접 끊어 주세요. 지운
            결과는 되살릴 수 없어요. 직접 하기
            어렵다면 아래 개인정보 보호책임자 이메일로 요청해 주세요. 10일 안에 지우고 알려 드려요.
          </li>
          <li>
            카카오톡 → 설정 → 카카오계정 → 연결된 서비스 관리, 또는 Google 계정 → 보안 → 서드 파티 앱 및 서비스에서
            페이체크 연결을 끊을 수 있어요. 이렇게 끊기만 하면 저장한 결과와 가입 기록은 남으니, 모두 지우려면
            &lsquo;회원 탈퇴&rsquo;를 이용해 주세요.
          </li>
        </ul>
      </Section>

      <Section title="6. 쿠키와 브라우저 저장소">
        <ul className="list-disc space-y-2 pl-5">
          <li>로그인 상태를 기억하려고 쿠키(pc_session)를 30일 동안 써요.</li>
          <li>
            카카오·구글 로그인을 안전하게 마치려고 확인용 쿠키(pc_kakao_state, pc_google_state)를 10분 동안 써요.
          </li>
          <li>새로고침해도 이어 볼 수 있게 읽은 값과 결과(글자만)를 브라우저 탭 저장소에 두고, 탭을 닫으면 지워져요.</li>
          <li>
            브라우저 설정에서 쿠키를 막을 수 있어요. 막으면 로그인과 결과 저장을 쓸 수 없지만, 로그인 없이 하는 점검은
            그대로 쓸 수 있어요.
          </li>
        </ul>
      </Section>

      <Section title="7. 개인정보를 지키는 방법">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            사진은 저장하지 않아요. 가리기는 서버가 아니라 이용자의 기기 안에서 하고, 모든 장이 가리기 화면을 거쳐야 분석할 수
            있어요.
          </li>
          <li>모든 연결은 암호화(HTTPS)해요.</li>
          <li>
            우리 사이트가 아닌 곳의 스크립트를 실행하거나, 화면에 있는 사진을 다른 서버로 보내지 못하게 브라우저 보안 설정을 해 두었어요.
          </li>
          <li>
            저장한 결과는 서버만 아는 비밀 키로만 읽고 쓸 수 있어요. 브라우저에서 데이터베이스에 바로 접근할 수 없어요.
          </li>
          <li>로그인 쿠키는 위조할 수 없게 서명하고, 화면의 스크립트가 읽을 수 없게 설정해요.</li>
          <li>운영자 화면은 지정한 운영자만 볼 수 있고, 거기에도 개인을 알 수 있는 정보는 없어요.</li>
        </ul>
      </Section>

      <Section title="8. 개인정보 보호책임자">
        <p>개인정보에 관한 문의, 열람·삭제 요청, 불만은 아래로 연락해 주세요.</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>책임자: 정예진 (내돈내놔 팀)</li>
          <li>
            이메일:{" "}
            <a href={`mailto:${OWNER_EMAIL}`} className="text-blue-600 underline underline-offset-2">
              {OWNER_EMAIL}
            </a>
          </li>
        </ul>
      </Section>

      <Section title="9. 도움받을 수 있는 곳">
        <p>개인정보 침해로 상담이나 구제가 필요하면 아래 기관에 문의할 수 있어요.</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>개인정보분쟁조정위원회: 국번 없이 1833-6972 (kopico.go.kr)</li>
          <li>개인정보침해신고센터: 국번 없이 118 (privacy.kisa.or.kr)</li>
          <li>대검찰청: 국번 없이 1301 (spo.go.kr)</li>
          <li>경찰청: 국번 없이 182 (ecrm.police.go.kr)</li>
        </ul>
      </Section>

      <Section title="10. 점검 결과에 대해">
        <p>
          페이체크의 결과는 참고용 점검이며 법률 판단이 아니에요. 정확한 확인은 고용노동부 고객상담센터(국번 없이
          1350)에 문의해 주세요.
        </p>
      </Section>

      <Section title="11. 이 방침을 바꿀 때">
        <p>내용을 바꾸면 이 페이지에 바뀐 내용과 날짜를 알려 드려요.</p>
        <p className="mt-2 text-body-sm text-zinc-500">시행일: {EFFECTIVE_DATE}</p>
        <p className="mt-1 text-body-sm text-zinc-500">
          바뀐 내용: 사진과 PDF를 앱 안에서 가리도록 바꾸고, AI 서비스에 보관하지 않는 설정을 적용했어요.
        </p>
        <p className="mt-1 text-body-sm text-zinc-500">만든 곳: 내돈내놔 팀 (AI:ON 2026 출품작)</p>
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
