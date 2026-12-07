import { describe, expect, it } from "vitest";
import { KRW_PER_USD } from "./ai-cost";
import type { DailyRow, UsageRow } from "./dashboard";
import { csvCell, dailyCsv, eventsCsv, exportFilename, toCsv, weekday } from "./export";

const day = (date: string, extra: Partial<DailyRow> = {}): DailyRow => ({
  date,
  visits: 0,
  signups: 0,
  contractReads: 0,
  contractChecks: 0,
  saves: 0,
  payslipReads: 0,
  payslipChecks: 0,
  aiCalls: 0,
  costUsd: 0,
  ...extra,
});

const event = (extra: Partial<UsageRow> = {}): UsageRow => ({
  id: 1,
  created_at: "2026-12-01T01:02:03.456+00:00",
  kind: "visit",
  source: "direct",
  path: "/",
  sample: null,
  outcome: null,
  ms: null,
  model: null,
  input_tokens: null,
  output_tokens: null,
  statuses: null,
  ...extra,
});

// 맨 앞의 BOM을 떼고 줄로 나눈다
const lines = (csv: string) => csv.replace(/^﻿/, "").split("\r\n");

describe("내보내기: CSV 칸", () => {
  it("빈 값은 빈 칸, 숫자와 참·거짓은 글자로 적는다", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(0)).toBe("0");
    expect(csvCell(-12.5)).toBe("-12.5");
    expect(csvCell(true)).toBe("true");
  });

  it("쉼표·따옴표·줄바꿈이 있으면 따옴표로 감싸고, 안의 따옴표는 두 번 적는다", () => {
    expect(csvCell("그냥 글자")).toBe("그냥 글자");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('그는 "네"라고 했다')).toBe('"그는 ""네""라고 했다"');
    expect(csvCell("첫 줄\n둘째 줄")).toBe('"첫 줄\n둘째 줄"');
  });

  it("엑셀이 수식으로 읽을 글자(= + - @ 탭 줄바꿈)로 시작하면 작은따옴표를 앞에 붙인다", () => {
    expect(csvCell("=HYPERLINK(\"http://x\",\"눌러요\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\",\"\"눌러요\"\")\"");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("\t=1")).toBe("'\t=1");
    // 숫자 값은 그대로 둔다 (음수도 숫자다)
    expect(csvCell(-1)).toBe("-1");
    // 중간에 있는 것은 상관없다
    expect(csvCell("a=b")).toBe("a=b");
  });
});

describe("내보내기: CSV 파일", () => {
  it("엑셀이 한글을 읽도록 BOM으로 시작하고, 줄은 CRLF로 나눈다", () => {
    const csv = toCsv([
      ["날짜", "방문"],
      ["2026-12-01", 3],
    ]);
    expect(csv).toBe("﻿날짜,방문\r\n2026-12-01,3\r\n");
  });
});

describe("내보내기: 일별 요약", () => {
  it("요일을 한국 날짜 기준으로 적는다", () => {
    expect(weekday("2026-12-01")).toBe("화");
    expect(weekday("2026-12-06")).toBe("일");
    expect(weekday("2026-12-07")).toBe("월");
  });

  it("날짜마다 한 줄, 비용은 원으로 바꿔 적는다", () => {
    const csv = dailyCsv([
      day("2026-11-30", { visits: 12, signups: 2, contractReads: 3, contractChecks: 4, saves: 1 }),
      day("2026-12-01", { visits: 5, payslipReads: 2, payslipChecks: 2, aiCalls: 7, costUsd: 0.0123 }),
    ]);
    expect(lines(csv)).toEqual([
      "날짜,요일,방문,신규 가입,계약서 읽기,계약서 점검,결과 저장,급여명세서 읽기,급여명세서 대조,AI 호출,AI 비용(원)",
      "2026-11-30,월,12,2,3,4,1,0,0,0,0",
      `2026-12-01,화,5,0,0,0,0,2,2,7,${Math.round(0.0123 * KRW_PER_USD * 10) / 10}`,
      "",
    ]);
  });
});

describe("내보내기: 원본 기록", () => {
  it("DB 칸 이름 그대로 적고, 한국 시간을 한 칸 덧붙인다", () => {
    const csv = eventsCsv([
      event({
        id: 7,
        kind: "check",
        created_at: "2026-11-30T15:00:00+00:00",
        sample: false,
        outcome: "ok",
        ms: 812,
        model: "claude-haiku-5-5",
        input_tokens: 100,
        output_tokens: 20,
        statuses: { R1: "problem", R4: "ok" },
      }),
    ]);
    expect(lines(csv)).toEqual([
      "id,created_at,created_at_kst,kind,source,path,sample,outcome,ms,model,input_tokens,output_tokens,statuses",
      '7,2026-11-30T15:00:00+00:00,2026-12-01 00:00:00,check,direct,/,false,ok,812,claude-haiku-5-5,100,20,"{""R1"":""problem"",""R4"":""ok""}"',
      "",
    ]);
  });

  it("유입 경로에 수식이 들어 있어도 엑셀이 실행하지 않게 적는다", () => {
    const csv = eventsCsv([event({ source: "=cmd|' /C calc'!A0", path: "/+x" })]);
    const cells = lines(csv)[1];
    expect(cells).toContain("'=cmd|' /C calc'!A0");
    expect(cells).toContain(",/+x,"); // 길 이름은 /로 시작해서 그대로다
  });

  it("날짜를 못 읽은 기록은 한국 시간 칸을 비운다", () => {
    const csv = eventsCsv([event({ created_at: "이상한 날짜" })]);
    expect(lines(csv)[1].startsWith("1,이상한 날짜,,visit")).toBe(true);
  });
});

describe("내보내기: 파일 이름", () => {
  it("종류, 기록 종류, 한국 날짜 기간을 적는다 (끝 날짜는 마지막 날)", () => {
    expect(
      exportFilename({
        kind: "daily",
        env: "production",
        start: new Date("2026-11-30T15:00:00Z"), // 한국 12/1 0시
        end: new Date("2026-12-07T15:00:00Z"), // 한국 12/8 0시 (포함하지 않음)
        format: "csv",
      }),
    ).toBe("paycheck-daily-production-2026-12-01_2026-12-07.csv");
    expect(
      exportFilename({
        kind: "events",
        env: "development",
        start: new Date("2026-10-31T15:00:00Z"),
        end: new Date("2026-11-30T15:00:00Z"),
        format: "json",
      }),
    ).toBe("paycheck-events-development-2026-11-01_2026-11-30.json");
  });
});
