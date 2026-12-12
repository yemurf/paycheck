"use client";

import { Plus, Trash2, TriangleAlert } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api-client";
import { formatMoneyText, moneyCaret } from "@/lib/money-input";
import { formatWon } from "@/rules/helpers";
import { EARNING_KINDS, type DeductionKind, type EarningKind } from "@/lib/payslip-kinds";
import type { PayslipExtraction } from "@/lib/payslip-schema";
import type { PayslipCheckResult } from "@/rules/payslip";
import type { FlowStep } from "./flow-steps";
import { ErrorBox, PrimaryButton, ScreenHeader } from "./ui";

type Props = {
  payslip: PayslipExtraction;
  contractLine: ReactNode; // 어떤 계약서와 견주는지 (PayslipFlow)
  // 저장한 계약서의 임금 형태와 금액. 형태에 따라 맨 위 카드의 칸이 달라진다(시급: 시급·근무시간, 일급: 일급·근무일수, 월급: 근무시간).
  // 그 밖의 계약이거나 형태를 모르면 null이고, 시급 계약과 같은 칸을 보여 준다.
  contractPay: ContractPay | null;
  onChange: (payslip: PayslipExtraction) => void;
  check: (payslip: PayslipExtraction) => Promise<PayslipCheckResult>;
  onChecked: (result: PayslipCheckResult) => void;
  onBack: () => void;
  step?: FlowStep; // 급여명세서 대조의 몇 단계인지 (PayslipFlow)
};

export type ContractPay = { kind: "hourly" | "daily" | "monthly"; amount: number | null };

// 맨 위 카드의 제목과 기본급의 뜻. 기본급은 임금 형태마다 계산이 달라서 뜻도 달리 붙인다 (DESIGN.md 6장).
const PAY_TEXT = {
  hourly: { title: "일한 달과 시급", base: "기본급 (시급 × 일한 시간)" },
  daily: { title: "일한 달과 일급", base: "기본급 (일급 × 일한 날)" },
  monthly: { title: "일한 달과 근무시간", base: "기본급 (매달 정해진 금액)" },
} as const;

// 종류의 짧은 이름. 직접 추가한 항목은 명세서에서 읽은 이름이 없어서 이 이름을 쓴다.
const EARNING_NAME: Record<EarningKind, string> = {
  base: "기본급",
  weekly_holiday: "주휴수당",
  overtime: "연장수당",
  night: "야간수당",
  holiday: "휴일수당",
  bonus: "상여",
  allowance: "수당",
  other: "기타",
};

// 드롭다운에 보이는 글자. 명세서에 적힌 말은 그대로 두고 뜻을 옆에 붙인다 (DESIGN.md 6장).
const EARNING_LABEL: Record<EarningKind, string> = {
  base: "기본급", // 시급·일급·월급 계약은 PAY_TEXT의 뜻을 붙인다
  weekly_holiday: "주휴수당",
  overtime: "연장수당 (정해진 시간보다 더 일함)",
  night: "야간수당 (밤 10시~새벽 6시)",
  holiday: "휴일수당 (쉬는 날에 일함)",
  bonus: "상여 (보너스)",
  allowance: "수당 (교통비·식대 등)",
  other: "기타",
};

// 뗀 돈의 종류는 네 묶음으로만 고른다. 대조 규칙(rules/payslip/p6-deductions.ts)이 3.3%인지, 세금인지, 4대보험인지, 그 밖인지만 구분하고,
// 국민연금·건강보험을 하나하나 가려 고르는 것은 사용자에게 어렵다. AI가 읽은 세부 종류(국민연금 등)는 묶음이 같으면 그대로 둔다.
type DeductionGroup = "tax33" | "tax" | "insurance" | "other";
const DEDUCTION_GROUPS: { id: DeductionGroup; label: string; kinds: DeductionKind[] }[] = [
  { id: "tax33", label: "3.3% 세금", kinds: ["business_income_tax"] },
  { id: "tax", label: "세금 (소득세·지방소득세)", kinds: ["income_tax", "local_income_tax"] },
  {
    id: "insurance",
    label: "4대보험료 (국민연금·건강보험·고용보험 등)",
    kinds: ["national_pension", "health_insurance", "long_term_care", "employment_insurance"],
  },
  { id: "other", label: "기타 (세금·보험료가 아닌 돈)", kinds: ["other"] },
];
// 묶음의 짧은 이름. 직접 추가한 항목은 명세서에서 읽은 이름이 없어서 이 이름을 쓴다.
const DEDUCTION_NAME: Record<DeductionGroup, string> = { tax33: "3.3% 세금", tax: "세금", insurance: "4대보험료", other: "기타" };
const groupOf = (kind: DeductionKind) => DEDUCTION_GROUPS.find((g) => g.kinds.includes(kind)) ?? DEDUCTION_GROUPS[3];

// 입력 칸은 작은 요소라 일반 둥근 모서리 12px (DESIGN.md 3장). 글자는 16px이라 아이폰이 화면을 확대하지 않는다.
const inputClass =
  "min-h-11 w-full min-w-0 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-body outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const MISSING = "못 읽었어요. 명세서를 보고 입력해 주세요.";
// 명세서에 없을 수 있는 값(시급, 근무시간, 지급일). 금액만 적어 주는 명세서가 흔하다. 비워 두면 대조 규칙이 계약서 값으로 어림한다.
const OPTIONAL = "명세서에 없으면 비워 두세요.";
const itemLabelClass = "block min-w-0 text-body-sm text-zinc-600";

// 종류를 바꿀 때 이름도 맞춘다. 명세서에서 읽은 이름은 그대로 두고, 비어 있거나 종류 이름 그대로면 새 종류 이름으로 바꾼다.
// "기타"는 무슨 돈인지 사용자가 적어야 해서 비운다 (결과에서 "유니폼비 20,000원"처럼 이 이름을 쓴다).
function nameForKind<K extends string>(name: string, from: K, to: K, names: Record<K, string>): string {
  if (name !== "" && name !== names[from]) return name;
  return to === "other" ? "" : names[to];
}

// 명세서에 적힌 이름. 고치는 칸이 아니라 어느 줄인지 알아보라고 보여 준다 ("1주차 주휴수당"처럼 같은 종류가 여러 줄일 때 필요하다).
// 종류 이름과 같으면("기본급") 드롭다운과 겹치니 보여 주지 않는다. "기타"는 이름을 적는 칸이 따로 있어서 부르는 쪽에서 뺀다.
function PaperName({ name, kindName }: { name: string; kindName: string }) {
  if (name === "" || name === kindName) return null;
  return (
    <p className="mb-2 text-body-sm text-zinc-600">
      명세서에 적힌 이름: <strong className="font-semibold text-zinc-900">{name}</strong>
    </p>
  );
}

function toNumber(value: string): number | null {
  if (value.trim() === "") return null;
  const n = Number(value.replaceAll(",", ""));
  return Number.isFinite(n) ? n : null;
}

// AI가 읽은 급여명세서 값을 사용자가 확인하고 고친다. 대조는 여기서 확인한 값으로만 한다.
export function PayslipConfirm({ payslip: p, contractLine, contractPay, onChange, check, onChecked, onBack, step }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const kind = contractPay?.kind ?? "hourly";
  const contractWage = contractPay?.kind === "hourly" ? contractPay.amount : null;
  // 일급·월급 계약의 명세서에도 시급(통상시급)이 적혀 있을 수 있다. AI가 읽어 온 값이 있을 때만 시급 칸을 보여 준다.
  // 읽은 값은 사용자가 모두 확인할 수 있어야 한다. 칸을 비워도 사라지지 않게 처음 값으로만 정한다.
  const [hadHourlyWage] = useState(p.hourly_wage != null);
  const showHourlyWage = kind === "hourly" || hadHourlyWage;
  // 명세서에 시급이 없으면 계약서의 시급을 칸에 미리 보여 준다(다시 적지 않게). 보여 주기만 하고 값(p.hourly_wage)은 비워 둔다.
  // 대조 규칙은 명세서에 시급이 없으면 이미 계약서 시급으로 계산한다(rules/payslip/p1-wage.ts). 값까지 채우면
  // "명세서에 시급이 적혀 있다"가 되어, 명세서에 계산방법이 빠진 것을 놓친다(p7-required-items.ts).
  // 사용자가 칸을 고치면 그때부터는 고친 값을 명세서의 시급으로 본다.
  const [wageEdited, setWageEdited] = useState(false);
  const wageFromContract = p.hourly_wage == null && contractWage != null && !wageEdited;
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
      <ScreenHeader title="읽은 내용 확인" onBack={loading ? undefined : onBack} step={step} />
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
        <Card title={PAY_TEXT[kind].title}>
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
          {kind === "daily" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="일급 (원)" note={p.daily_wage == null ? OPTIONAL : undefined}>
                  <NumberInput money placeholder="예: 100,000" value={p.daily_wage} onChange={(daily_wage) => set({ daily_wage })} />
                </Field>
                <Field label="근무일수" note={p.work_days == null ? OPTIONAL : undefined}>
                  <NumberInput decimal placeholder="예: 8" value={p.work_days} onChange={(work_days) => set({ work_days })} />
                </Field>
              </div>
              {/* 계약서의 일급은 칸에 넣지 않고 알려만 준다. 명세서에 일급이 없으면 대조 규칙이 기본급 ÷ 근무일수로 구한다(rules/payslip/p1-daily.ts) */}
              {p.daily_wage == null && contractPay?.amount != null && (
                <p className="text-caption text-zinc-500">
                  <span className="block text-balance">계약서의 일급은 {formatWon(contractPay.amount)}이에요.</span>
                  <span className="block text-balance">명세서에 일급이 적혀 있을 때만 넣어 주세요.</span>
                </p>
              )}
            </>
          )}
          <div className="grid grid-cols-2 gap-3">
            {showHourlyWage && (
              <Field label="시급 (원)" note={p.hourly_wage == null && !wageFromContract ? OPTIONAL : undefined}>
                <NumberInput
                  money
                  placeholder="예: 10,320"
                  value={wageFromContract ? contractWage : p.hourly_wage}
                  onChange={(hourly_wage) => {
                    setWageEdited(true);
                    set({ hourly_wage });
                  }}
                />
              </Field>
            )}
            <Field label="총 근무시간" note={p.work_hours == null ? OPTIONAL : undefined}>
              <NumberInput decimal placeholder={kind === "monthly" ? "예: 209" : "예: 76"} value={p.work_hours} onChange={(work_hours) => set({ work_hours })} />
            </Field>
          </div>
          {kind === "monthly" && (
            <p className="text-caption text-zinc-500">
              월급 명세서에는 근무시간이 없어도 괜찮아요. 209시간처럼 월급을 계산하는 기준 시간이 적혀 있으면 그대로 넣어 주세요.
            </p>
          )}
          {wageFromContract && (
            <p className="text-caption text-zinc-500">
              <span className="block text-balance">
                명세서에 시급이 없어서 계약서의 시급 {formatWon(contractWage)}을 넣었어요.
              </span>
              <span className="block text-balance">명세서에 다른 시급이 적혀 있으면 고쳐 주세요.</span>
            </p>
          )}
          <Field label="급여 지급일" note={p.pay_date == null ? OPTIONAL : undefined}>
            <input
              type="date"
              className={inputClass}
              value={p.pay_date ?? ""}
              onChange={(e) => set({ pay_date: e.target.value === "" ? null : e.target.value })}
            />
          </Field>
        </Card>

        <Card title="받은 돈">
          <p className="text-caption text-zinc-500">명세서의 &lsquo;지급&rsquo; 칸에 있는 돈이에요. 종류가 명세서와 다르면 바꿔 주세요.</p>
          {p.earnings.length === 0 && <p className="text-body-sm text-amber-800">읽은 항목이 없어요. 명세서의 항목을 추가해 주세요.</p>}
          <ul className="space-y-3">
            {p.earnings.map((e, i) => (
              // 카드(16px, 안쪽 16px) 안의 상자라 8px
              <li key={i} className="rounded-lg bg-zinc-50 p-3">
                {e.kind !== "other" && <PaperName name={e.name} kindName={EARNING_NAME[e.kind]} />}
                <label className={itemLabelClass}>
                  종류
                  <select
                    className={`${inputClass} mt-1`}
                    value={e.kind}
                    onChange={(ev) => {
                      const kind = ev.target.value as EarningKind;
                      setEarning(i, { kind, name: nameForKind(e.name, e.kind, kind, EARNING_NAME) });
                    }}
                  >
                    {EARNING_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {k === "base" && contractPay ? PAY_TEXT[contractPay.kind].base : EARNING_LABEL[k]}
                      </option>
                    ))}
                  </select>
                </label>
                {e.kind === "other" && (
                  <label className={`${itemLabelClass} mt-2`}>
                    어떤 돈인지 적어 주세요
                    <input
                      className={`${inputClass} mt-1`}
                      placeholder="예: 명절 떡값"
                      value={e.name}
                      onChange={(ev) => setEarning(i, { name: ev.target.value })}
                    />
                  </label>
                )}
                <div className="mt-2 flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-body-sm text-zinc-600">
                    금액 (원)
                    <NumberInput money className="mt-1" value={e.amount} onChange={(amount) => setEarning(i, { amount: amount ?? 0 })} />
                  </label>
                  <label className="w-20 shrink-0 text-body-sm text-zinc-600">
                    시간
                    <NumberInput decimal className="mt-1" placeholder="없음" value={e.hours} onChange={(hours) => setEarning(i, { hours })} />
                  </label>
                  <RemoveButton label={`${e.name || "받은 돈 항목"} 빼기`} onClick={() => set({ earnings: p.earnings.filter((_, j) => j !== i) })} />
                </div>
              </li>
            ))}
          </ul>
          <p className="text-caption text-zinc-500">주휴수당 옆의 시간은 그 주에 일한 시간이에요. 명세서에 없으면 비워 두세요.</p>
          <AddButton onClick={() => set({ earnings: [...p.earnings, { name: "", kind: "other", amount: 0, hours: null }] })}>
            받은 돈 추가
          </AddButton>
        </Card>

        <Card title="뗀 돈 (세금·보험료)">
          <p className="text-caption text-zinc-500">명세서의 &lsquo;공제&rsquo; 칸에 있는 돈이에요. 월급에서 미리 뗀 세금과 보험료예요.</p>
          {p.deductions.length === 0 && <p className="text-body-sm text-zinc-600">읽은 항목이 없어요. 명세서에 뗀 돈이 있다면 추가해 주세요.</p>}
          <ul className="space-y-3">
            {p.deductions.map((d, i) => (
              <li key={i} className="rounded-lg bg-zinc-50 p-3">
                {d.kind !== "other" && <PaperName name={d.name} kindName={DEDUCTION_NAME[groupOf(d.kind).id]} />}
                <label className={itemLabelClass}>
                  종류
                  <select
                    className={`${inputClass} mt-1`}
                    value={groupOf(d.kind).id}
                    onChange={(ev) => {
                      const from = groupOf(d.kind);
                      const to = DEDUCTION_GROUPS.find((g) => g.id === ev.target.value) ?? from;
                      if (to.id === from.id) return;
                      // 묶음 안에서 어느 것인지는 대조에 쓰이지 않아서, 묶음의 첫 종류로 둔다
                      setDeduction(i, { kind: to.kinds[0], name: nameForKind(d.name, from.id, to.id, DEDUCTION_NAME) });
                    }}
                  >
                    {DEDUCTION_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>
                {d.kind === "other" && (
                  <label className={`${itemLabelClass} mt-2`}>
                    어떤 돈인지 적어 주세요
                    <input
                      className={`${inputClass} mt-1`}
                      placeholder="예: 유니폼비"
                      value={d.name}
                      onChange={(ev) => setDeduction(i, { name: ev.target.value })}
                    />
                  </label>
                )}
                <div className="mt-2 flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-body-sm text-zinc-600">
                    금액 (원)
                    <NumberInput money className="mt-1" value={d.amount} onChange={(amount) => setDeduction(i, { amount: amount ?? 0 })} />
                  </label>
                  <RemoveButton label={`${d.name || "뗀 돈 항목"} 빼기`} onClick={() => set({ deductions: p.deductions.filter((_, j) => j !== i) })} />
                </div>
              </li>
            ))}
          </ul>
          <AddButton onClick={() => set({ deductions: [...p.deductions, { name: "", kind: "other", amount: 0 }] })}>뗀 돈 추가</AddButton>
        </Card>

        <Card title="합계">
          <Field label="세금 떼기 전 월급 (원)" hint="명세서의 지급 합계" note={p.gross_total == null ? MISSING : undefined}>
            <NumberInput money value={p.gross_total} onChange={(gross_total) => set({ gross_total })} />
          </Field>
          <Field label="뗀 돈 합계 (원)" hint="명세서의 공제 합계">
            <NumberInput money value={p.deduction_total} onChange={(deduction_total) => set({ deduction_total })} />
          </Field>
          <Field label="통장에 들어온 돈 (원)" hint="명세서의 실지급액" note={p.net_pay == null ? MISSING : undefined}>
            <NumberInput money value={p.net_pay} onChange={(net_pay) => set({ net_pay })} />
          </Field>
        </Card>
      </div>

      <div className="sticky bottom-0 z-10 -mx-5 mt-8 space-y-2 border-t border-zinc-100 bg-white/95 px-5 pt-3 pb-4 backdrop-blur">
        {error && <ErrorBox>{error}</ErrorBox>}
        <PrimaryButton arrow disabled={loading} onClick={submit}>
          {loading ? "계산하고 있어요" : "계산해 보기"}
        </PrimaryButton>
        {/* 로그인해서 대조하면 결과를 자동으로 저장하므로 누르기 전에 알린다 (개인정보처리방침 2번) */}
        <p className="text-center text-caption text-zinc-500">계산 결과는 내 계정에 저장돼요. 사진은 저장하지 않아요.</p>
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

// hint: 명세서에는 뭐라고 적혀 있는지. 쉬운 말로 바꾼 칸에서 종이 명세서의 어느 숫자인지 찾게 해 준다.
function Field({ label, hint, note, children }: { label: string; hint?: string; note?: string; children: ReactNode }) {
  return (
    <div>
      <label className="block text-body-sm text-zinc-600">
        {label}
        {hint && <span className="ml-2 text-caption text-zinc-500">{hint}</span>}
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
