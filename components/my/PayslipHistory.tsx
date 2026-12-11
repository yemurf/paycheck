"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { payslipMonths, payslipSource, storeNames } from "@/components/issues/collect";
import type { SavedPayslipSummary } from "@/components/payslip-results-api";
import type { SavedSummary } from "@/components/saved-results-api";

// 지난 급여명세서: 저장한 급여명세서 대조 결과를 한 줄씩 (docs/plan-home.md 6-12, 시안 "17 마이").
// 마이(/my)에는 모든 계약서의 것을, 내 계약서 화면(/my/:id)에는 그 계약서의 것만 보여 준다. 최근에 대조한 것부터.
// 한 줄은 이름 하나: 마이에서는 "카페 봄날 11월 급여명세서", 내 계약서 화면에서는 가게가 하나라 "11월 급여명세서".
// 이름 아래 덜 받은 금액이나 판정 개수는 적지 않는다(12/11: 글자가 많아 읽기 어려웠다). 결과 화면을 열면 다 있다.
// 가게 이름 뒤에는 가운뎃점 없이 띄어 쓴다(12/11). 이름 규칙은 사장님께 말할 것의 출처와 같다(payslipSource).
// 줄 전체가 저장한 대조 결과 보기(/my/:id/payslip/:pid)로 가는 링크다. 내 계약서 목록과 같은 모양이다.
// 대조 결과가 없으면 구역 자체를 그리지 않는다(쓰는 쪽에서 가린다).
export function PayslipHistory({
  payslips,
  contracts,
  showStore,
}: {
  payslips: SavedPayslipSummary[];
  contracts: Pick<SavedSummary, "id" | "createdAt" | "workplace">[];
  showStore: boolean;
}) {
  const names = storeNames(contracts);
  const byId = new Map(contracts.map((c) => [c.id, c]));
  // 계약서가 목록에 없는 결과(최근 50개 밖)는 어느 가게 것인지 몰라 건너뛴다(사장님께 말할 것과 같다)
  const rows = payslips.filter((p) => names.has(p.contractId));
  const months = payslipMonths(rows);
  return (
    <ul className="mt-4 squircle-3xl bg-white px-4 py-1 ring-1 ring-zinc-200">
      {rows.map((p) => {
        const store = showStore
          ? { name: names.get(p.contractId) ?? "저장한 계약서", named: !!byId.get(p.contractId)?.workplace?.trim() }
          : null;
        return (
          <li key={p.id}>
            <Link href={`/my/${p.contractId}/payslip/${p.id}`} className="flex items-center gap-2 py-3 transition active:opacity-60">
              <span className="min-w-0 flex-1 truncate text-headline">{payslipSource(months.get(p.id) ?? "", store)}</span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-zinc-500" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
