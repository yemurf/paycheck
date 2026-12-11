import type { Metadata } from "next";
import { HomeScreen } from "@/components/home/HomeScreen";
import { TabScreen } from "@/components/TabScreen";

export const metadata: Metadata = {
  title: "홈 | 페이체크",
  robots: { index: false }, // 로그인하면 사람마다 다른 개인 화면이라 검색에 노출하지 않는다
};

// /home — 앱의 홈. 로그인을 마치면 여기로 오고, 홈 화면에 추가한 아이콘도 여기서 시작한다(app/manifest.ts).
// 랜딩(/)은 그대로 있고, 로그인한 사람이 랜딩에 와도 여기로 자동으로 보내지 않는다.
export default function HomePage() {
  return (
    <TabScreen active="home">
      <HomeScreen />
    </TabScreen>
  );
}
