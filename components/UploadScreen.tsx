"use client";

import { Check, ChevronLeft, ChevronRight, PenLine, Plus, X, ZoomIn } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api-client";
import { loadPhoto, type Photo } from "@/lib/image";
import { loadPdfPages, PdfError } from "@/lib/pdf";
import { SAMPLES, type SampleId } from "@/lib/samples";
import { MAX_PAGES } from "@/lib/upload-limits";
import { ErrorBox, PrimaryButton, ScreenHeader, SecondaryButton, useHideWhileWorking, WorkingScreen } from "./ui";

const EXTRACT_STEPS = [
  { at: 0, text: "사진을 보내고 있어요" },
  { at: 2, text: "계약서 글자를 읽고 있어요" },
  { at: 8, text: "급여와 근무시간을 정리하고 있어요" },
  { at: 15, text: "빠진 항목이 없는지 살펴보고 있어요" },
  { at: 22, text: "거의 다 됐어요" },
];

// 올리는 문서에 따라 달라지는 문구. 기본은 계약서이고, 급여명세서 대조(PayslipFlow)가 명세서용을 넘긴다.
export type UploadDoc = {
  name: string; // "계약서", "급여명세서"
  workingTitle: string;
  steps: { at: number; text: string }[];
  // 가리기 안내 아래의 도움말. 도움말 하나를 문장별로 나눠 적는다 (문장마다 줄을 나눠 보여 준다)
  // 한 문장이 길어 중간에서 어색하게 끊기면 그 문장도 의미 묶음으로 나눠 적는다
  tips: string[][];
  // 가려야 할 정보. 문구에 "{maskItems}를", "{maskItems}가"로 붙으니 받침 없는 말로 끝낸다
  maskItems: string;
  maskNote?: string[]; // 가리기 안내에 덧붙이는 설명 (문장별)
};

// 안내문은 문장(의미 묶음)마다 줄을 나눈다. 문장 중간에서 줄이 바뀌지 않고, 한 문장이 두 줄이 되면 길이를 비슷하게 맞춘다.
const LINE = "block text-balance";

const CONTRACT_DOC: UploadDoc = {
  name: "계약서",
  workingTitle: "계약서를 읽고 있어요",
  steps: EXTRACT_STEPS,
  tips: [
    ["계약서 전체가 나오게, 밝은 곳에서 찍은 사진이 좋아요"],
    ["계약서가 여러 장이면 모두 올려 주세요"],
    // 둘째 문장은 한 줄에 안 들어가서 '사진 앱'이 갈라지지 않게 미리 나눠 둔다
    [
      "PDF는 가릴 정보가 모두 가려진 것만 올려 주세요.",
      "가려져 있지 않다면 화면을 캡처해",
      "사진 앱에서 가린 뒤 사진으로 올려 주세요",
    ],
  ],
  maskItems: "주민등록번호, 계좌번호, 주소, 연락처, 서명, 사업주 정보",
  // '근무 장소'는 R5(필수 기재사항)가 보는 항목이라, 가리면 빠진 항목으로 잘못 나온다
  maskNote: ["사업주 정보는 상호, 대표자 이름, 사업장 주소와 전화번호예요.", "'근무 장소' 칸은 점검하는 항목이니 가리지 마세요."],
};

type Props<T> = {
  photos: Photo[];
  isSample?: boolean;
  sampleId?: SampleId | null; // 샘플 체험 중에 고른 샘플. 아직 안 골랐으면 null
  onPickSample?: (id: SampleId | null) => void; // null이면 고른 것을 취소
  onPhotosChange: (photos: Photo[]) => void;
  extract: (photos: Photo[]) => Promise<T>; // 사진을 서버로 보내 읽은 값을 받는다
  onExtracted: (data: T) => void;
  onBack: () => void;
  doc?: UploadDoc;
};

export function UploadScreen<T>({
  photos,
  isSample = false,
  sampleId = null,
  onPickSample = () => {},
  onPhotosChange,
  extract,
  onExtracted,
  onBack,
  doc = CONTRACT_DOC,
}: Props<T>) {
  const [loading, setLoading] = useState(false);
  const rememberScroll = useHideWhileWorking(loading); // 분석하는 동안 이 화면을 감추고, 실패하면 보던 자리로
  const [error, setError] = useState<string | null>(null);
  // 크게 볼 사진들과 처음 보여줄 장. 여러 장이면 넘겨 볼 수 있다
  const [viewing, setViewing] = useState<{ srcs: string[]; start: number } | null>(null);
  const [converting, setConverting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const hasPdf = photos.some((p) => p.fromPdf);
  // 장이 많으면(긴 PDF) 3열로 작게 보여 준다
  const compact = photos.length > 4;

  // 사진은 바로 줄이고, PDF는 앞에서부터 남은 장 수만큼 이미지로 바꾼다
  async function addFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    setError(null);
    setNotice(null);
    setConverting(true);
    const added: Photo[] = [];
    try {
      for (const file of Array.from(list)) {
        const room = MAX_PAGES - photos.length - added.length;
        if (room <= 0) break;
        if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
          const { photos: pages, totalPages } = await loadPdfPages(file, room);
          added.push(...pages);
          if (totalPages > room) {
            setNotice(`PDF가 ${totalPages}쪽이라 앞 ${room}쪽만 올렸어요. ${doc.name}는 ${MAX_PAGES}장까지 볼 수 있어요.`);
          }
        } else {
          added.push(await loadPhoto(file));
        }
      }
    } catch (e) {
      setError(
        e instanceof PdfError
          ? e.code === "PASSWORD"
            ? "암호가 걸린 PDF는 열 수 없어요. 암호를 푼 PDF나 사진으로 올려 주세요."
            : e.code === "BLANK"
              ? "PDF의 글자를 그리지 못했어요. PDF를 연 화면을 캡처해서 사진으로 올려 주세요."
              : "PDF를 열 수 없어요. 다른 파일이나 사진으로 다시 올려 주세요."
          : "사진을 열 수 없어요. 다른 사진으로 다시 올려주세요.",
      );
    } finally {
      setConverting(false);
    }
    if (added.length > 0) onPhotosChange([...photos, ...added]);
  }

  function removePhoto(id: string) {
    const photo = photos.find((p) => p.id === id);
    if (photo) URL.revokeObjectURL(photo.src);
    onPhotosChange(photos.filter((p) => p.id !== id));
  }

  async function submit() {
    rememberScroll();
    setLoading(true);
    setError(null);
    try {
      onExtracted(await extract(photos));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "분석이 늦어지고 있어요. 잠시 후 다시 눌러주세요.");
    } finally {
      setLoading(false);
    }
  }

  return (
    // 분석하는 동안에는 이 화면을 감춘다. 덮개(WorkingScreen, body에 뜬다) 아래에서 스크롤되며 꺼진 버튼이 비치지 않게
    <div className={`flex flex-1 flex-col ${loading ? "hidden" : ""}`}>
      {viewing && <PhotoViewer name={doc.name} srcs={viewing.srcs} start={viewing.start} onClose={() => setViewing(null)} />}
      {loading && (
        // AI를 기다리는 최대 시간이 1분 가까이 된다 (1~2장은 30초에 재시도 1번, 3장 이상은 55초. lib/upload-limits.ts)
        <WorkingScreen
          title={doc.workingTitle}
          steps={doc.steps}
          expectedSeconds={18}
          note="최대 1분까지 걸릴 수 있어요. 화면을 닫지 말고 기다려 주세요."
        />
      )}
      <ScreenHeader title={`${doc.name} 사진 올리기`} onBack={loading ? undefined : onBack} />

      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf"
        multiple
        hidden
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = "";
        }}
      />

      <div className="flex-1">
        {isSample ? (
          <p id="sample-pick-title" className="text-body text-zinc-700">
            <span className={LINE}>체험할 샘플 계약서를 골라 주세요.</span>
            <span className={LINE}>
              아래 <strong>분석하기</strong>를 누르면 실제로 점검되는 과정을 볼 수 있어요.
            </span>
          </p>
        ) : (
          <MaskGuide items={doc.maskItems} note={doc.maskNote} tips={doc.tips} />
        )}

        {isSample && (
          // 사진을 누르면 고르고(오른쪽 위 체크), 아래 '크게 보기'를 누르면 확대한다
          <ul role="group" aria-labelledby="sample-pick-title" className="mt-6 grid grid-cols-2 gap-3">
            {SAMPLES.map((s) => {
              const selected = s.id === sampleId;
              return (
                <li key={s.id} className="animate-screen-in">
                  {/* 사진과 그 위에 겹치는 것(체크, 장 수, 크게 보기)만 묶는다. 이름은 아래에 따로 */}
                  <div className="relative">
                    <button
                      type="button"
                      aria-pressed={selected}
                      aria-label={`${s.name} 계약서 고르기`}
                      onClick={() => onPickSample(selected ? null : s.id)}
                      className={`relative block w-full overflow-hidden squircle-xl transition active:scale-[0.98] ${
                        selected ? "ring-2 ring-blue-600" : "border border-zinc-200"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- 정적 샘플 이미지 */}
                      <img src={s.pages[0]} alt="" className="aspect-[3/4] w-full object-cover object-top" />
                    </button>
                    {/* 고른 표시. 고르지 않은 것은 빈 원으로 고를 수 있다는 것만 보여준다 */}
                    <span
                      aria-hidden
                      className={`pointer-events-none absolute top-2 right-2 flex size-7 items-center justify-center rounded-full ${
                        selected ? "bg-blue-600 text-white" : "bg-white/80 ring-2 ring-zinc-300"
                      }`}
                    >
                      {selected && <Check className="size-4" strokeWidth={3} />}
                    </span>
                    {s.pages.length > 1 && (
                      <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-caption font-semibold text-white">
                        {s.pages.length}장
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setViewing({ srcs: s.pages, start: 0 })}
                      aria-label={`${s.name} 계약서 크게 보기`}
                      className="absolute inset-x-0 bottom-0 flex min-h-11 items-end justify-center gap-1 rounded-b-xl bg-gradient-to-t from-black/60 to-transparent pb-2 text-caption font-semibold text-white"
                    >
                      <ZoomIn aria-hidden className="size-3.5" />
                      크게 보기
                    </button>
                  </div>
                  <p className={`mt-1.5 min-h-[1lh] text-center text-body-sm ${selected ? "font-semibold text-blue-700" : "text-zinc-600"}`}>
                    {s.name}
                  </p>
                </li>
              );
            })}
          </ul>
        )}

        {!isSample && photos.length > 0 && (
          <ul className={`mt-6 grid gap-3 ${compact ? "grid-cols-3" : "grid-cols-2"}`}>
            {photos.map((p, i) => (
              <li key={p.id} className="relative animate-screen-in">
                <button
                  onClick={() => setViewing({ srcs: photos.map((x) => x.src), start: i })}
                  aria-label={`${doc.name} ${i + 1}장 크게 보기`}
                  className="relative block w-full overflow-hidden squircle-xl border border-zinc-200 transition active:scale-[0.98]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- 로컬 object URL */}
                  <img
                    src={p.src}
                    alt={`${doc.name} ${i + 1}장`}
                    className="aspect-[3/4] w-full object-cover object-top"
                  />
                  {!compact && (
                    <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-black/60 to-transparent pt-6 pb-2 text-caption font-semibold text-white">
                      <ZoomIn aria-hidden className="size-3.5" />
                      눌러서 크게 보기
                    </span>
                  )}
                </button>
                <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-caption font-semibold text-white">
                  {p.fromPdf && !compact ? `${i + 1}장 · PDF` : `${i + 1}장`}
                </span>
                {!isSample && (
                  <button
                    onClick={() => removePhoto(p.id)}
                    aria-label={`${i + 1}장 빼기`}
                    className="absolute top-0 right-0 flex size-11 items-center justify-center"
                  >
                    {/* 보이는 원은 28px 그대로, 누르는 영역만 44px */}
                    <span className="flex size-7 items-center justify-center rounded-full bg-black/60 text-white">
                      <X aria-hidden className="size-4" />
                    </span>
                  </button>
                )}
              </li>
            ))}
            {photos.length < MAX_PAGES && !isSample && (
              <li>
                <button
                  onClick={() => input.current?.click()}
                  className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 squircle-xl border-2 border-dashed border-zinc-300 text-body-sm font-semibold text-zinc-500 transition active:scale-[0.98]"
                >
                  <Plus aria-hidden className="size-6" strokeWidth={1.75} />
                  다음 장 추가
                </button>
              </li>
            )}
          </ul>
        )}
      </div>

      <div className="mt-6 space-y-3 pb-4">
        {error && <ErrorBox>{error}</ErrorBox>}
        {notice && <p className="squircle-xl bg-zinc-100 px-4 py-3 text-body-sm text-zinc-700">{notice}</p>}
        {photos.length === 0 && !isSample ? (
          <PrimaryButton disabled={converting} onClick={() => input.current?.click()}>
            {converting ? "PDF를 여는 중이에요…" : "가린 사진이나 PDF 고르기"}
          </PrimaryButton>
        ) : (
          <>
            {!isSample &&
              (hasPdf ? (
                // 긴 경고라 문장마다 줄을 나누면 다섯 줄로 잘게 쪼개진다. 굵은 첫 문장만 한 줄로 두고 나머지는 이어 쓴다.
                // 마지막 줄에 낱말 하나만 남지 않게 하고(text-pretty), '사진 앱에서'는 갈라지지 않게 묶는다
                <p role="alert" className="squircle-xl bg-amber-50 p-4 text-body text-pretty text-amber-900 ring-1 ring-amber-200">
                  <strong className="block">PDF는 올린 그대로 보내요.</strong>
                  사진을 눌러{" "}
                  <strong className="rounded bg-red-200 box-decoration-clone px-1 text-zinc-900">
                    {doc.maskItems}가 보이는지 확인해 주세요.
                  </strong>{" "}
                  보이면 ✕로 빼고, 화면을 캡처해 <span className="whitespace-nowrap">사진 앱에서</span> 가린 뒤 사진으로 올려
                  주세요.
                </p>
              ) : (
                // 가릴 정보 목록과 부탁하는 말 사이에서 줄을 바꾼다
                <p className="text-center text-body-sm text-zinc-500">
                  <span className={LINE}>{doc.maskItems}가</span>
                  <span className={LINE}>가려졌는지 한 번 더 확인해 주세요.</span>
                </p>
              ))}
            {/* 샘플은 하나를 골라야(체크) 분석할 수 있다 */}
            <PrimaryButton arrow disabled={loading || converting || photos.length === 0} onClick={submit}>
              분석하기
            </PrimaryButton>
            {!isSample && photos.length < MAX_PAGES && (
              <SecondaryButton disabled={converting} onClick={() => input.current?.click()}>
                {converting ? "PDF를 여는 중이에요…" : `${doc.name} 다음 장 추가`}
              </SecondaryButton>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// 사진을 전체 화면으로 본다. 확대하면 가로로 넓어지고, 손가락으로 밀어서 구석까지 볼 수 있다.
function PhotoViewer({ name, srcs, start, onClose }: { name: string; srcs: string[]; start: number; onClose: () => void }) {
  const [zoomed, setZoomed] = useState(false);
  const [page, setPage] = useState(start);
  const src = srcs[page];
  const turn = (to: number) => {
    setPage(to);
    setZoomed(false); // 다른 장으로 넘기면 화면에 맞춘 상태로 본다
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden"; // 뒤 화면이 같이 스크롤되지 않게
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div role="dialog" aria-modal aria-label={`${name} 크게 보기`} className="fixed inset-0 z-50 flex animate-screen-in flex-col bg-zinc-950">
      <div className="flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <button
          onClick={() => setZoomed(!zoomed)}
          className="flex min-h-11 items-center gap-1 rounded-full bg-white/15 px-4 text-body-sm font-semibold text-white active:bg-white/25"
        >
          {zoomed ? (
            "화면에 맞추기"
          ) : (
            <>
              <ZoomIn aria-hidden className="size-4" />
              확대
            </>
          )}
        </button>
        <button
          onClick={onClose}
          aria-label="닫기"
          className="flex size-11 items-center justify-center rounded-full bg-white/15 text-white active:bg-white/25"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <div className="flex-1 overflow-auto overscroll-contain" onDoubleClick={() => setZoomed(!zoomed)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- 로컬 object URL */}
        <img
          src={src}
          alt={`${name} 크게 보기`}
          className={zoomed ? "w-[220%] max-w-none" : "mx-auto h-full w-full object-contain"}
        />
      </div>
      <div className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {srcs.length > 1 && (
          // 여러 장이면 이전·다음 장으로 넘긴다
          <div className="mb-2 flex items-center justify-between">
            <button
              onClick={() => turn(page - 1)}
              disabled={page === 0}
              aria-label="이전 장"
              className="flex size-11 items-center justify-center rounded-full bg-white/15 text-white active:bg-white/25 disabled:opacity-30"
            >
              <ChevronLeft aria-hidden className="size-5" />
            </button>
            <p className="text-body-sm font-semibold text-white">
              {page + 1} / {srcs.length}장
            </p>
            <button
              onClick={() => turn(page + 1)}
              disabled={page === srcs.length - 1}
              aria-label="다음 장"
              className="flex size-11 items-center justify-center rounded-full bg-white/15 text-white active:bg-white/25 disabled:opacity-30"
            >
              <ChevronRight aria-hidden className="size-5" />
            </button>
          </div>
        )}
        <p className="text-center text-caption text-white/70">
          {zoomed ? "손가락으로 밀어서 볼 수 있어요" : "두 번 눌러도 확대돼요"}
        </p>
      </div>
    </div>
  );
}

const MASK_STEPS = [
  { phone: "아이폰", steps: ["사진", "편집", "마크업(펜)", "칠하고 완료"] },
  { phone: "갤럭시", steps: ["갤러리", "편집(연필)", "그리기", "칠하고 저장"] },
];

// 사진 앱에서 직접 가리는 방법 안내.
// 노란색은 '직접 확인해야 하는 것'(확인 필요, AI가 잘 못 읽은 값, PDF 경고)에만 쓰고, 하는 방법 안내는 파란색으로 둔다.
function MaskGuide({ items, note, tips }: { items: string; note?: string[]; tips: string[][] }) {
  return (
    <div className="space-y-4">
      <div className="squircle-2xl bg-blue-50 p-4">
        <p className="flex items-center gap-2 text-headline text-blue-800">
          <PenLine aria-hidden className="size-5 shrink-0" />
          올리기 전에 직접 가려 주세요
        </p>
        {/* 가릴 정보 목록, 하는 방법, 안심시키는 말을 줄로 나눈다 */}
        <p className="mt-2 text-body text-zinc-700">
          <span className={LINE}>
            <strong className="font-semibold text-zinc-900">{items}</strong>를
          </span>
          <span className={LINE}>사진 앱의 펜으로 칠한 뒤 올려 주세요.</span>
          <span className={LINE}>가린 사진만 서버로 보내요.</span>
        </p>
        {note && (
          <p className="mt-2 text-body-sm text-zinc-700">
            {note.map((sentence) => (
              <span key={sentence} className={LINE}>
                {sentence}
              </span>
            ))}
          </p>
        )}
        {/* 좁은 화면에서 줄이 바뀌더라도 단계 사이에서만 바뀌고, 화살표는 다음 단계 앞에 붙어 내려간다 */}
        <dl className="mt-3 space-y-1 text-body-sm text-zinc-700">
          {MASK_STEPS.map(({ phone, steps }) => (
            <div key={phone} className="flex gap-2">
              <dt className="w-12 shrink-0 font-semibold text-blue-800">{phone}</dt>
              <dd>
                {steps.map((step, i) => (
                  <span key={step}>
                    {i > 0 && " "}
                    <span className="whitespace-nowrap">{i > 0 ? `→ ${step}` : step}</span>
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {/* 줄이 바뀌어도 글머리 기호 뒤로 들여 쓰이게 기호와 글을 나눈다 */}
      <ul className="space-y-1 px-1 text-body-sm text-zinc-600">
        {tips.map((tip) => (
          <li key={tip[0]} className="flex gap-2">
            <span aria-hidden>·</span>
            <span>
              {tip.map((sentence) => (
                <span key={sentence} className={LINE}>
                  {sentence}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
