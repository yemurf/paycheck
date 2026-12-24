"use client";

import { useEffect, useRef, useState } from "react";
import type { Photo } from "@/lib/image";

// 올린 사진들. 화면을 떠나면 아직 가리지 않은 사진을 버린다.
// 다른 화면에 다녀와도 이 상태는 남아 있어서(cacheComponents), 따로 버리지 않으면 가리기 전 사진이 숨은 화면에 계속 남는다.
// 숨을 때와 없어질 때 모두 effect가 정리된다. 이미 가린 사진은 남긴다: 법적 근거를 보고 돌아왔을 때 다시 올려 가리지 않게.
export function usePhotos() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const latest = useRef(photos);
  useEffect(() => {
    latest.current = photos;
  });
  useEffect(
    () => () => {
      const unmasked = latest.current.filter((p) => p.masks == null);
      if (unmasked.length === 0) return;
      unmasked.forEach((p) => URL.revokeObjectURL(p.src));
      setPhotos((prev) => prev.filter((p) => p.masks != null));
    },
    [],
  );
  return [photos, setPhotos] as const;
}
