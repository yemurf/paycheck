import type { Metadata } from "next";
import { AdminDashboard } from "@/components/AdminDashboard";

export const metadata: Metadata = {
  title: "운영자 대시보드 | 페이체크",
  robots: { index: false, follow: false }, // 운영자만 보는 화면이라 검색에 노출하지 않는다
};

// /admin — 운영자 대시보드. 이 페이지에는 숫자가 들어 있지 않고, 화면이 /api/admin/stats를 불러 채운다.
// 날짜별 기록과 원본 기록은 /api/admin/export에서 CSV·JSON 파일로 내려받는다.
// 운영자인지는 그 API가 확인한다 (lib/admin.ts). 표와 그래프를 나란히 보려고 다른 화면(448px)보다 넓게 쓴다.
export default function AdminPage() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-5xl px-5 pt-6 pb-[max(3rem,env(safe-area-inset-bottom))]">
      <AdminDashboard />
    </main>
  );
}
