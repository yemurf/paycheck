"use client";

import { Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import type { Photo } from "@/lib/image";
import { boxFromDrag, FIT, maskPhoto, moveView, type MaskBox, type Point, type View } from "@/lib/mask";
import { COPY_SOFT_COLOR, ErrorBox, ScreenHeader, SecondaryButton } from "./ui";

const DOUBLE_TAP_ZOOM = 2.5;

type Props = {
  name: string; // "계약서", "급여명세서"
  photos: Photo[];
  ids: string[]; // 이번에 확인할 장들(순서대로). 가리기 전 사진을 여기서 따로 붙들지 않게 사진이 아니라 id로 받는다
  onDone: (photo: Photo) => void; // 한 장을 마칠 때마다. 같은 id의 사진을 이것으로 바꿔치기하고, src가 바뀌었으면 옛 주소를 해제한다
  onClose: () => void; // 모두 마쳤거나 도중에 닫았을 때
};

// 사진을 한 장씩 보며 손가락으로 검은 상자를 그려 가리는 화면. 앱의 다른 화면과 같은 흰 바탕, 머리줄, 버튼을 쓴다.
// 손가락 하나는 언제나 가리기, 둘은 확대와 옮기기다(사진 앱과 같다). 그래서 확대 버튼이나 모드 전환을 두지 않는다.
// 한 장을 마칠 때 상자를 칠한 새 사진을 onDone으로 넘긴다. 도중에 닫으면 마친 장은 그대로 두고, 보던 장의 상자는 버린다.
export function MaskEditor({ name, photos, ids, onDone, onClose }: Props) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);
  const close = useBackToClose(onClose);
  const photo = photos.find((p) => p.id === ids[index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  useEffect(() => {
    dialog.current?.focus();
    document.body.style.overflow = "hidden"; // 뒤 화면이 같이 스크롤되지 않게
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  return (
    // touch-none: 상자를 그리거나 버튼을 누르다 화면이 밀리거나 새로고침(당겨서)되지 않게
    <div
      ref={dialog}
      role="dialog"
      aria-modal
      aria-label={`${name} 가리기`}
      tabIndex={-1}
      className="fixed inset-0 z-50 touch-none bg-white outline-none select-none"
    >
      {photo && (
        // key: 다음 장으로 넘어가면 상자와 확대를 비우고 새로 시작한다. 다른 화면으로 넘어갈 때처럼 올라온다
        <MaskPage
          key={photo.id}
          name={name}
          photo={photo}
          // "1 / 2"로 쓰지 않는다: 바로 앞 화면의 단계 표시("1 / 3")와 같은 자리, 같은 모양이라 헷갈린다
          progress={ids.length > 1 ? `${ids.length}장 중 ${index + 1}장` : null}
          onDone={(done) => {
            onDone(done);
            if (index + 1 < ids.length) setIndex(index + 1);
            else close();
          }}
          onClose={close}
        />
      )}
    </div>
  );
}

// 가리기 화면이 열려 있는지. 앱의 뒤로 가기 처리(App.tsx)가 보고, 열려 있으면 그 뒤로 가기는 이 화면의 것이라 넘긴다.
// 이 화면이 먼저 받아서 멈추게 할 수는 없다: 크롬은 popstate를 capture와 관계없이 등록한 순서대로 부르고, App이 먼저 등록한다
let opened = false;
export const isMaskEditorOpen = () => opened;

// 폰의 뒤로 가기가 이 화면만 닫게 한다. 열릴 때 기록을 하나 끼우고, 뒤로 가기가 그 기록을 지우면 닫는다.
// ‹ 버튼과 마지막 장의 완료도 같은 길(history.back)로 닫아서, 끼운 기록이 남지 않는다.
function useBackToClose(onClose: () => void) {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  const closing = useRef(false);

  useEffect(() => {
    opened = true;
    closing.current = false;
    // 이미 끼워져 있으면 또 끼우지 않는다 (이 화면을 연 채 새로고침했거나, 개발 모드에서 effect가 두 번 돌 때)
    if (!window.history.state?.maskEditor) window.history.pushState({ maskEditor: true }, "");
    function onPopState() {
      closing.current = true; // 사진을 만드는 사이에 뒤로 가기로 닫혔으면, 다 만든 뒤에 또 뒤로 가지 않는다
      latest.current();
    }
    window.addEventListener("popstate", onPopState);
    return () => {
      opened = false;
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  const [close] = useState(() => () => {
    if (closing.current) return; // 두 번 누르면 앱의 기록까지 지운다
    closing.current = true;
    window.history.back();
  });
  return close;
}

function MaskPage({
  name,
  photo,
  progress,
  onDone,
  onClose,
}: {
  name: string;
  photo: Photo;
  progress: string | null;
  onDone: (photo: Photo) => void;
  onClose: () => void;
}) {
  const [boxes, setBoxes] = useState<MaskBox[]>([]);
  const [draft, setDraft] = useState<MaskBox | null>(null); // 지금 끌고 있는 상자
  const [view, setView] = useState(FIT);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null); // 화면에 보이는 사진의 자리
  const fingers = useRef(new Map<number, Point>());
  const drag = useRef<(Point & { pointer: number }) | null>(null); // 상자를 그리기 시작한 자리
  const pinch = useRef<{ view: View; middle: Point; spread: number } | null>(null); // 두 손가락이 닿은 순간

  // from에 있던 곳을 to로 옮기며 키운다. 두 점은 화면 좌표, base는 from을 잰 때의 확대
  function zoomTo(from: Point, to: Point, zoom: number, base = view) {
    const el = stage.current;
    const paper = sheet.current;
    if (!el || !paper) return;
    const rect = el.getBoundingClientRect();
    const center = (p: Point) => ({ x: p.x - rect.left - rect.width / 2, y: p.y - rect.top - rect.height / 2 });
    const size = { width: paper.offsetWidth, height: paper.offsetHeight }; // 확대하기 전의 크기
    setView(moveView(base, center(from), center(to), zoom, size, rect));
  }

  // 마우스와 트랙패드: 오므리고 벌리면(ctrlKey) 확대, 굴리면 옮기기.
  // React의 onWheel로는 브라우저가 페이지를 확대하는 것을 막을 수 없어서 직접 붙인다
  const wheel = useRef<(e: WheelEvent) => void>(() => {});
  useEffect(() => {
    wheel.current = (e) => {
      e.preventDefault();
      const at = { x: e.clientX, y: e.clientY };
      if (e.ctrlKey) zoomTo(at, at, Math.exp(-e.deltaY / 100));
      else zoomTo(at, { x: at.x - e.deltaX, y: at.y - e.deltaY }, 1);
    };
  });
  useEffect(() => {
    const el = stage.current;
    const onWheel = (e: WheelEvent) => wheel.current(e);
    el?.addEventListener("wheel", onWheel, { passive: false });
    return () => el?.removeEventListener("wheel", onWheel);
  }, []);

  function boxTo(e: PointerEvent) {
    if (!drag.current || !sheet.current) return null;
    return boxFromDrag(drag.current, { x: e.clientX, y: e.clientY }, sheet.current.getBoundingClientRect());
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (saving || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId); // 손가락이 사진 칸 밖으로 나가도 이어서 받는다
    const at = { x: e.clientX, y: e.clientY };
    fingers.current.set(e.pointerId, at);
    // 두 번째 손가락이 닿으면 그리던 상자는 버리고 확대로 넘어간다. 손가락을 모두 떼야 다시 그린다
    drag.current = fingers.current.size === 1 ? { ...at, pointer: e.pointerId } : null;
    if (!drag.current) setDraft(null);
    startPinch();
  }
  // 두 손가락의 가운데와 벌어진 정도
  function twoFingers() {
    const [a, b] = [...fingers.current.values()];
    return { middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, spread: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  }
  function startPinch() {
    pinch.current = fingers.current.size === 2 ? { view, ...twoFingers() } : null;
  }
  function onPointerMove(e: PointerEvent) {
    if (!fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag.current) return setDraft(boxTo(e));
    if (!pinch.current) return;
    // 닿은 순간과 견준다. 움직인 만큼씩 더하면, 사진 가장자리에 막힌 만큼 손가락과 어긋난 채로 남는다
    const start = pinch.current;
    const now = twoFingers();
    zoomTo(start.middle, now.middle, now.spread / start.spread, start.view);
  }
  function onPointerEnd(e: PointerEvent) {
    if (!fingers.current.delete(e.pointerId)) return;
    startPinch();
    if (!drag.current) return;
    const box = e.type === "pointerup" ? boxTo(e) : null; // 도중에 끊기면(pointercancel) 그리던 상자를 버린다
    drag.current = null;
    setDraft(null);
    if (box) setBoxes((prev) => [...prev, box]);
  }
  // 두 번 누르기: 두 손가락을 쓰기 어려울 때도 확대할 수 있다
  function onDoubleClick(e: MouseEvent) {
    const at = { x: e.clientX, y: e.clientY };
    if (view.scale > 1) setView(FIT);
    else zoomTo(at, at, DOUBLE_TAP_ZOOM);
  }

  async function finish() {
    if (boxes.length === 0) return onDone({ ...photo, masks: photo.masks ?? 0 });
    setSaving(true);
    setFailed(false);
    let done: Photo;
    try {
      done = await maskPhoto(photo, boxes);
    } catch (e) {
      console.error("mask failed", e);
      // 가리지 못했으면 이 장에 머문다. 가리기 전 사진으로 넘어가지 않는다
      setFailed(true);
      setSaving(false);
      return;
    }
    onDone(done);
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-md animate-screen-in flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      {/* 가릴 정보 목록은 여기서 되풀이하지 않는다: 사진을 고르기 전 화면에 있다 */}
      <ScreenHeader title="개인정보를 가려 주세요" onBack={onClose}>
        {progress && <p className="text-caption font-semibold text-zinc-500 tabular-nums">{progress}</p>}
      </ScreenHeader>

      {/* 사진을 칸에 꽉 차게(비율은 그대로) 맞춘다: 칸의 폭과 높이(cqw, cqh) 중 먼저 닿는 쪽이 크기를 정한다.
          칸은 화면 양 끝까지 넓히고, 흰 종이의 끝이 보이게 연한 회색을 깐다 */}
      <div
        ref={stage}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onDoubleClick={onDoubleClick}
        className="-mx-5 flex min-h-0 flex-1 cursor-crosshair touch-none overflow-hidden bg-zinc-100 [container-type:size]"
      >
        <div
          ref={sheet}
          className="relative m-auto shrink-0"
          style={{
            width: `min(100cqw, 100cqh * ${photo.width / photo.height})`,
            aspectRatio: `${photo.width} / ${photo.height}`,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- 로컬 object URL */}
          <img src={photo.src} alt={`가릴 ${name}`} draggable={false} className="pointer-events-none size-full" />
          {boxes.map((box, i) => (
            <Box key={i} box={box} className="bg-black" />
          ))}
          {/* 끄는 동안에는 아래 글자가 비쳐서 어디까지 덮었는지 보인다 */}
          {draft && <Box box={draft} className="bg-black/60" />}
        </div>
      </div>

      <div className="mt-6 space-y-3">
        {failed && <ErrorBox>사진을 가리지 못했어요. 한 번 더 눌러 주세요.</ErrorBox>}
        <div className="flex gap-3">
          {boxes.length > 0 && (
            <div className="w-14 shrink-0">
              <SecondaryButton onClick={() => setBoxes(boxes.slice(0, -1))} disabled={saving} aria-label="되돌리기">
                <Undo2 aria-hidden className="size-5 shrink-0" />
              </SecondaryButton>
            </div>
          )}
          {/* 채운 파랑(PrimaryButton)은 쓰지 않는다: 1단계 안의 중간 작업이라, 사진을 보내는 "분석하기"보다 가볍게 둔다.
              가릴 것이 없는 장도 이 버튼으로 넘어간다. 다 가렸는지는 분석하기 전의 체크(MaskCheck)로 한 번 더 확인받는다 */}
          <button
            data-press
            disabled={saving}
            onClick={finish}
            className={`flex min-h-14 w-full items-center justify-center squircle-2xl px-4 text-center text-headline transition ${COPY_SOFT_COLOR}`}
          >
            가리기 완료
          </button>
        </div>
      </div>
    </div>
  );
}

function Box({ box, className }: { box: MaskBox; className: string }) {
  return (
    <span
      aria-hidden
      data-mask-box
      className={`pointer-events-none absolute ${className}`}
      style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }}
    />
  );
}
