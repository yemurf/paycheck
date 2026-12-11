// 운영자 대시보드 내보내기 (/api/admin/export). 날짜별 기록과 원본 이용 기록을 CSV 글자로 만든다.
// DB도 요청도 쓰지 않는 계산만 둔다 (테스트하기 쉽게).
// 이용 기록에는 누가 했는지 알 수 있는 값이 없어서, 내보낸 파일에도 개인정보가 들어가지 않는다.
// 회원 표(members)는 내보내지 않는다. 신규 가입은 이용 기록의 signup 줄(누구인지 없음)을 센 숫자다.
import { KRW_PER_USD } from "./ai-cost";
import { kstDate, type DailyRow, type DataEnv, type UsageRow } from "./dashboard";

export const EXPORT_KINDS = ["daily", "events"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];
export const EXPORT_FORMATS = ["csv", "json"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

type Cell = string | number | boolean | null | undefined;

// 엑셀·구글 시트는 = + - @ 탭 줄바꿈으로 시작하는 칸을 수식으로 읽는다.
// 유입 경로(utm_source, 들어오기 전 주소)는 방문자가 정할 수 있는 글자라서, 그런 칸은 작은따옴표를 붙여 글자로 읽히게 한다.
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: Cell): string {
  if (value == null) return "";
  if (typeof value !== "string") return String(value);
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// 맨 앞의 BOM은 엑셀이 한글(UTF-8)을 깨지 않고 읽게 하는 표시다. 줄은 CSV 표준대로 CRLF로 나눈다.
export function toCsv(rows: Cell[][]): string {
  return `﻿${rows.map((row) => `${row.map(csvCell).join(",")}\r\n`).join("")}`;
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

// "2026-12-01" → "화"
export function weekday(date: string): string {
  return WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? "";
}

// 예상 비용을 원으로. 하루 몇 원 단위라 소수 첫째 자리까지 남긴다
export const costKrw = (usd: number) => Math.round(usd * KRW_PER_USD * 10) / 10;

export function dailyCsv(daily: DailyRow[]): string {
  return toCsv([
    ["날짜", "요일", "방문", "신규 가입", "계약서 읽기", "계약서 점검", "결과 저장", "급여명세서 읽기", "급여명세서 확인", "AI 호출", "AI 비용(원)"],
    ...daily.map((d) => [
      d.date,
      weekday(d.date),
      d.visits,
      d.signups,
      d.contractReads,
      d.contractChecks,
      d.saves,
      d.payslipReads,
      d.payslipChecks,
      d.aiCalls,
      costKrw(d.costUsd),
    ]),
  ]);
}

// 한국 시간 "2026-12-01 00:00:00". 날짜를 못 읽으면 빈 칸
function kstDateTime(iso: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return "";
  return new Date(at + 9 * 60 * 60 * 1000).toISOString().slice(0, 19).replace("T", " ");
}

// 원본 기록은 DB 칸 이름(supabase/schema.sql의 usage_events) 그대로 내보낸다. 다른 도구로 다시 읽기 쉽다.
export function eventsCsv(rows: UsageRow[]): string {
  return toCsv([
    ["id", "created_at", "created_at_kst", "kind", "source", "path", "sample", "outcome", "ms", "model", "input_tokens", "output_tokens", "statuses"],
    ...rows.map((r) => [
      r.id,
      r.created_at,
      kstDateTime(r.created_at),
      r.kind,
      r.source,
      r.path,
      r.sample,
      r.outcome,
      r.ms,
      r.model,
      r.input_tokens,
      r.output_tokens,
      r.statuses ? JSON.stringify(r.statuses) : null,
    ]),
  ]);
}

// 예: paycheck-daily-production-2026-12-01_2026-12-07.csv. end는 포함하지 않는 끝이라 하루 전 날짜를 적는다.
export function exportFilename({
  kind,
  env,
  start,
  end,
  format,
}: {
  kind: ExportKind;
  env: DataEnv;
  start: Date;
  end: Date;
  format: ExportFormat;
}): string {
  return `paycheck-${kind}-${env}-${kstDate(start)}_${kstDate(new Date(end.getTime() - 1))}.${format}`;
}
