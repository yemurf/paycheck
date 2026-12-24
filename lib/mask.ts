// 브라우저에서 사진에 검은 상자를 칠해 개인정보를 가린다 (components/MaskEditor.tsx).
// 흐림이나 모자이크는 복원될 수 있어서 불투명한 검은 사각형만 쓴다. 상자를 겹쳐 두는 것이 아니라 새 JPEG에 칠해 넣는다.
import { photoFromCanvas, whiteCanvas, type Photo } from "./image";

// 사진 안의 위치. 가로·세로를 각각 0~1로 적어서, 화면에 보이는 크기나 확대와 관계없이 같은 곳을 가리킨다
export type MaskBox = { x: number; y: number; w: number; h: number };

export type Point = { x: number; y: number };
type Rect = { left: number; top: number; width: number; height: number };

// 이보다 짧게 끌면 잘못 누른 것으로 본다 (화면 px)
const TAP = 8;
// 상자의 최소 두께 (화면 px). 글자 한 줄을 옆으로 쓱 그으면 높이가 0에 가까워서, 줄이 가려지게 두껍게 한다.
// 폰 폭에 맞춘 A4 계약서의 줄 간격이 12px쯤이다. 더 두꺼우면 옆줄까지 덮는다
const MIN_THICKNESS = 12;

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

// 한 방향의 시작과 끝. 최소 두께보다 얇으면 가운데를 두고 양쪽으로 넓힌 뒤, 사진 밖은 잘라 낸다
function span(from: number, to: number, start: number, size: number) {
  const grow = Math.max(0, MIN_THICKNESS - Math.abs(to - from)) / 2;
  return {
    start: clamp(Math.min(from, to) - grow - start, 0, size) / size,
    end: clamp(Math.max(from, to) + grow - start, 0, size) / size,
  };
}

// 손가락을 끈 자리(화면 좌표)를 사진 안의 상자로 바꾼다. image는 화면에 보이는 사진의 자리.
// 어느 방향으로 끌어도 되고, 사진 밖으로 나간 부분은 잘라 낸다. 살짝 누르기만 했거나 사진에 닿지 않았으면 null
export function boxFromDrag(from: Point, to: Point, image: Rect): MaskBox | null {
  if (image.width <= 0 || image.height <= 0) return null;
  if (Math.abs(to.x - from.x) < TAP && Math.abs(to.y - from.y) < TAP) return null;
  const x = span(from.x, to.x, image.left, image.width);
  const y = span(from.y, to.y, image.top, image.height);
  if (x.end <= x.start || y.end <= y.start) return null;
  return { x: x.start, y: y.start, w: x.end - x.start, h: y.end - y.start };
}

// 사진을 얼마나 키우고(scale) 어디로 옮겨(x, y) 보고 있는지. 칸의 가운데가 기준이고, 1배면 칸에 꼭 맞는다
export type View = { scale: number; x: number; y: number };
export const FIT: View = { scale: 1, x: 0, y: 0 };
const MAX_SCALE = 5;

// 손가락 아래에 있던 곳(from)이 손가락을 따라가게(to) 키우고 옮긴다. 두 점은 칸의 가운데에서 잰 거리다.
// sheet는 1배일 때 사진의 크기, stage는 사진을 담은 칸의 크기. 사진이 칸 밖으로 밀려나 빈 곳이 생기지 않게 막는다
export function moveView(
  view: View,
  from: Point,
  to: Point,
  zoom: number,
  sheet: { width: number; height: number },
  stage: { width: number; height: number },
): View {
  const scale = clamp(view.scale * zoom, 1, MAX_SCALE);
  const ratio = scale / view.scale;
  const roomX = Math.max(0, (sheet.width * scale - stage.width) / 2);
  const roomY = Math.max(0, (sheet.height * scale - stage.height) / 2);
  return {
    scale,
    x: clamp(to.x - (from.x - view.x) * ratio, -roomX, roomX),
    y: clamp(to.y - (from.y - view.y) * ratio, -roomY, roomY),
  };
}

// 상자들을 검게 칠한다. 소수점 자리에서 글자 가장자리가 비치지 않게 픽셀 바깥쪽으로 맞추고 1px씩 더 넓힌다
export function paintMasks(
  ctx: Pick<CanvasRenderingContext2D, "fillStyle" | "fillRect">,
  boxes: MaskBox[],
  width: number,
  height: number,
) {
  ctx.fillStyle = "#000";
  for (const box of boxes) {
    const left = clamp(Math.floor(box.x * width) - 1, 0, width);
    const top = clamp(Math.floor(box.y * height) - 1, 0, height);
    const right = clamp(Math.ceil((box.x + box.w) * width) + 1, 0, width);
    const bottom = clamp(Math.ceil((box.y + box.h) * height) + 1, 0, height);
    ctx.fillRect(left, top, right - left, bottom - top);
  }
}

// 상자를 칠한 새 사진을 돌려준다. 받는 쪽은 옛 사진(가리기 전)과 바꿔치기하고 옛 미리보기 주소를 해제한다.
// 상자 좌표는 남기지 않고 개수만 더한다. 새 JPEG를 만들지 못하면 예외가 난다(옛 사진으로 대신하지 않는다)
export async function maskPhoto(photo: Photo, boxes: MaskBox[]): Promise<Photo> {
  const bitmap = await createImageBitmap(photo.blob);
  const { canvas, ctx } = whiteCanvas(bitmap.width, bitmap.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  paintMasks(ctx, boxes, canvas.width, canvas.height);
  return { ...photo, ...(await photoFromCanvas(canvas)), id: photo.id, masks: (photo.masks ?? 0) + boxes.length };
}
