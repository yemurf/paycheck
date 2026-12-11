import type { Metadata } from "next";
import { SettingsScreen } from "@/components/my/SettingsScreen";

export const metadata: Metadata = {
  title: "설정 | 페이체크",
  robots: { index: false }, // 사람마다 다른 개인 화면이라 검색에 노출하지 않는다
};

// /my/settings — 마이(/my) 오른쪽 위 톱니바퀴로 온다. 하단 탭은 두지 않는다(‹ 로 마이에 돌아간다).
export default function SettingsPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <SettingsScreen />
    </main>
  );
}
