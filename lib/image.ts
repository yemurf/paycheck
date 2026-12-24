// 브라우저 전용. 사진을 업로드 전에 축소한다.
// 고른 사진과 PDF는 가리기 화면(components/MaskEditor.tsx)에서 한 장씩 가린다. 가리기 전 사진은 이 브라우저 안에만 있고,
// 한 장을 마칠 때 가린 새 사진으로 바꿔치기한다(lib/mask.ts). 원본을 따로 두는 칸은 만들지 않는다.
import { SAMPLES, type SampleId } from "./samples";

export const MAX_SIDE = 1600; // PRD 8장: 업로드 전 긴 변 1,600px

export type Photo = {
  id: string;
  src: string; // 미리보기용 object URL
  blob: Blob; // 축소한 JPEG. 서버로는 이것만 보낸다
  width: number;
  height: number;
  masks?: number; // 앱에서 가린 곳의 수. 0이면 가릴 것이 없다고 한 장, 없으면 아직 확인하지 않은 장(blob이 가리기 전 사진이다)
};

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/jpeg", quality),
  );
}

// 캔버스를 JPEG로 만들어 Photo로 돌려준다
export async function photoFromCanvas(canvas: HTMLCanvasElement): Promise<Photo> {
  const blob = await canvasToJpeg(canvas, 0.85);
  // crypto.randomUUID는 https에서만 있어서, 같은 와이파이로 폰 테스트(http://192.168…)할 때 깨진다
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return { id, src: URL.createObjectURL(blob), blob, width: canvas.width, height: canvas.height };
}

// 흰 바탕을 깐 캔버스. PNG의 투명한 부분이 JPEG에서 검게 변하지 않게 한다.
export function whiteCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}

// 사진을 열어 긴 변 1,600px JPEG로 바꾼다. HEIC를 못 여는 브라우저면 예외.
export async function loadPhoto(file: Blob): Promise<Photo> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const { canvas, ctx } = whiteCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return photoFromCanvas(canvas);
}

// 장이 많아 합계가 budget을 넘으면, 보내기 직전에 모든 장을 같은 단계로 더 줄인다.
// 화질을 먼저 낮추고, 그래도 넘으면 크기를 줄인다. 미리보기(src)는 그대로 두고 보낼 blob만 바꾼다.
const SHRINK_STEPS = [
  { side: MAX_SIDE, quality: 0.75 },
  { side: MAX_SIDE, quality: 0.6 },
  { side: 1300, quality: 0.6 },
  { side: 1100, quality: 0.55 },
];

export async function fitPhotosToBudget(photos: Photo[], budget: number): Promise<Blob[]> {
  const total = (blobs: Blob[]) => blobs.reduce((sum, b) => sum + b.size, 0);
  let blobs = photos.map((p) => p.blob);
  if (total(blobs) <= budget) return blobs;
  for (const step of SHRINK_STEPS) {
    blobs = await Promise.all(
      photos.map(async (p) => {
        const bitmap = await createImageBitmap(p.blob);
        const scale = Math.min(1, step.side / Math.max(bitmap.width, bitmap.height));
        const { canvas, ctx } = whiteCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        return canvasToJpeg(canvas, step.quality);
      }),
    );
    if (total(blobs) <= budget) break;
  }
  // 마지막 단계로도 넘으면 그대로 보낸다. 서버가 거절하면 화면에 안내가 나온다.
  return blobs;
}

// 체험용 샘플 계약서 (lib/samples.ts). 장마다 사진과 같은 방식으로 줄여서 돌려준다. 이미 가린 예시라 확인을 마친 장(masks 0)이다
export async function loadSamplePhotos(id: SampleId): Promise<Photo[]> {
  const sample = SAMPLES.find((s) => s.id === id) ?? SAMPLES[0];
  return Promise.all(
    sample.pages.map(async (src) => {
      const res = await fetch(src);
      if (!res.ok) throw new Error(`sample not found: ${src}`);
      return { ...(await loadPhoto(await res.blob())), masks: 0 };
    }),
  );
}
