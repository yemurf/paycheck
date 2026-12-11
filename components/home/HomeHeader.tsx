import type { ReactNode } from "react";
import { AppLogo } from "@/components/AppLogo";

// 홈의 맨 위 줄: 왼쪽 로고, 오른쪽에는 로그인 전에만 "로그인". 로그인한 뒤에는 비운다(가게 고르기는 12/11에 뺐다).
// 로그아웃은 여기에 두지 않는다. 마이(/my)에 있다.
// 오른쪽 요소는 누르는 영역이 44px라, 로고처럼 음수 여백(-my-1.5)으로 줄 높이를 32px에 맞춘다(아래 제목과의 간격이 상태마다 같게).
export function HomeHeader({ right }: { right?: ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-3">
      <AppLogo />
      {right && <div className="-my-1.5 flex min-h-11 min-w-0 items-center">{right}</div>}
    </header>
  );
}
