// 브라우저 전용. PDF 계약서를 장마다 이미지로 바꿔서 사진과 똑같이 다룬다.
// 서버로는 이미지만 가니, 크기 한도와 미리보기를 사진과 같은 방식으로 처리할 수 있다.
import { MAX_SIDE, photoFromCanvas, whiteCanvas, type Photo } from "./image";

export class PdfError extends Error {
  // BLANK: 열리기는 했지만 그려 보니 아무것도 없는 PDF
  constructor(public code: "PASSWORD" | "UNREADABLE" | "BLANK") {
    super(code);
  }
}

// 급여 프로그램이 만든 PDF는 글꼴을 파일에 넣지 않고 이름(돋움 등)만 적어 두는 경우가 많다.
// 그런 PDF의 한글을 그리려면 글자 변환표(cMap)가 있어야 한다. 없으면 글자 없이 빈 종이만 그려진다.
// public/pdfjs는 node_modules/pdfjs-dist의 cmaps, standard_fonts 폴더를 복사한 것이다. pdfjs-dist를 올리면 다시 복사한다:
//   cp -R node_modules/pdfjs-dist/cmaps node_modules/pdfjs-dist/standard_fonts public/pdfjs/
const PDF_ASSETS = { cMapUrl: "/pdfjs/cmaps/", cMapPacked: true, standardFontDataUrl: "/pdfjs/standard_fonts/" };

// 그린 결과가 흰 종이뿐인지. 작게 줄여서 어두운 점이 하나라도 있는지 본다.
function isBlank(canvas: HTMLCanvasElement): boolean {
  const small = document.createElement("canvas");
  small.width = 96;
  small.height = Math.max(1, Math.round((96 * canvas.height) / canvas.width));
  const ctx = small.getContext("2d")!;
  ctx.drawImage(canvas, 0, 0, small.width, small.height);
  const { data } = ctx.getImageData(0, 0, small.width, small.height);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] + data[i + 1] + data[i + 2] < 720) return false; // 흰색(765)보다 눈에 띄게 어두운 점
  }
  return true;
}

export async function loadPdfPages(file: Blob, maxPages: number): Promise<{ photos: Photo[]; totalPages: number }> {
  // pdf.js는 크니까 PDF를 고를 때만 불러온다
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerPort) {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), {
      type: "module",
    });
  }

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), ...PDF_ASSETS });
  let doc;
  try {
    doc = await task.promise;
  } catch (e) {
    throw new PdfError(e instanceof Error && e.name === "PasswordException" ? "PASSWORD" : "UNREADABLE");
  }

  try {
    const photos: Photo[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: MAX_SIDE / Math.max(base.width, base.height) });
      const { canvas } = whiteCanvas(Math.round(viewport.width), Math.round(viewport.height));
      await page.render({ canvas, viewport, background: "#ffffff" }).promise;
      // 빈 장은 올리지 않는다 (AI에게 흰 종이를 보내 봐야 읽을 것이 없다)
      if (!isBlank(canvas)) photos.push({ ...(await photoFromCanvas(canvas)), fromPdf: true });
    }
    if (photos.length === 0) throw new PdfError("BLANK");
    return { photos, totalPages: doc.numPages };
  } finally {
    await task.destroy();
  }
}
