import { ChevronLeft } from "lucide-react";
import Link from "next/link";

// 알바 소식 화면의 ‹ 버튼. 시안대로 제목 위 한 줄에 따로 둔다(ScreenHeader는 제목과 한 줄이라 쓰지 않는다).
// 아이콘(24px)은 그대로 두고 누르는 영역만 44px (DESIGN.md 5장).
export function BackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      aria-label="뒤로"
      className="-ml-3 flex size-11 items-center justify-center rounded-xl text-zinc-600 active:bg-zinc-100"
    >
      <ChevronLeft aria-hidden className="size-6" />
    </Link>
  );
}
