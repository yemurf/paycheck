import { Mascot } from "./Mascot";
import { Reveal } from "./Reveal";
import { StatFigure } from "./StatFigure";
import { CARD } from "./styles";

// ① "보기 어려운 계약서, 같이 봐요"의 그림: 고민하는 강아지(thinking) + 통계 카드 3개.
// 지어낸 수치가 아니라 공개된 설문 결과다. 화면에는 숫자와 짧은 설명만 두고 출처는 여기와 README "왜 필요한가"에 둔다.
// 두 조사 모두 연령을 나누지 않았으므로 "20대"가 아니라 "알바생"으로 쓴다. 숫자를 고치면 README 표와 설명 문단도 같이 고친다.
//   2025년 1월: 알바천국, 알바생 2,457명. 임금 관련 문제 경험 48.0%, 가장 많은 유형은 주휴수당 등 수당 지연·미지급(37.3%, 복수응답).
//     대응하지 않은 사람이 고른 이유 중 "어떻게 대응해야 할지 몰라서" 38.5%(복수응답).
//     https://magazine.hankyung.com/job-joy/article/202501210145d
//   2026년 6월: 알바천국, 알바 경험 회원 1,804명. 최저시급 미달 경험 31.9%, 그중 근로계약서 미작성 49%.
//     https://www.hankyung.com/article/202606196471g
const STATS = [
  { value: 48, decimals: 0, label: "늦게 받거나 덜 받은 적 있어요", place: "lg:top-14 lg:left-0" },
  { value: 31.9, decimals: 1, label: "최저시급보다 적게 받았어요", place: "lg:top-0 lg:right-[6%]" },
  { value: 38.5, decimals: 1, label: "대응법을 몰라 넘어갔어요", place: "lg:top-37 lg:right-0" },
];

// 화면에 들어오면 강아지가 갸웃하고, 카드가 0.08초 간격으로 올라오며 숫자를 0부터 센다(한 번만).
// 대기 시간과 fill-mode는 인라인 style로 준다. 클래스로 주면 animate-screen-in의 animation 축약 속성에 덮여,
// 차례를 기다리는 카드가 잠깐 보였다 사라지는 깜빡임이 생긴다.
const cardDelay = (i: number) => 150 + i * 80;

// 1024px 미만: 강아지 아래에 카드를 한 줄씩(숫자 왼쪽, 설명 오른쪽).
// 1024px부터: 카드를 강아지 둘레에 띄운다. 카드가 강아지보다 위(z-10)라서 강아지가 숫자를 가리지 않는다.
// (768~1023px의 두 칸 배치에서는 그림 칸이 좁아 띄우면 카드끼리 겹친다)
export function StatsArt() {
  return (
    <Reveal className="grid gap-3 lg:relative lg:block lg:h-[360px]">
      <div className="mb-1 justify-self-center lg:absolute lg:bottom-0 lg:left-1/2 lg:m-0 lg:-translate-x-1/2">
        <Mascot name="thinking" sizes="(min-width: 1024px) 250px, 170px" className="w-[170px] origin-bottom group-data-[reveal=play]/reveal:animate-tilt lg:w-[250px]" />
      </div>
      <ul className="contents">
        {STATS.map((s, i) => (
          <li
            key={s.label}
            style={{ animationDelay: `${cardDelay(i)}ms`, animationFillMode: "backwards" }}
            className={`relative z-10 flex items-center gap-4 squircle-2xl px-5 py-4 group-data-[reveal=play]/reveal:animate-screen-in group-data-[reveal=wait]/reveal:opacity-0 lg:absolute lg:flex-col lg:items-start lg:gap-0 lg:px-4 lg:py-3 ${CARD} ${s.place}`}
          >
            <strong className="min-w-18 text-title1 text-blue-600 tabular-nums lg:min-w-0">
              <StatFigure value={s.value} decimals={s.decimals} delay={cardDelay(i)} />
            </strong>
            <span className="text-body-sm text-zinc-600 lg:text-caption">{s.label}</span>
          </li>
        ))}
      </ul>
    </Reveal>
  );
}
