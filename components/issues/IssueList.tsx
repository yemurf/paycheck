"use client";

import { CircleAlert } from "lucide-react";
import { STATUS_STYLE } from "@/components/ResultScreen";
import { issueBanner, type Issue } from "./collect";

// 사장님께 말할 것의 띠와 항목 목록. 홈(/home)의 미리보기와 전체 목록(/issues)이 같이 쓴다 (DESIGN.md 5장).

// 목록 위 띠: 몇 개를 찾았는지. 빨강은 기준과 다른 항목이 있을 때, 노랑은 확인할 항목만 있을 때. 항목이 없으면 그리지 않는다.
export function IssueBanner({ issues }: { issues: Issue[] }) {
  const banner = issueBanner(issues);
  if (!banner) return null;
  const color = banner.tone === "problem" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800";
  return (
    <p className={`flex gap-2 squircle-xl px-4 py-3 text-body-sm font-semibold ${color}`}>
      <span className="flex h-[1lh] shrink-0 items-center">
        <CircleAlert aria-hidden className="size-5" />
      </span>
      {banner.text}
    </p>
  );
}

// 항목 하나: 제목, 한 줄 요약(둘 다 판정 결과 그대로), 상태 배지와 출처 칩.
// 기준과 다른 항목과 확인할 항목이 한 목록에 섞여 있어서, 색 띠만으로 구분하지 않고 항목마다 상태를 글자로 적는다.
export function IssueItems({ issues }: { issues: Issue[] }) {
  return (
    <ul className="space-y-6">
      {issues.map((issue) => (
        <li key={issue.key}>
          <h3 className="text-headline">{issue.title}</h3>
          <p className="mt-1 text-body-sm text-zinc-600">{issue.summary}</p>
          <p className="mt-2 flex flex-wrap gap-1">
            <span className={`rounded-full px-2 py-0.5 text-caption font-semibold ${STATUS_STYLE[issue.status].badge}`}>
              {STATUS_STYLE[issue.status].label}
            </span>
            {/* 가게 이름이 길어도 칩은 한 줄로 두고 말줄임한다 (두 줄이 되면 알약 모양이 깨진다) */}
            <span className="max-w-full truncate rounded-full bg-zinc-100 px-2 py-0.5 text-caption text-zinc-700">{issue.source}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}
