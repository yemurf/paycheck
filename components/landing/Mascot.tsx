import Image, { getImageProps } from "next/image";
import { preload } from "react-dom";

// 랜딩의 강아지 마스코트. 모두 이 컴포넌트로 그린다 (public/images/mascot/, 투명 배경 PNG).
// 장식이라 화면 낭독기에서는 가린다(alt="", aria-hidden). 강아지가 글자나 숫자를 가리지 않게 놓는 것은 쓰는 쪽이 책임진다.
// width·height는 원본 크기(비율 계산용)이고, 보이는 크기는 className(w-*)과 sizes로 정한다.
const MASCOTS = {
  wave: [435, 433],
  thinking: [426, 434],
  alert: [429, 432],
  hello: [424, 427],
  document: [406, 427],
  smile: [413, 427],
} as const;

export type MascotName = keyof typeof MASCOTS;

const src = (name: MascotName) => `/images/mascot/mascot-${name}.png`;

// 곧 띄울 강아지를 미리 받아 둔다(렌더 중에 불러도 된다). Mascot과 같은 name·sizes를 넘겨야 같은 파일을 받는다.
// 예: AI를 기다리는 화면(WorkingScreen)은 버튼을 누르는 순간 뜨는데, 그때 받기 시작하면 강아지 없이 빈 화면이 잠깐 보인다.
export function preloadMascot(name: MascotName, sizes: string) {
  const [width, height] = MASCOTS[name];
  const { props } = getImageProps({ src: src(name), alt: "", width, height, sizes });
  preload(props.src, { as: "image", imageSrcSet: props.srcSet, imageSizes: props.sizes });
}

export function Mascot({
  name,
  sizes,
  className = "",
  eager = false,
}: {
  name: MascotName;
  // 보이는 폭. 예: "(min-width: 1024px) 250px, 170px"
  sizes: string;
  className?: string;
  // 첫 화면에서 가장 큰 그림(히어로)만 바로 불러온다. 나머지는 화면에 가까워질 때 불러온다
  eager?: boolean;
}) {
  const [width, height] = MASCOTS[name];
  return (
    <Image
      src={src(name)}
      alt=""
      aria-hidden
      width={width}
      height={height}
      sizes={sizes}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      draggable={false}
      className={`h-auto select-none ${className}`}
    />
  );
}
