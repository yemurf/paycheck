import { Check } from "lucide-react";
import { Mascot } from "./Mascot";
import { Reveal } from "./Reveal";
import { CHIP } from "./styles";

// ④ "판정은 코드가, 설명은 AI가 해요"의 그림: 문서를 든 강아지(document) + 칩 2개.
// 화면에 들어오면 강아지가 두 번 들썩인다(한 번만).
// 칩은 누르는 것이 아니라서 버튼처럼 크게 만들지 않는다. 모바일은 세로로, md부터 가로로.
const CHIPS = ["숫자는 코드가 계산한 것만", "근거 조문을 함께"];

export function JudgeArt() {
  return (
    <Reveal className="flex flex-col items-center gap-6">
      <Mascot name="document" sizes="(min-width: 768px) 220px, 190px" className="w-[190px] group-data-[reveal=play]/reveal:animate-hop md:w-[220px]" />
      <ul className="flex flex-col items-center gap-2 md:flex-row md:flex-wrap md:justify-center">
        {CHIPS.map((c) => (
          <li key={c} className={`inline-flex min-h-9 items-center gap-2 rounded-full px-4 text-body-sm font-semibold text-zinc-800 ${CHIP}`}>
            <Check aria-hidden className="size-4 shrink-0 text-blue-600" strokeWidth={2.5} />
            {c}
          </li>
        ))}
      </ul>
    </Reveal>
  );
}
