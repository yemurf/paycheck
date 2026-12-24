"use client";

import { Check, ChevronLeft, ChevronRight, Plus, X, ZoomIn } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api-client";
import { loadPhoto, type Photo } from "@/lib/image";
import { loadPdfPages, PdfError } from "@/lib/pdf";
import { SAMPLES, type SampleId } from "@/lib/samples";
import { MAX_PAGES } from "@/lib/upload-limits";
import type { FlowStep } from "./flow-steps";
import { MaskEditor } from "./MaskEditor";
import {
  ErrorBox,
  MaskCheck,
  MaskWarning,
  PrimaryButton,
  ScreenHeader,
  useHideWhileWorking,
  WorkingScreen,
} from "./ui";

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
  // 가리는 방법 아래의 도움말. 도움말 하나를 문장별로 나눠 적는다 (문장마다 줄을 나눠 보여 준다)
  // 한 문장이 길어 중간에서 어색하게 끊기면 그 문장도 의미 묶음으로 나눠 적는다
  tips: string[][];
  // 가려야 할 정보. 문구에 "{maskItems}는"으로 붙으니 받침 없는 말로 끝낸다
  maskItems: string;
  maskNote?: string[]; // 빨간 경고 상자 아래에 덧붙이는 설명 (문장별)
};

// 근로계약서에서 가릴 정보. 근로계약서 점검 첫 화면(StartScreen)의 경고 상자도 같은 말을 쓴다
export const CONTRACT_MASK_ITEMS = "주민등록번호, 계좌번호, 주소, 연락처, 서명, 사업주 정보";

// 샘플 썸네일이 보이는 폭: 화면 폭(최대 448px, max-w-md)에서 좌우 여백 40px와 칸 사이 12px를 뺀 절반.
// 이 폭에 맞는 크기로 줄인 사진만 받는다. 원본(1200×1600 안팎, 장당 200~280KB)은 '크게 보기'와 분석할 때만 받는다.
const SAMPLE_THUMB_SIZES = "(min-width: 448px) 198px, calc(50vw - 26px)";

// 안내문은 문장(의미 묶음)마다 줄을 나눈다. 문장 중간에서 줄이 바뀌지 않고, 한 문장이 두 줄이 되면 길이를 비슷하게 맞춘다.
const LINE = "block text-balance";

const CONTRACT_DOC: UploadDoc = {
  name: "계약서",
  workingTitle: "계약서를 읽고 있어요",
  steps: EXTRACT_STEPS,
  tips: [
    ["계약서 전체가 나오게, 밝은 곳에서 찍은 사진이 좋아요"],
    ["계약서가 여러 장이면 모두 올려 주세요"],
  ],
  maskItems: CONTRACT_MASK_ITEMS,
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
  step?: FlowStep; // 점검 흐름의 몇 단계인지. 흐름이 넘기고, 단계가 없는 흐름(계약 내용 고치기 등)은 주지 않는다
  intro?: ReactNode; // 제목 아래, 가리기 안내 위에 둘 것. 급여명세서 확인의 기준 계약서 고르기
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
  step,
  intro,
}: Props<T>) {
  const [loading, setLoading] = useState(false);
  const rememberScroll = useHideWhileWorking(loading); // 분석하는 동안 이 화면을 감추고, 실패하면 보던 자리로
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string[] | null>(null); // 크게 볼 샘플의 장들
  const [masking, setMasking] = useState<string[] | null>(null); // 가리기 화면에서 볼 장들(id)
  const [converting, setConverting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // "모두 가렸어요"에 체크한 사진 묶음. 사진을 더하거나 빼거나 더 가리면 새 묶음이 되어 체크가 저절로 풀린다
  const [maskCheckedFor, setMaskCheckedFor] = useState<Photo[] | null>(null);
  const maskChecked = maskCheckedFor === photos;
  const unmasked = photos.filter((p) => p.masks == null).map((p) => p.id); // 아직 가리기 화면을 거치지 않은 장
  // 사진을 여는 동안이나 가린 사진을 만드는 동안 목록이 바뀔 수 있어서, 끝났을 때의 목록에 넣는다
  const latest = useRef(photos);
  useEffect(() => {
    latest.current = photos;
  });
  const input = useRef<HTMLInputElement>(null);

  // 장이 많으면(긴 PDF) 3열로 작게 보여 준다
  const compact = photos.length > 4;

  // 사진은 바로 줄이고, PDF는 앞에서부터 남은 장 수만큼 이미지로 바꾼다. 다 열면 새로 올린 장만 가리기 화면에서 차례로 보여 준다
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
    if (added.length === 0) return;
    onPhotosChange([...latest.current, ...added]);
    setMasking(added.map((p) => p.id));
  }

  // 목록에서 사진을 눌렀을 때. 이미 가린 장이면 그 장만 더 가리고, 아직이면 그 장부터 남은 장을 이어서 가린다
  function openMask(id: string) {
    const at = unmasked.indexOf(id);
    setMasking(at < 0 ? [id] : [...unmasked.slice(at), ...unmasked.slice(0, at)]);
  }

  // 한 장을 가렸다. 가리기 전 사진과 바꿔치기하고 옛 미리보기 주소를 놓는다
  function replacePhoto(done: Photo) {
    const old = latest.current.find((p) => p.id === done.id);
    if (!old) return URL.revokeObjectURL(done.src); // 가린 사진을 만드는 사이에 그 장을 뺐다
    if (old.src !== done.src) URL.revokeObjectURL(old.src);
    onPhotosChange(latest.current.map((p) => (p.id === done.id ? done : p)));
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
      {viewing && <PhotoViewer name={doc.name} srcs={viewing} onClose={() => setViewing(null)} />}
      {masking && (
        <MaskEditor name={doc.name} photos={photos} ids={masking} onDone={replacePhoto} onClose={() => setMasking(null)} />
      )}
      {loading && (
        // AI를 기다리는 최대 시간이 1분 가까이 된다 (1~2장은 30초에 재시도 1번, 3장 이상은 55초. lib/upload-limits.ts)
        <WorkingScreen
          title={doc.workingTitle}
          steps={doc.steps}
          expectedSeconds={18}
          note="최대 1분까지 걸릴 수 있어요. 화면을 닫지 말고 기다려 주세요."
        />
      )}
      <ScreenHeader title={`${doc.name} 사진 올리기`} onBack={loading ? undefined : onBack} step={step} />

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
        {intro}
        {isSample ? (
          <p id="sample-pick-title" className="text-body text-zinc-700">
            <span className={LINE}>체험할 샘플 계약서를 골라 주세요.</span>
            <span className={LINE}>
              아래 <strong>분석하기</strong>를 누르면 실제로 점검되는 과정을 볼 수 있어요.
            </span>
          </p>
        ) : (
          // 사진을 올린 뒤에는 숨긴다: 이미 읽고 지나온 안내가 사진 목록을 화면 아래로 밀어낸다
          photos.length === 0 && <MaskGuide items={doc.maskItems} note={doc.maskNote} tips={doc.tips} />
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
                      {/* width·height는 칸의 비율(3:4)만 알린다. 보이는 크기는 className과 sizes가 정한다 (Mascot과 같은 방식).
                          여섯 장이 한 화면에 가까이 모여 있어 미루지 않고 바로 받는다 */}
                      <Image
                        src={s.pages[0]}
                        alt=""
                        width={300}
                        height={400}
                        sizes={SAMPLE_THUMB_SIZES}
                        loading="eager"
                        className="aspect-[3/4] w-full object-cover object-top"
                      />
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
                      onClick={() => setViewing(s.pages)}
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
          <ul className={`grid gap-3 ${compact ? "grid-cols-3" : "grid-cols-2"}`}>
            {/* 몇 번째 장인지, 몇 곳을 가렸는지는 적지 않는다: 순서는 놓인 자리로, 가린 곳은 사진으로 보인다(12/24).
                아직 가리기 화면을 거치지 않은 장만 어둡게 덮어 알린다 */}
            {photos.map((p, i) => (
              <li key={p.id} className="relative animate-screen-in">
                <button
                  onClick={() => openMask(p.id)}
                  disabled={converting}
                  aria-label={`${doc.name} ${i + 1}장 ${p.masks == null ? "가리기" : "더 가리기"}`}
                  className="relative block w-full overflow-hidden squircle-xl border border-zinc-200 transition active:scale-[0.98]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- 로컬 object URL */}
                  <img
                    src={p.src}
                    alt={`${doc.name} ${i + 1}장`}
                    className="aspect-[3/4] w-full object-cover object-top"
                  />
                  {p.masks == null && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-headline text-white">가리기</span>
                  )}
                </button>
                <button
                  onClick={() => removePhoto(p.id)}
                  disabled={converting}
                  aria-label={`${i + 1}장 빼기`}
                  className="absolute top-0 right-0 flex size-11 items-center justify-center"
                >
                  {/* 보이는 원은 28px 그대로, 누르는 영역만 44px */}
                  <span className="flex size-7 items-center justify-center rounded-full bg-black/60 text-white">
                    <X aria-hidden className="size-4" />
                  </span>
                </button>
              </li>
            ))}
            {photos.length < MAX_PAGES && (
              <li>
                <button
                  onClick={() => input.current?.click()}
                  disabled={converting}
                  className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 squircle-xl border-2 border-dashed border-zinc-300 text-body-sm font-semibold text-zinc-500 transition active:scale-[0.98]"
                >
                  <Plus aria-hidden className="size-6" strokeWidth={1.75} />
                  {converting ? "여는 중이에요…" : "다음 장 추가"}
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
            {converting ? "PDF를 여는 중이에요…" : "사진이나 PDF 고르기"}
          </PrimaryButton>
        ) : (
          <>
            {/* 보내기 전에 가렸는지 확인받는다: 체크해야 분석하기가 켜진다. 12/11까지는 작은 회색 글씨 안내뿐이라 눈에 띄지 않았다.
                샘플은 이미 가린 예시라 묻지 않는다(하나를 골라야 분석할 수 있다) */}
            {!isSample && (
              <MaskCheck
                checked={maskChecked}
                disabled={unmasked.length > 0}
                onChange={(on) => setMaskCheckedFor(on ? photos : null)}
              />
            )}
            <PrimaryButton
              arrow
              disabled={loading || converting || photos.length === 0 || (!isSample && !maskChecked)}
              onClick={submit}
            >
              분석하기
            </PrimaryButton>
            {/* AI가 사진을 읽는다는 알림. 해외로 보낸다는 것과 받는 곳·나라·거부 방법은 "자세히 보기"의 개인정보처리방침 4장에 있으니 링크를 빼지 않는다(개인정보 보호법 제28조의8 제1항 제3호 가목) */}
            {!isSample && (
              <p className="text-center text-body-sm text-zinc-500">
                <span className={LINE}>AI가 사진 속 글자만 읽어내요.</span>
                <span className={LINE}>
                  사진은 저장하지 않아요.{" "}
                  <Link href="/privacy" target="_blank" className="underline underline-offset-2">
                    자세히 보기
                  </Link>
                </span>
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// 샘플 계약서를 전체 화면으로 본다. 내 사진은 가리기 화면(MaskEditor)에서 두 손가락으로 확대해 본다.
// 확대하면 가로로 넓어지고, 손가락으로 밀어서 구석까지 볼 수 있다.
function PhotoViewer({ name, srcs, onClose }: { name: string; srcs: string[]; onClose: () => void }) {
  const [zoomed, setZoomed] = useState(false);
  const [page, setPage] = useState(0);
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

// 사진을 고르기 전 안내: 빨간 경고 상자(가릴 정보) → 가리는 방법 한 줄과 덧붙이는 설명 → 도움말.
// 이 화면이 할 일은 가리게 하는 것이라 가릴 정보만 빨간 상자로 눈에 띄게 하고, 나머지는 상자 없이 회색 작은 글씨로 둔다(12/11).
// 가리는 방법은 여기서 한 줄로 알린다. 사진을 고르면 열리는 가리기 화면(MaskEditor)에는 설명을 두지 않는다.
// 빨강은 "기준과 달라요"와 가리기 경고에만 쓴다(DESIGN.md 4장).
function MaskGuide({ items, note, tips }: { items: string; note?: string[]; tips: string[][] }) {
  return (
    <div className="space-y-4">
      {/* 목록과 부탁하는 말을 나누지 않고 한 문장으로 잇는다: 나누면 폰에서 세 줄이 된다 */}
      <MaskWarning lines={[`${items}는 직접 가려 주세요`]} />
      <p className="px-1 text-body-sm text-zinc-600">
        {["사진을 고르면 개인정보를 바로 가릴 수 있어요.", ...(note ?? [])].map((sentence) => (
          <span key={sentence} className={LINE}>
            {sentence}
          </span>
        ))}
      </p>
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
