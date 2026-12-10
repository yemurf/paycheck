"use client";

import { ChevronDown } from "lucide-react";

// 홈 오른쪽 위의 가게 고르기: "급여명세서 확인하기"가 어느 계약서로 대조할지 정한다.
// 저장한 계약서가 하나면 고를 것이 없으니 이름만 보여 준다.
// 둘 이상이면 회색 알약 + 휴대폰 기본 선택 목록(select)을 쓴다. 따로 만든 목록보다 손가락·키보드·화면 낭독기에서 그대로 잘 된다.
// 보이는 알약 위에 투명한 select를 덮어 둔다. 글자 16px는 아이폰에서 눌렀을 때 화면이 확대되지 않게 하려는 것.
export function StorePicker({
  options,
  value,
  onChange,
}: {
  options: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const current = options.find((o) => o.id === value) ?? options[0];
  if (options.length === 1) {
    return <p className="truncate text-body-sm font-semibold text-zinc-700">{current.name}</p>;
  }
  return (
    <label className="relative flex min-h-11 min-w-0 items-center">
      <span className="sr-only">급여명세서를 확인할 가게</span>
      <select
        value={current.id}
        onChange={(e) => onChange(e.target.value)}
        className="peer absolute inset-0 w-full cursor-pointer appearance-none text-[16px] opacity-0"
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
      <span
        aria-hidden
        className="flex min-w-0 items-center gap-1 rounded-full bg-zinc-100 py-2 pr-3 pl-4 text-body-sm font-semibold text-zinc-800 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600"
      >
        <span className="truncate">{current.name}</span>
        <ChevronDown className="size-4 shrink-0" />
      </span>
    </label>
  );
}
