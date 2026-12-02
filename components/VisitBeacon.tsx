"use client";

import { useEffect } from "react";
import { claimSource } from "@/lib/visit-source";

// 탭에서 처음 열렸을 때 한 번, 어디서 들어왔는지(유입 경로)를 서버에 알린다. 화면에는 아무것도 그리지 않는다.
// 새로고침하거나 다른 페이지로 옮겨도 다시 보내지 않는다.
export function VisitBeacon() {
  useEffect(() => {
    // 운영자가 운영자 대시보드를 여는 것은 방문으로 세지 않는다
    if (window.location.pathname.startsWith("/admin")) return;
    const source = claimSource();
    if (!source) return;
    fetch("/api/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source, path: window.location.pathname }),
      keepalive: true,
    }).catch(() => {});
  }, []);
  return null;
}
