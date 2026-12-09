"use client";

import { Download, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { StatsResponse } from "@/app/api/admin/stats/route";
import { KRW_PER_USD, PRICE_CHECKED_ON } from "@/lib/ai-cost";
import type { AiKind, DataEnv, Period } from "@/lib/dashboard";
import { KakaoLoginButton, LoginNotice } from "./AuthArea";
import { STATUS_STYLE } from "./ResultScreen";
import { ErrorBox } from "./ui";

// /admin: 운영자 대시보드. 운영자만 본다 (확인은 서버 /api/admin/stats가 한다. 이 화면에는 숫자가 들어 있지 않다).
// 숫자는 사람 수가 아니라 횟수다. 이용 기록에 누가 했는지를 남기지 않기 때문이다.
// 신규 가입만 사람 수다: 처음 로그인했을 때 한 번만 기록이 남는다 (lib/members.ts).

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: "today", label: "오늘" },
  { value: "7d", label: "7일" },
  { value: "30d", label: "30일" },
  { value: "this_month", label: "이번 달" },
  { value: "last_month", label: "지난 달" },
];
const ENV_OPTIONS: { value: DataEnv; label: string }[] = [
  { value: "production", label: "실제 서비스" },
  { value: "preview", label: "미리보기" },
  { value: "development", label: "개발" },
];

const AI_KIND_LABEL: Record<AiKind, string> = {
  extract: "계약서 읽기",
  check: "쉬운 설명",
  payslip_extract: "급여명세서 읽기",
};

// 이용 기록의 outcome (app/api/*/route.ts, lib/upload-request.ts)
const OUTCOME_LABEL: Record<string, string> = {
  NOT_CONTRACT: "계약서가 아닌 사진",
  NOT_PAYSLIP: "급여명세서가 아닌 사진",
  TIMEOUT: "AI 응답 시간 초과",
  DAILY_LIMIT: "하루 한도에 막힘",
  EXPLAIN_SKIPPED: "하루 한도로 설명을 건너뜀",
  EXPLAIN_FAILED: "설명을 만들지 못함",
  UPSTREAM_BUSY: "AI 서버가 바쁨",
  UPSTREAM_ERROR: "AI 서버 오류",
  SERVER_ERROR: "서버 오류",
  REFUSED: "AI가 읽기를 거절함",
  INCOMPLETE: "AI 응답이 중간에 끊김",
  UNPARSEABLE: "AI 응답을 해석하지 못함",
};

// 규칙 이름 (rules/r*.ts, rules/payslip/p*.ts의 title)
const RULE_TITLE: Record<string, string> = {
  R1: "최저임금",
  R2: "수습 기간 급여",
  R3: "주휴수당",
  R4: "휴게시간",
  R5: "필수 기재사항",
  R7: "18세 미만 근로",
  P1: "시급",
  P2: "기본급 계산",
  P3: "주휴수당",
  P4: "근무시간",
  P5: "합계",
  P6: "공제",
  P7: "명세서 필수 기재사항",
};

const SOURCE_LABEL: Record<string, string> = {
  direct: "주소를 직접 열었어요 (direct)",
  other: "알 수 없는 곳 (other)",
  unknown: "기록 없음",
};

// 막대 색. 글자는 색을 입히지 않고, 옆에 이름과 숫자를 같이 적는다.
const STATUS_FILL = { problem: "bg-red-600", check: "bg-amber-500", ok: "bg-green-600" } as const;
const STATUSES = ["problem", "check", "ok"] as const;

const num = (n: number) => n.toLocaleString("ko-KR");
const percent = (part: number, whole: number) => (whole === 0 ? null : Math.round((part / whole) * 100));
const sampleNote = (n: number) => (n > 0 ? `샘플 체험 ${num(n)}번 포함` : undefined);
const seconds = (ms: number | null) => (ms == null ? "-" : `${(ms / 1000).toFixed(1)}초`);
// 한 번에 몇 원 단위라 100원 아래는 소수 첫째 자리까지 보여 준다
function won(usd: number | null): string {
  if (usd == null) return "-";
  const krw = usd * KRW_PER_USD;
  return `${krw > 0 && krw < 100 ? krw.toFixed(1) : num(Math.round(krw))}원`;
}

// "2026-12-07" → "12/7 (월)"
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
function dayLabel(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  return `${day.getUTCMonth() + 1}/${day.getUTCDate()} (${WEEKDAYS[day.getUTCDay()]})`;
}

// 기간을 글로. 지난 달은 이미 끝난 기간이라 날짜만 적고, 그 밖에는 방금 불러온 때까지라고 적는다.
function rangeText(data: StatsResponse): string {
  if (data.period !== "last_month") return `${kstTime(data.since)}부터 ${kstTime(data.generatedAt)}까지 (한국 시간)`;
  const day = (iso: string) => new Date(iso).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" });
  // until은 포함하지 않는 끝(다음 달 1일 0시)이라 바로 앞 순간의 날짜를 적는다
  return `${day(data.since)}부터 ${day(new Date(Date.parse(data.until) - 1).toISOString())}까지 (한국 시간)`;
}

function kstTime(iso: string): string {
  return new Date(iso).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

type Loaded =
  | { status: "ok"; data: StatsResponse }
  | { status: "login" } // 로그인 안 함
  | { status: "notfound" } // 운영자가 아님
  | { status: "error"; message: string };

async function loadStats(period: Period, env: DataEnv): Promise<Loaded> {
  try {
    const res = await fetch(`/api/admin/stats?period=${period}&env=${env}`, { cache: "no-store" });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.data) return { status: "ok", data: json.data as StatsResponse };
    if (res.status === 401) return { status: "login" };
    if (res.status === 404) return { status: "notfound" };
    return { status: "error", message: json?.error?.message ?? "잠시 후 다시 시도해 주세요." };
  } catch {
    return { status: "error", message: "인터넷 연결을 확인하고 다시 시도해 주세요." };
  }
}

export function AdminDashboard() {
  const [period, setPeriod] = useState<Period>("7d");
  const [env, setEnv] = useState<DataEnv>("production");
  const [refresh, setRefresh] = useState(0);
  // 어떤 조건으로 받은 결과인지 같이 둔다. 지금 고른 조건과 다르면 불러오는 중이다.
  const [loaded, setLoaded] = useState<{ key: string; result: Loaded } | null>(null);

  const key = `${period}:${env}:${refresh}`;
  useEffect(() => {
    let alive = true;
    loadStats(period, env).then((result) => {
      if (alive) setLoaded({ key, result }); // 늦게 온 예전 응답은 버린다
    });
    return () => {
      alive = false;
    };
  }, [period, env, key]);

  const loading = loaded?.key !== key;
  const result = loaded?.result;

  if (!result) return <Notice>불러오고 있어요…</Notice>;
  if (result.status === "login") {
    return (
      <Gate title="운영자만 볼 수 있어요" text="운영자 계정으로 로그인해 주세요.">
        <LoginNotice />
        <KakaoLoginButton next="/admin" />
      </Gate>
    );
  }
  if (result.status === "notfound") {
    return (
      <Gate title="페이지를 찾을 수 없어요" text="주소를 다시 확인해 주세요.">
        <Link href="/" className="inline-flex min-h-11 items-center text-body-sm font-semibold text-blue-700 underline underline-offset-2">
          첫 화면으로 가기
        </Link>
      </Gate>
    );
  }

  return (
    <div>
      <header className="mb-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-title2">페이체크 운영자 대시보드</h1>
          <button
            type="button"
            onClick={() => setRefresh((n) => n + 1)}
            disabled={loading}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-body-sm font-semibold text-blue-700 active:bg-blue-50 disabled:text-zinc-400"
          >
            <RefreshCw aria-hidden className={`size-4 ${loading ? "animate-spin" : ""}`} />
            새로 고침
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-3">
          <Segmented label="기간" options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />
          <Segmented label="기록 종류" options={ENV_OPTIONS} value={env} onChange={setEnv} />
        </div>
        {result.status === "ok" && (
          <p className="mt-3 text-caption text-zinc-500" role="status">
            {loading ? "불러오고 있어요…" : rangeText(result.data)}
          </p>
        )}
      </header>

      {result.status === "error" ? (
        <ErrorBox>{result.message}</ErrorBox>
      ) : (
        // 조건을 바꾸면 새 숫자가 올 때까지 예전 숫자를 흐리게 둔다
        <div className={loading ? "opacity-50 transition-opacity" : "transition-opacity"} aria-busy={loading}>
          <Report data={result.data} />
        </div>
      )}
    </div>
  );
}

function Report({ data }: { data: StatsResponse }) {
  const { counts } = data;
  const empty = Object.values(counts).every((n) => n === 0) && data.ai.calls === 0;

  return (
    <div className="space-y-4">
      {data.truncated && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-body-sm text-amber-800">
          기록이 3만 줄을 넘어서 오래된 기록은 빠졌어요. 기간을 줄여서 확인해 주세요.
        </p>
      )}
      {empty && (
        <p className="rounded-xl bg-zinc-100 px-4 py-3 text-body-sm text-zinc-700">
          이 기간에는 기록이 없어요. 다른 기간이나 기록 종류를 골라 보세요. 실제 서비스 기록은 이용 기록 기능이 배포된 뒤부터 쌓여요.
        </p>
      )}

      <Card title="얼마나 썼나요">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
          <Figure label="방문" value={counts.visits} />
          <Figure label="신규 가입" value={counts.signups} />
          <Figure label="계약서 읽기" value={counts.contractReads} note={sampleNote(counts.sampleReads)} />
          <Figure label="계약서 점검" value={counts.contractChecks} note={sampleNote(counts.sampleChecks)} />
          <Figure label="결과 저장" value={counts.saves} />
          <Figure label="급여명세서 읽기" value={counts.payslipReads} />
          <Figure label="급여명세서 대조" value={counts.payslipChecks} />
        </dl>
        <p className="mt-4 text-caption text-zinc-500">
          신규 가입만 사람 수예요(처음 로그인한 사람). 나머지는 횟수예요. 누가 했는지 남기지 않아서, 한 사람이 값을 고쳐 다시 점검하면 여러 번으로 세요.
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="방문에서 저장까지">
          <Flow
            steps={[
              { label: "방문", value: counts.visits },
              { label: "계약서 읽기", value: counts.contractReads },
              { label: "계약서 점검", value: counts.contractChecks },
              { label: "결과 저장", value: counts.saves },
            ]}
          />
        </Card>
        <Card title={data.period === "today" ? "시간별 추이" : "날짜별 추이"}>
          <Trend series={data.series} hourly={data.period === "today"} />
        </Card>
      </div>

      <Card title="날짜별 기록">
        <DailyTable data={data} />
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="어디서 들어왔나요">
          <Sources data={data} />
        </Card>
        <Card title="AI 사용량과 비용">
          <AiCost data={data} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="자주 걸리는 조항">
          <Rules rules={data.rules} />
        </Card>
        <Card title="오류와 속도">
          <Quality data={data} />
        </Card>
      </div>
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="py-12 text-center text-body-sm text-zinc-500">
      {children}
    </p>
  );
}

function Gate({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-12 text-center">
      <h1 className="text-title2">{title}</h1>
      <p className="mt-2 mb-6 text-body text-zinc-600">{text}</p>
      {children}
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="squircle-3xl bg-white p-4 ring-1 ring-zinc-200">
      <h2 className="mb-4 text-headline">{title}</h2>
      {children}
    </section>
  );
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-zinc-100 p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          // 바깥 12px − 안쪽 여백 4px = 8px
          className={`min-h-11 rounded-lg px-3 text-body-sm font-semibold transition ${option.value === value ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600 active:bg-zinc-200"
            }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Figure({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      {note && <dd className="mt-1 text-caption text-zinc-500">{note}</dd>}
      <dt className="mt-1 text-body-sm text-zinc-600">{label}</dt>
      <dd className="text-title1 text-zinc-900">{num(value)}</dd>
    </div>
  );
}

// 가로 막대 한 줄. 막대는 가장 큰 값을 기준으로 그리고, 숫자는 옆에 글자로 적는다.
function BarRow({ label, value, max, note }: { label: string; value: number; max: number; note?: string }) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-body-sm break-all text-zinc-800">{label}</span>
        <span className="shrink-0 text-body-sm text-zinc-600 tabular-nums">
          <strong className="font-semibold text-zinc-900">{num(value)}번</strong>
          {note && ` · ${note}`}
        </span>
      </div>
      <div className="mt-1 h-2 bg-zinc-100" aria-hidden>
        {value > 0 && <div className="h-full min-w-[2px] rounded-r bg-blue-600" style={{ width: `${(value / max) * 100}%` }} />}
      </div>
    </li>
  );
}

function Flow({ steps }: { steps: { label: string; value: number }[] }) {
  const visits = steps[0].value;
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <>
      <ol className="space-y-3">
        {steps.map((step, i) => {
          const rate = i === 0 ? null : percent(step.value, visits);
          return <BarRow key={step.label} label={step.label} value={step.value} max={max} note={rate == null ? undefined : `방문 100번당 ${rate}번`} />;
        })}
      </ol>
      <p className="mt-4 text-caption text-zinc-500">
        같은 사람을 따라간 숫자가 아니라 단계별 횟수를 견준 값이에요. 저장은 로그인한 사람만 할 수 있어요.
      </p>
    </>
  );
}

function Trend({ series, hourly }: { series: StatsResponse["series"]; hourly: boolean }) {
  // 두 그래프가 같은 칸을 가리키게 고른 칸을 같이 쓴다
  const [active, setActive] = useState<number | null>(null);
  // 가로축 글자는 다 적으면 겹쳐서 일부만 적는다: 시간별(24칸)은 6시간마다,
  // 날짜별은 마지막 날부터 거꾸로 7일까지는 모두, 14일까지는 이틀마다, 그보다 길면 7일마다
  const step = hourly ? 6 : series.length > 14 ? 7 : series.length > 7 ? 2 : 1;
  const showLabel = (i: number) => (hourly ? i % step === 0 : (series.length - 1 - i) % step === 0);

  return (
    <div className="space-y-6" onMouseLeave={() => setActive(null)}>
      {(
        [
          { title: "방문", pick: (b: StatsResponse["series"][number]) => b.visits },
          { title: "점검 (계약서 + 급여명세서)", pick: (b: StatsResponse["series"][number]) => b.checks },
        ] as const
      ).map(({ title, pick }) => {
        const values = series.map(pick);
        const max = Math.max(...values);
        const total = values.reduce((sum, v) => sum + v, 0);
        return (
          <div key={title}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-body-sm font-semibold text-zinc-800">{title}</h3>
              <p className="text-body-sm text-zinc-600 tabular-nums" aria-live="polite">
                {active == null ? `합계 ${num(total)}번` : `${series[active].label} · ${num(values[active])}번`}
              </p>
            </div>
            <p className="mt-1 text-caption text-zinc-500">가장 많은 칸 {num(max)}번</p>
            <div className="mt-1 flex h-24 gap-[2px] border-b border-zinc-200">
              {series.map((bucket, i) => (
                <button
                  key={bucket.label}
                  type="button"
                  aria-label={`${bucket.label} ${title} ${num(values[i])}번`}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  onClick={() => setActive(i)}
                  className={`flex h-full min-w-0 flex-1 items-end justify-center outline-none ${active === i ? "bg-zinc-100" : ""}`}
                >
                  {values[i] > 0 && (
                    <span
                      className={`w-full max-w-6 min-h-[2px] rounded-t ${active === i ? "bg-blue-800" : "bg-blue-600"}`}
                      style={{ height: `${(values[i] / max) * 100}%` }}
                    />
                  )}
                </button>
              ))}
            </div>
            <div className="mt-1 flex gap-[2px]" aria-hidden>
              {series.map((bucket, i) => (
                <span key={bucket.label} className="flex min-w-0 flex-1 justify-center text-caption whitespace-nowrap text-zinc-500">
                  {showLabel(i) ? bucket.label : ""}
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// 날짜별 기록 표의 칸. 날짜 칸은 따로 그린다
const DAILY_COLUMNS: { label: string; pick: (d: StatsResponse["daily"][number]) => number; cost?: boolean }[] = [
  { label: "방문", pick: (d) => d.visits },
  { label: "신규 가입", pick: (d) => d.signups },
  { label: "계약서 읽기", pick: (d) => d.contractReads },
  { label: "계약서 점검", pick: (d) => d.contractChecks },
  { label: "결과 저장", pick: (d) => d.saves },
  { label: "급여명세서 읽기", pick: (d) => d.payslipReads },
  { label: "급여명세서 대조", pick: (d) => d.payslipChecks },
  { label: "AI 호출", pick: (d) => d.aiCalls },
  { label: "AI 비용", pick: (d) => d.costUsd, cost: true },
];

const EXPORTS = [
  { kind: "daily", format: "csv", label: "날짜별 CSV" },
  { kind: "daily", format: "json", label: "날짜별 JSON" },
  { kind: "events", format: "csv", label: "원본 CSV" },
  { kind: "events", format: "json", label: "원본 JSON" },
] as const;

// 날짜마다 한 줄. 매일 들어와서 보는 표라 오늘을 맨 위에 둔다 (내려받는 파일은 오래된 날부터다).
// 칸이 많아서 좁은 화면에서는 표만 가로로 밀어 본다. 날짜 칸은 밀어도 왼쪽에 남는다.
function DailyTable({ data }: { data: StatsResponse }) {
  const rows = [...data.daily].reverse();
  const cell = (value: number, cost?: boolean) => (cost ? won(value) : num(value));
  const tone = (value: number) => (value === 0 ? "text-zinc-500" : "text-zinc-900");

  return (
    <>
      <div role="region" aria-label="날짜별 기록 표" tabIndex={0} className="overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
        <table className="w-full border-collapse text-body-sm whitespace-nowrap tabular-nums">
          <thead>
            <tr className="border-b border-zinc-200 text-zinc-600">
              <th scope="col" className="sticky left-0 bg-white py-2 pr-4 text-left font-normal">
                날짜
              </th>
              {DAILY_COLUMNS.map((column) => (
                <th key={column.label} scope="col" className="py-2 pl-4 text-right font-normal">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((day) => (
              <tr key={day.date} className="border-b border-zinc-100">
                <th scope="row" className="sticky left-0 bg-white py-2 pr-4 text-left font-normal text-zinc-800">
                  {dayLabel(day.date)}
                </th>
                {DAILY_COLUMNS.map((column) => (
                  <td key={column.label} className={`py-2 pl-4 text-right ${tone(column.pick(day))}`}>
                    {cell(column.pick(day), column.cost)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {rows.length > 1 && (
            <tfoot>
              <tr className="font-semibold text-zinc-900">
                <th scope="row" className="sticky left-0 bg-white py-2 pr-4 text-left font-semibold">
                  합계
                </th>
                {DAILY_COLUMNS.map((column) => (
                  <td key={column.label} className="py-2 pl-4 text-right">
                    {cell(
                      rows.reduce((sum, day) => sum + column.pick(day), 0),
                      column.cost,
                    )}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-1">
        <span className="mr-2 text-body-sm text-zinc-600">내려받기</span>
        {EXPORTS.map((item) => (
          // 파일로 내려받는 주소라 Link가 아니라 a를 쓴다. 서버가 파일 이름을 정해 준다 (app/api/admin/export)
          <a
            key={item.label}
            href={`/api/admin/export?kind=${item.kind}&format=${item.format}&period=${data.period}&env=${data.env}`}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-body-sm font-semibold text-blue-700 active:bg-blue-50"
          >
            <Download aria-hidden className="size-4" />
            {item.label}
          </a>
        ))}
      </div>
      <p className="mt-1 text-caption text-zinc-500">
        지금 고른 기간과 기록 종류대로 내려받아요. 원본은 이용 기록을 한 줄씩 그대로 담은 파일이고, 누가 했는지는 들어 있지 않아요. CSV는 엑셀에서 바로 열려요.
      </p>
    </>
  );
}

function Sources({ data }: { data: StatsResponse }) {
  const { sources, otherSources, paths } = data;
  if (sources.length === 0) return <p className="text-body-sm text-zinc-500">아직 방문 기록이 없어요.</p>;
  const max = Math.max(1, ...sources.map((s) => s.visits), otherSources?.visits ?? 0);
  return (
    <>
      <ol className="space-y-3">
        {sources.map((s) => (
          <BarRow key={s.source} label={SOURCE_LABEL[s.source] ?? s.source} value={s.visits} max={max} note={`점검 ${num(s.checks)}번`} />
        ))}
        {otherSources && (
          <BarRow label={`그 밖의 ${num(otherSources.places)}곳`} value={otherSources.visits} max={max} note={`점검 ${num(otherSources.checks)}번`} />
        )}
      </ol>
      <p className="mt-4 text-caption text-zinc-500">
        막대는 방문 횟수예요. 링크에 ?utm_source=이름을 붙여 공유하면 그 이름으로 따로 세요.
      </p>
      {paths.length > 0 && (
        <>
          <h3 className="mt-6 mb-2 text-body-sm font-semibold text-zinc-800">처음 들어온 페이지</h3>
          <ul className="space-y-1">
            {paths.map((p) => (
              <li key={p.path} className="flex justify-between gap-3 text-body-sm text-zinc-700">
                <span className="min-w-0 break-all">{p.path}</span>
                <span className="shrink-0 tabular-nums">{num(p.visits)}번</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const full = used >= limit;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-body-sm">
        <span className="text-zinc-800">{label}</span>
        <span className="text-zinc-600 tabular-nums">
          <strong className="font-semibold text-zinc-900">{num(used)}</strong> / {num(limit)}번{full && " · 한도를 다 썼어요"}
        </span>
      </div>
      <div
        role="meter"
        aria-label={`오늘 ${label}`}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        className="mt-1 h-2 overflow-hidden rounded-full bg-blue-100"
      >
        <div className="h-full rounded-full bg-blue-600" style={{ width: `${limit === 0 ? 100 : Math.min(100, (used / limit) * 100)}%` }} />
      </div>
    </div>
  );
}

function AiCost({ data }: { data: StatsResponse }) {
  const { ai, today } = data;
  const perKind = (kind: AiKind) => ai.byKind.find((k) => k.kind === kind)?.avgCostUsd ?? null;
  const read = perKind("extract");
  const explain = perKind("check");
  return (
    <>
      <p className="text-title1 text-zinc-900">약 {won(ai.costUsd)}</p>
      <p className="mt-1 text-body-sm text-zinc-600">
        ${ai.costUsd.toFixed(ai.costUsd < 1 ? 4 : 2)} · AI 호출 {num(ai.calls)}번 · 입력 {num(ai.inputTokens)} · 출력 {num(ai.outputTokens)} 토큰
      </p>

      <h3 className="mt-6 mb-2 text-body-sm font-semibold text-zinc-800">한 번에 드는 비용 (평균)</h3>
      <ul className="space-y-1">
        {ai.byKind.map((k) => (
          <li key={k.kind} className="flex justify-between gap-3 text-body-sm text-zinc-700">
            <span>
              {AI_KIND_LABEL[k.kind]} <span className="text-zinc-500">{num(k.calls)}번</span>
            </span>
            <span className="shrink-0 tabular-nums">{won(k.avgCostUsd)}</span>
          </li>
        ))}
        {read != null && explain != null && (
          <li className="flex justify-between gap-3 border-t border-zinc-200 pt-2 text-body-sm font-semibold text-zinc-900">
            <span>계약서 점검 한 번 (읽기 + 설명)</span>
            <span className="shrink-0 tabular-nums">약 {won(read + explain)}</span>
          </li>
        )}
      </ul>

      {ai.byModel.length > 0 && (
        <>
          <h3 className="mt-6 mb-2 text-body-sm font-semibold text-zinc-800">모델별</h3>
          <ul className="space-y-1">
            {ai.byModel.map((m) => (
              <li key={m.model} className="flex justify-between gap-3 text-body-sm text-zinc-700">
                <span className="min-w-0 break-all">
                  {m.model} <span className="text-zinc-500">{num(m.calls)}번</span>
                </span>
                <span className="shrink-0 tabular-nums">{m.costUsd == null ? "단가 모름" : won(m.costUsd)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="mt-6 mb-2 text-body-sm font-semibold text-zinc-800">오늘 쓴 하루 한도</h3>
      <div className="space-y-3">
        <Meter label="사진 읽기" used={today.reads.used} limit={today.reads.limit} />
        <Meter label="쉬운 설명" used={today.explains.used} limit={today.explains.limit} />
      </div>

      <p className="mt-4 text-caption text-zinc-500">
        비용은 {PRICE_CHECKED_ON}에 확인한 모델 단가와 1달러 {num(KRW_PER_USD)}원으로 어림한 값이에요. 실제 청구액과 다를 수 있어요.
        {ai.unpricedCalls > 0 && ` 단가를 모르는 모델로 부른 ${num(ai.unpricedCalls)}번은 비용에서 빠졌어요.`}
      </p>
    </>
  );
}

function Rules({ rules }: { rules: StatsResponse["rules"] }) {
  if (rules.length === 0) return <p className="text-body-sm text-zinc-500">아직 점검 기록이 없어요.</p>;
  const groups = [
    { title: "계약서 점검", items: rules.filter((r) => !r.id.startsWith("P")) },
    { title: "급여명세서 대조", items: rules.filter((r) => r.id.startsWith("P")) },
  ].filter((g) => g.items.length > 0);

  return (
    <>
      <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1" aria-label="색이 뜻하는 것">
        {STATUSES.map((s) => (
          <li key={s} className="flex items-center gap-2 text-caption text-zinc-600">
            <span aria-hidden className={`size-2 rounded-full ${STATUS_FILL[s]}`} />
            {STATUS_STYLE[s].label}
          </li>
        ))}
      </ul>
      <div className="space-y-6">
        {groups.map((group) => (
          <div key={group.title}>
            <h3 className="mb-2 text-body-sm font-semibold text-zinc-800">{group.title}</h3>
            <ul className="space-y-3">
              {group.items.map((rule) => (
                <li key={rule.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-body-sm text-zinc-800">{RULE_TITLE[rule.id] ?? rule.id}</span>
                    {/* 숫자 앞의 점이 어떤 판정인지 알려 준다 (글자에는 색을 입히지 않는다) */}
                    <span className="flex shrink-0 items-center gap-2 text-body-sm text-zinc-700 tabular-nums" aria-hidden>
                      {STATUSES.map((s) => (
                        <span key={s} className="flex items-center gap-1">
                          <span className={`size-2 rounded-full ${STATUS_FILL[s]}`} />
                          {num(rule[s])}
                        </span>
                      ))}
                    </span>
                  </div>
                  <div
                    className="mt-1 flex h-2 gap-[2px] overflow-hidden rounded-full"
                    role="img"
                    aria-label={STATUSES.map((s) => `${STATUS_STYLE[s].label} ${rule[s]}번`).join(", ")}
                  >
                    {STATUSES.map((s) => rule[s] > 0 && <span key={s} className={STATUS_FILL[s]} style={{ flexGrow: rule[s] }} />)}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-4 text-caption text-zinc-500">
        점검할 때마다 조항별 판정을 한 번씩 센 값이에요. 샘플 체험은 뺐고, 값을 고쳐 다시 점검한 것도 따로 세요.
      </p>
    </>
  );
}

function Quality({ data }: { data: StatsResponse }) {
  const { quality, failures } = data;
  return (
    <>
      <ul className="space-y-3">
        {quality.map((q) => {
          const rate = percent(q.ok, q.attempts);
          return (
            <li key={q.kind}>
              <p className="text-body-sm font-semibold text-zinc-800">{AI_KIND_LABEL[q.kind]}</p>
              <p className="text-body-sm text-zinc-700 tabular-nums">
                {q.attempts === 0
                  ? "기록 없음"
                  : `${num(q.attempts)}번 중 ${num(q.ok)}번 성공 (${rate}%) · 보통 ${seconds(q.medianMs)}, 느릴 때 ${seconds(q.p95Ms)}`}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-caption text-zinc-500">
        보통은 가운데 값, 느릴 때는 100번 중 95번째로 느린 값이에요. 쉬운 설명이 실패해도 판정 결과는 기본 문구로 그대로 나가요.
      </p>

      <h3 className="mt-6 mb-2 text-body-sm font-semibold text-zinc-800">성공하지 못한 이유</h3>
      {failures.length === 0 ? (
        <p className="text-body-sm text-zinc-500">이 기간에는 없어요.</p>
      ) : (
        <ul className="space-y-1">
          {failures.map((f) => (
            <li key={`${f.kind}:${f.outcome}`} className="flex justify-between gap-3 text-body-sm text-zinc-700">
              <span className="min-w-0">
                {AI_KIND_LABEL[f.kind]}: {OUTCOME_LABEL[f.outcome] ?? f.outcome}{" "}
                {OUTCOME_LABEL[f.outcome] && <span className="text-zinc-500">({f.outcome})</span>}
              </span>
              <span className="shrink-0 tabular-nums">{num(f.count)}번</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
