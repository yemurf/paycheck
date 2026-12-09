import { Mascot, type MascotName } from "./Mascot";

// 카드 위로 고개를 내민 강아지. 카드 바로 위에 놓고 아래쪽 16px을 카드 뒤로 숨긴다(-mb-4, 카드는 z-10).
// 카드가 강아지 아래를 가리는 구조라 강아지가 카드 글자를 가릴 수 없다. 움직이지 않는다(히어로·통계·판정·마지막 CTA의 강아지만 한 번 움직인다).
// side: 카드의 어느 쪽 위 모서리에 걸칠지. className으로 데스크톱 배치를 덧붙인다(모바일에는 absolute 위치값을 쓰지 않는다).
export function Peek({
  name,
  side,
  className = "",
  imgClassName = "w-28",
  sizes = "112px",
}: {
  name: MascotName;
  side: "left" | "right";
  className?: string;
  imgClassName?: string;
  sizes?: string;
}) {
  return (
    <div className={`relative z-0 -mb-4 flex px-6 ${side === "right" ? "justify-end" : "justify-start"} ${className}`}>
      <Mascot name={name} sizes={sizes} className={imgClassName} />
    </div>
  );
}
