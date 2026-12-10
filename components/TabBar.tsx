"use client";

import { FileCheck, House, User } from "lucide-react";
import Link from "next/link";
import { startFresh } from "./progress-store";

// 하단 탭: 홈 · 점검 · 마이 (DESIGN.md 8장).
// 탭이 보이는 화면이 직접 그린다: /home, /check의 고르기 화면과 근로계약서 점검 첫 화면, /my. 사진 올리기부터의 화면(올리기, 확인, 결과)과
// 급여명세서 대조, 계약 내용 고치기, 로그인, 랜딩에는 두지 않는다(입력하던 내용을 탭을 잘못 눌러 잃지 않게).
// 지금 탭은 주소(usePathname)가 아니라 active로 받는다. /check는 단계가 바뀌어도 주소가 같아서,
// 주소만으로는 탭을 숨길 때를 알 수 없다. 탭을 그리는 화면은 자기가 어느 탭인지 이미 안다.
const TABS = [
  { id: "home", label: "홈", href: "/home", Icon: House },
  { id: "check", label: "점검", href: "/check", Icon: FileCheck },
  { id: "my", label: "마이", href: "/my", Icon: User },
] as const;

export type TabId = (typeof TABS)[number]["id"];

export function TabBar({ active }: { active: TabId }) {
  return (
    <nav
      aria-label="주요 메뉴"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-md">
        {TABS.map(({ id, label, href, Icon }) => {
          const on = id === active;
          return (
            <li key={id} className="flex-1">
              {/* 색만으로 지금 탭을 알리지 않는다: 글자와 아이콘 선을 굵게 하고, 화면 낭독기에는 aria-current로 알린다 */}
              <Link
                href={href}
                aria-current={on ? "page" : undefined}
                // 점검 탭은 항상 고르기 화면(근로계약서 점검 / 급여명세서 확인)부터 연다. 보던 확인·결과 화면으로 이어 가지 않는다
                onNavigate={id === "check" ? () => startFresh() : undefined}
                className={`flex min-h-18 flex-col items-center justify-center gap-1 text-caption transition-colors active:bg-zinc-50 ${
                  on ? "font-semibold text-zinc-900" : "text-zinc-500"
                }`}
              >
                <Icon aria-hidden className="size-6" strokeWidth={on ? 2.25 : 1.75} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
