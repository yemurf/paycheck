"use client";

import { Plus, Trash2, TriangleAlert } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api-client";
import { formatMoneyText, moneyCaret } from "@/lib/money-input";
import {
  DEDUCTION_KINDS,
  EARNING_KINDS,
  type DeductionKind,
  type EarningKind,
  type PayslipExtraction,
} from "@/lib/payslip-schema";
import type { PayslipCheckResult } from "@/rules/payslip";
import { ErrorBox, PrimaryButton, ScreenHeader } from "./ui";

type Props = {
  payslip: PayslipExtraction;
  contractLine: ReactNode; // 어떤 계약서와 견주는지 (PayslipFlow)
  onChange: (payslip: PayslipExtraction) => void;
  check: (payslip: PayslipExtraction) => Promise<PayslipCheckResult>;
  onChecked: (result: PayslipCheckResult) => void;
  onBack: () => void;
};

const EARNING_LABEL: Record<EarningKind, string> = {
  base: "기본급",
  weekly_holiday: "주휴수당",
  overtime: "연장수당",
  night: "야간수당",
  holiday: "휴일수당",
  bonus: "상여",
  allowance: "수당(교통비 등)",
  other: "기타",
};

const DEDUCTION_LABEL: Record<DeductionKind, string> = {
  business_income_tax: "3.3% 세금",
  income_tax: "소득세",
  local_income_tax: "지방소득세",
  national_pension: "국민연금",
  health_insurance: "건강보험",
  long_term_care: "장기요양보험",
  employment_insurance: "고용보험",
  other: "기타",
};

// 입력 칸은 작은 요소라 일반 둥근 모서리 12px (DESIGN.md 3장). 글자는 16px이라 아이폰이 화면을 확대하지 않는다.
const inputClass =
  "min-h-11 w-full min-w-0 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-body outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const MISSING = "못 읽었어요. 명세서를 보고 입력해 주세요.";
// 항목마다 칸이 둘인 이유. 이름은 명세서마다 달라서(급여, 기본급, 시급분 등) 계산은 종류로 한다.
const ITEM_HINT = "이름은 명세서에 적힌 그대로예요. 계산은 오른쪽 종류로 하니, 종류가 맞지 않으면 바꿔 주세요.";
const itemLabelClass = "min-w-0 text-body-sm text-zinc-600";

function toNumber(value: string): number | null {
  if (value.trim() === "") return null;
  const n = Number(value.replaceAll(",", ""));
  return Number.isFinite(n) ? n : null;
}

// AI가 읽은 급여명세서 값을 사용자가 확인하고 고친다. 대조는 여기서 확인한 값으로만 한다.
export function PayslipConfirm({ payslip: p, contractLine, onChange, check, onChecked, onBack }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<PayslipExtraction>) => onChange({ ...p, ...patch });

  async function submit() {
    setLoading(true);
    setError(null);
    try {
      onChecked(await check(p));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  const setEarning = (i: number, patch: Partial<PayslipExtraction["earnings"][number]>) =>
    set({ earnings: p.earnings.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  const setDeduction = (i: number, patch: Partial<PayslipExtraction["deductions"][number]>) =>
    set({ deductions: p.deductions.map((d, j) => (j === i ? { ...d, ...patch } : d)) });

  return (
    <div className="flex flex-1 flex-col">
      <ScreenHeader title="읽은 내용 확인" onBack={loading ? undefined : onBack} />
      {contractLine}
      <p className="text-body text-zinc-700">명세서에서 읽은 값이에요. 명세서와 다른 곳이 있으면 고쳐 주세요.</p>

      {p.low_confidence_fields.length > 0 && (
        <p className="mt-4 flex gap-2 rounded-xl bg-amber-50 px-4 py-3 text-body text-amber-900 ring-1 ring-amber-200">
          <span className="flex h-[1lh] shrink-0 items-center">
            <TriangleAlert aria-hidden className="size-4" />
          </span>
          흐리거나 잘려서 잘 못 읽은 값이 있어요. 숫자를 한 번 더 확인해 주세요.
        </p>
      )}

      <div className="mt-6 flex-1 space-y-4">
        <Card title="일한 달과 시급">
          <div className="grid grid-cols-2 gap-3">
            <Field label="일한 연도" note={p.work_month.year == null ? MISSING : undefined}>
              <NumberInput
                placeholder="예: 2026"
                value={p.work_month.year}
                onChange={(year) => set({ work_month: { ...p.work_month, year } })}
              />
            </Field>
            <Field label="일한 달" note={p.work_month.month == null ? MISSING : undefined}>
              <NumberInput
                placeholder="예: 11"
                value={p.work_month.month}
                onChange={(month) => set({ work_month: { ...p.work_month, month } })}
              />
            </Field>
          </div>
          <p className="text-caption text-zinc-500">급여를 받은 달이 아니라 일한 달이에요. 12월에 받은 11월분이면 11을 넣어요.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="시급 (원)" note={p.hourly_wage == null ? "명세서에 없으면 비워 두세요." : undefined}>
              <NumberInput money placeholder="예: 10,320" value={p.hourly_wage} onChange={(hourly_wage) => set({ hourly_wage })} />
            </Field>
            <Field label="총 근무시간" note={p.work_hours == null ? MISSING : undefined}>
              <NumberInput decimal placeholder="예: 76" value={p.work_hours} onChange={(work_hours) => set({ work_hours })} />
            </Field>
          </div>
          <Field label="급여 지급일" note={p.pay_date == null ? "명세서에 없으면 비워 두세요." : undefined}>
            <input
              type="date"
              className={inputClass}
              value={p.pay_date ?? ""}
              onChange={(e) => set({ pay_date: e.target.value === "" ? null : e.target.value })}
            />
          </Field>
        </Card>

        <Card title="지급 항목">
          {p.earnings.length === 0 && <p className="text-body-sm text-amber-800">읽은 항목이 없어요. 명세서의 항목을 추가해 주세요.</p>}
          {p.earnings.length > 0 && <p className="text-caption text-zinc-500">{ITEM_HINT}</p>}
          <ul className="space-y-3">
            {p.earnings.map((e, i) => (
              // 카드(16px, 안쪽 16px) 안의 상자라 8px
              <li key={i} className="rounded-lg bg-zinc-50 p-3">
                <div className="grid grid-cols-2 gap-2">
                  <label className={itemLabelClass}>
                    명세서 이름
                    <input
                      className={`${inputClass} mt-1`}
                      placeholder="예: 식대"
                      value={e.name}
                      onChange={(ev) => setEarning(i, { name: ev.target.value })}
                    />
                  </label>
                  <label className={itemLabelClass}>
                    종류
                    <select
                      className={`${inputClass} mt-1`}
                      value={e.kind}
                      onChange={(ev) => setEarning(i, { kind: ev.target.value as EarningKind })}
                    >
                      {EARNING_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {EARNING_LABEL[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="mt-2 flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-body-sm text-zinc-600">
                    금액 (원)
                    <NumberInput money className="mt-1" value={e.amount} onChange={(amount) => setEarning(i, { amount: amount ?? 0 })} />
                  </label>
                  <label className="w-20 shrink-0 text-body-sm text-zinc-600">
                    시간
                    <NumberInput decimal className="mt-1" placeholder="없음" value={e.hours} onChange={(hours) => setEarning(i, { hours })} />
                  </label>
                  <RemoveButton label={`${e.name || "지급 항목"} 빼기`} onClick={() => set({ earnings: p.earnings.filter((_, j) => j !== i) })} />
                </div>
              </li>
            ))}
          </ul>
          <p className="text-caption text-zinc-500">주휴수당 옆의 시간은 그 주에 일한 시간이에요. 명세서에 없으면 비워 두세요.</p>
          <AddButton onClick={() => set({ earnings: [...p.earnings, { name: "", kind: "other", amount: 0, hours: null }] })}>
            지급 항목 추가
          </AddButton>
        </Card>

        <Card title="공제 항목">
          {p.deductions.length === 0 && <p className="text-body-sm text-zinc-600">읽은 공제 항목이 없어요. 명세서에 있다면 추가해 주세요.</p>}
          {p.deductions.length > 0 && <p className="text-caption text-zinc-500">{ITEM_HINT}</p>}
          <ul className="space-y-3">
            {p.deductions.map((d, i) => (
              <li key={i} className="rounded-lg bg-zinc-50 p-3">
                <div className="grid grid-cols-2 gap-2">
                  <label className={itemLabelClass}>
                    명세서 이름
                    <input
                      className={`${inputClass} mt-1`}
                      placeholder="예: 소득세"
                      value={d.name}
                      onChange={(ev) => setDeduction(i, { name: ev.target.value })}
                    />
                  </label>
                  <label className={itemLabelClass}>
                    종류
                    <select
                      className={`${inputClass} mt-1`}
                      value={d.kind}
                      onChange={(ev) => setDeduction(i, { kind: ev.target.value as DeductionKind })}
                    >
                      {DEDUCTION_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {DEDUCTION_LABEL[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="mt-2 flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-body-sm text-zinc-600">
                    금액 (원)
                    <NumberInput money className="mt-1" value={d.amount} onChange={(amount) => setDeduction(i, { amount: amount ?? 0 })} />
                  </label>
                  <RemoveButton label={`${d.name || "공제 항목"} 빼기`} onClick={() => set({ deductions: p.deductions.filter((_, j) => j !== i) })} />
                </div>
              </li>
            ))}
          </ul>
          <AddButton onClick={() => set({ deductions: [...p.deductions, { name: "", kind: "other", amount: 0 }] })}>공제 항목 추가</AddButton>
        </Card>

        <Card title="합계">
          <Field label="지급 합계 (원)" note={p.gross_total == null ? MISSING : undefined}>
            <NumberInput money value={p.gross_total} onChange={(gross_total) => set({ gross_total })} />
          </Field>
          <Field label="공제 합계 (원)">
            <NumberInput money value={p.deduction_total} onChange={(deduction_total) => set({ deduction_total })} />
          </Field>
          <Field label="실지급액 (원)" note={p.net_pay == null ? MISSING : undefined}>
            <NumberInput money value={p.net_pay} onChange={(net_pay) => set({ net_pay })} />
          </Field>
        </Card>
      </div>

      <div className="sticky bottom-0 z-10 -mx-5 mt-8 space-y-2 border-t border-zinc-100 bg-white/95 px-5 pt-3 pb-4 backdrop-blur">
        {error && <ErrorBox>{error}</ErrorBox>}
        <PrimaryButton arrow disabled={loading} onClick={submit}>
          {loading ? "대조하고 있어요" : "대조하기"}
        </PrimaryButton>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="squircle-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200">
      <h2 className="text-title3 text-zinc-900">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function Field({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <div>
      <label className="block text-body-sm text-zinc-600">
        {label}
        <span className="mt-1 block">{children}</span>
      </label>
      {note && <p className="mt-1 text-caption text-amber-800">{note}</p>}
    </div>
  );
}

// 숫자 입력 칸. 입력 중인 글자("76.")를 그대로 두려고 글자를 따로 기억하고, 바깥에는 숫자(또는 null)만 알린다.
// money: 금액 칸. 치는 동안 세 자리마다 쉼표를 넣는다(165,000). 연도·달·시간 칸에는 쓰지 않는다.
function NumberInput({
  value,
  onChange,
  decimal = false,
  money = false,
  placeholder,
  className = "",
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  decimal?: boolean;
  money?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const [text, setText] = useState(() => {
    if (value == null) return "";
    // 음수나 소수로 읽힌 값은 고치지 않고 그대로 보여 준다. 쉼표를 넣으면서 부호·소수점이 사라지면 화면과 실제 값이 달라진다.
    return money && Number.isInteger(value) && value >= 0 ? formatMoneyText(String(value)) : String(value);
  });
  return (
    <input
      className={`${inputClass} tabular-nums ${className}`}
      inputMode={decimal ? "decimal" : "numeric"}
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        const input = e.target;
        let next = input.value;
        if (money) {
          const caret = moneyCaret(next, input.selectionStart ?? next.length);
          next = formatMoneyText(next);
          // 칸의 글자와 커서를 여기서 바로 맞춘다. React가 다시 그릴 때 글자가 이미 같으면 커서를 건드리지 않는다.
          input.value = next;
          input.setSelectionRange(caret, caret);
        }
        setText(next);
        onChange(toNumber(next));
      }}
    />
  );
}

// 아이콘은 20px, 누르는 영역은 44px
function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-11 shrink-0 items-center justify-center rounded-xl text-zinc-500 active:bg-zinc-200"
    >
      <Trash2 aria-hidden className="size-5" />
    </button>
  );
}

function AddButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 px-3 text-body-sm font-semibold text-zinc-600 transition active:scale-[0.98] active:bg-zinc-50"
    >
      <Plus aria-hidden className="size-4" />
      {children}
    </button>
  );
}
