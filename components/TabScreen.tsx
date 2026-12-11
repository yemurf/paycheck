import type { ReactNode } from "react";
import { TabBar, type TabId } from "./TabBar";

// 탭이 있는 화면의 아래 여백: 탭 높이(56px) + 내용과의 간격(16px) + 홈 막대 영역.
// 서버 컴포넌트(이 파일)와 클라이언트 컴포넌트(App.tsx)가 같이 쓰는 값이라 "use client" 파일(TabBar.tsx)에 두지 않는다.
// 클라이언트 파일에서 내보낸 값은 서버 컴포넌트에서 글자로 읽을 수 없다.
export const TAB_SCREEN_BOTTOM = "pb-[calc(4.5rem+env(safe-area-inset-bottom))]";

// 하단 탭이 있는 화면의 공통 틀: 앱 화면 폭(max-w-md), 위 여백, 탭에 가리지 않을 만큼의 아래 여백.
// /home과 /my가 쓴다. /check는 단계마다 탭이 있다 없다 해서 App.tsx가 직접 그린다.
export function TabScreen({ active, children }: { active: TabId; children: ReactNode }) {
  return (
    <>
      <main className={`mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-6 ${TAB_SCREEN_BOTTOM}`}>{children}</main>
      <TabBar active={active} />
    </>
  );
}
