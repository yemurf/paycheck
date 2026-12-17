import { describe, expect, it } from "vitest";
import { ASK, correctionRequest, REQUEST_BREAK_NOT_WAIVED, REQUEST_BREAK_UNSTATED } from "../../rules/correction-requests";
import { PAYSLIP_ASK, PAYSLIP_FIX } from "../../rules/payslip/requests";
import { checkContract } from "../../rules";
import type { RuleResult } from "../../rules/types";
import { MOCK_EXTRACTION } from "../../lib/mock-extraction";
import { openIssues, storeNames, type Issue } from "./collect";
import {
  BREAK_ITEM,
  COPY_CLOSING,
  COPY_GREETING,
  copyAll,
  copyButtonLabel,
  joinRequests,
  NO_REQUESTS,
  skippedNote,
  stripGreeting,
} from "./copy-all";

// 지금 코드가 만들 수 있는 사장님께 보낼 문장 모두 (계약서 점검, 급여명세서 대조)
const rule = (id: string, extra: Partial<RuleResult> = {}) =>
  ({ id, status: "problem", title: "", summary: "", detail: "", basis: "", ...extra }) as RuleResult;
const ALL_REQUESTS: string[] = [
  ...["R1", "R2", "R3", "R4", "R7"].flatMap((id) => [
    correctionRequest(rule(id), "hourly"),
    correctionRequest(rule(id), "monthly"),
    correctionRequest(rule(id), "daily"),
  ]),
  correctionRequest(rule("R5", { status: "check", missing: ["휴게시간", "휴일(주휴일)"] })),
  REQUEST_BREAK_NOT_WAIVED,
  REQUEST_BREAK_UNSTATED,
  ...["시급", "월급", "일급"].flatMap((label) => [
    ASK.wageMakeup(label),
    ASK.raisePlanned(label, 2027),
    ASK.raiseNow(label),
    ASK.probationWage(label),
    ASK.holidayPayIncluded(label),
    PAYSLIP_FIX.belowMinWage(label, true, 48_000),
    PAYSLIP_FIX.belowMinWage(label, false, undefined),
    PAYSLIP_FIX.belowContract(label, 12_000),
    PAYSLIP_FIX.belowContract(label, undefined),
    PAYSLIP_ASK.probationCut(label),
    PAYSLIP_ASK.wageMakeup(label),
  ]),
  ASK.holidayPay(),
  PAYSLIP_FIX.basePayShort("hourly", 30_000),
  PAYSLIP_FIX.basePayShort("daily", 30_000),
  PAYSLIP_FIX.holidayPayShort(20_000),
  PAYSLIP_FIX.holidayPayMissing(40_000),
  PAYSLIP_ASK.fullMonth(),
  PAYSLIP_ASK.hourlyNotDaily(),
  PAYSLIP_ASK.holidayPayNotListed(),
  PAYSLIP_ASK.holidayPayWeeks(),
  PAYSLIP_ASK.holidayPayZeroWeek(),
  PAYSLIP_ASK.holidayPayLess(),
  PAYSLIP_ASK.holidayPaySeparate(),
  PAYSLIP_ASK.hoursShort("근무시간"),
  PAYSLIP_ASK.hoursShort("근무일수"),
  PAYSLIP_ASK.totalsMismatch(),
  PAYSLIP_ASK.taxMethod(),
  PAYSLIP_ASK.otherDeduction(),
  PAYSLIP_ASK.missingItems(["지급일", "공제 내역(뗀 돈)"]),
].filter((r): r is string => !!r);

let n = 0;
function issue(over: Partial<Issue> = {}): Issue {
  n++;
  return {
    key: `doc-${n}`,
    kind: "contract",
    docId: "cafe",
    contractId: "cafe",
    ruleId: "R1",
    status: "problem",
    title: `제목 ${n}`,
    summary: `요약 ${n}`,
    source: "근로계약서",
    resolved: false,
    request: `사장님, 문장 ${n}이 있어서요. 확인해 주실 수 있을까요? 감사합니다!`,
    ...over,
  };
}
const payslipIssue = (payMonth: string, month: string, over: Partial<Issue> = {}) =>
  issue({ kind: "payslip", docId: `p-${payMonth}`, ruleId: "P1", source: `${month} 급여명세서`, month, payMonth, ...over });
const names = new Map([
  ["cafe", "카페 봄날"],
  ["store", "편의점 한빛점"],
]);

describe("문장 틀", () => {
  it("모든 문장이 '사장님, '으로 시작하고 ' 감사합니다!'로 끝난다 (그래야 이어 붙일 때 인사를 뗄 수 있다)", () => {
    expect(ALL_REQUESTS.length).toBeGreaterThan(50);
    for (const r of ALL_REQUESTS) {
      expect(r.startsWith("사장님, ")).toBe(true);
      expect(r.endsWith(" 감사합니다!")).toBe(true);
    }
  });

  it("인사를 뗀 본문은 원래 문장의 가운데와 글자까지 같다", () => {
    for (const r of ALL_REQUESTS) {
      const body = stripGreeting(r);
      expect(`사장님, ${body} 감사합니다!`).toBe(r);
      expect(body).not.toMatch(/^사장님|감사합니다!$/);
    }
  });

  it("그 모양이 아닌 문장은 떼지 않는다", () => {
    expect(stripGreeting("안녕하세요. 확인 부탁드려요.")).toBe("안녕하세요. 확인 부탁드려요.");
    // 떼고 나면 본문이 비는 문장도 그대로 둔다
    expect(stripGreeting("사장님, ")).toBe("사장님, ");
  });
});

describe("문장 이어 붙이기", () => {
  it("문장이 없으면 빈 글, 하나면 그 문장 그대로다 (상세에서 복사한 글과 같다)", () => {
    expect(joinRequests([])).toBe("");
    expect(joinRequests([{ request: undefined }])).toBe("");
    expect(joinRequests([{ request: ALL_REQUESTS[0] }])).toBe(ALL_REQUESTS[0]);
    // 급여명세서 한 달 치 하나도 달 표시 없이 그대로
    expect(joinRequests([{ request: ALL_REQUESTS[1], month: "11월", payMonth: "2026-11" }])).toBe(ALL_REQUESTS[1]);
  });

  it("둘 이상이면 첫인사 한 번, 번호 붙인 본문, 끝인사 한 번이다", () => {
    const requests = ALL_REQUESTS.slice(0, 3);
    const text = joinRequests(requests.map((request) => ({ request })));
    expect(text).toBe(
      [COPY_GREETING, ...requests.map((r, i) => `${i + 1}. ${stripGreeting(r)}`), COPY_CLOSING].join("\n\n"),
    );
    expect(text.match(/사장님, /g)).toHaveLength(1);
    expect(text.match(/감사합니다!/g)).toHaveLength(1);
  });

  it("실제 문장을 모두 이어 붙여도 본문이 글자까지 그대로 들어 있다", () => {
    const text = joinRequests(ALL_REQUESTS.map((request) => ({ request })));
    const unique = [...new Set(ALL_REQUESTS)];
    unique.forEach((r, i) => expect(text).toContain(`${i + 1}. ${stripGreeting(r)}`));
    expect(text).not.toMatch(/undefined|null|NaN/);
    expect(text).not.toMatch(/\n{3,}/);
    expect(text).toBe(text.trim());
  });

  it("글자가 같은 문장은 먼저 나온 자리에 한 번만 넣는다", () => {
    const text = joinRequests([{ request: ASK.holidayPay() }, { request: ASK.wageMakeup("시급") }, { request: ASK.holidayPay() }]);
    expect(text.split(stripGreeting(ASK.holidayPay()))).toHaveLength(2);
    expect(text).toContain(`1. ${stripGreeting(ASK.holidayPay())}`);
    expect(text).toContain(`2. ${stripGreeting(ASK.wageMakeup("시급"))}`);
    expect(text).not.toContain("3. ");
  });

  it("급여명세서가 한 달 치면 달 표시가 없다", () => {
    const text = joinRequests([
      { request: ASK.holidayPay() },
      { request: PAYSLIP_ASK.taxMethod(), month: "11월", payMonth: "2026-11" },
    ]);
    expect(text).not.toContain("급여)");
  });

  it("두 달 치가 섞이면 급여명세서 문장 앞에만 달을 붙이고, 같은 문장은 달을 모아 날짜 순서로 적는다", () => {
    const text = joinRequests([
      { request: PAYSLIP_FIX.belowMinWage("시급", false, 52_000), month: "12월", payMonth: "2026-12" },
      { request: PAYSLIP_FIX.belowMinWage("시급", false, 48_000), month: "11월", payMonth: "2026-11" },
      { request: ASK.holidayPay() },
      { request: PAYSLIP_ASK.taxMethod(), month: "12월", payMonth: "2026-12" },
      { request: PAYSLIP_ASK.taxMethod(), month: "11월", payMonth: "2026-11" },
    ]);
    expect(text).toContain(`1. (12월 급여) ${stripGreeting(PAYSLIP_FIX.belowMinWage("시급", false, 52_000))}`);
    expect(text).toContain(`2. (11월 급여) ${stripGreeting(PAYSLIP_FIX.belowMinWage("시급", false, 48_000))}`);
    expect(text).toContain(`3. ${stripGreeting(ASK.holidayPay())}`);
    expect(text).toContain(`4. (11월·12월 급여) ${stripGreeting(PAYSLIP_ASK.taxMethod())}`);
  });

  it("연도가 붙은 달 이름도 날짜 순서로 적는다", () => {
    const text = joinRequests([
      { request: PAYSLIP_ASK.taxMethod(), month: "2026년 11월", payMonth: "2026-11" },
      { request: PAYSLIP_ASK.taxMethod(), month: "2025년 11월", payMonth: "2025-11" },
      { request: ASK.holidayPay() },
    ]);
    expect(text).toContain("1. (2025년 11월·2026년 11월 급여) ");
  });
});

describe("가게마다 나눠 글 만들기", () => {
  it("항목이 없으면 버튼이 없다", () => {
    expect(copyAll([], names)).toEqual({ groups: [], skipped: 0, named: false });
  });

  it("항목이 하나면 그 문장 그대로, 버튼은 '전체 문장 복사하기'", () => {
    const one = issue();
    const result = copyAll([one], names);
    expect(result.groups).toEqual([{ contractId: "cafe", store: "카페 봄날", text: one.request, count: 1 }]);
    expect(copyButtonLabel(result.groups[0], result.named)).toBe("전체 문장 복사하기");
  });

  it("해결한 항목이 섞여 있어도 (openIssues로 거른 목록이면) 그 항목 문장이 없다", () => {
    const solved = issue({ resolved: true, request: "사장님, 해결한 문장이에요. 감사합니다!" });
    const open = [issue(), solved, issue()];
    const { groups } = copyAll(openIssues(open), names);
    expect(groups[0].text).not.toContain("해결한 문장");
    expect(groups[0].count).toBe(2);
  });

  it("문장이 없는 항목은 글에서 빠지고 빠진 개수를 센다", () => {
    const result = copyAll([issue(), issue({ request: undefined }), issue(), payslipIssue("2026-11", "11월", { request: undefined })], names);
    expect(result.skipped).toBe(2);
    expect(result.groups[0].count).toBe(2);
    expect(skippedNote(result.skipped)).toBe("보낼 문장이 없는 항목 2개는 빠져 있어요.");
  });

  it("문장이 있는 항목이 하나도 없으면 버튼이 없고 안내만 남는다", () => {
    const result = copyAll([issue({ request: undefined }), issue({ request: undefined })], names);
    expect(result.groups).toEqual([]);
    expect(result.skipped).toBe(2);
    expect(NO_REQUESTS).toBe("보낼 문장이 있는 항목이 없어요.");
  });

  it("여러 가게면 가게마다 글이 따로고, 한 글에 다른 가게 문장이 없다. 목록에 먼저 나온 가게부터", () => {
    const store1 = issue({ contractId: "store", docId: "store", request: "사장님, 편의점 문장이에요. 감사합니다!" });
    const cafe1 = issue({ request: "사장님, 카페 문장 하나예요. 감사합니다!" });
    const store2 = issue({ contractId: "store", docId: "store", request: "사장님, 편의점 두 번째예요. 감사합니다!" });
    const cafe2 = payslipIssue("2026-11", "11월", { request: "사장님, 카페 명세서 문장이에요. 감사합니다!" });
    const result = copyAll([store1, cafe1, store2, cafe2], names);
    expect(result.named).toBe(true);
    expect(result.groups.map((g) => g.store)).toEqual(["편의점 한빛점", "카페 봄날"]);
    expect(result.groups[0].text).toContain("편의점 문장");
    expect(result.groups[0].text).toContain("편의점 두 번째");
    expect(result.groups[0].text).not.toContain("카페");
    expect(result.groups[1].text).not.toContain("편의점");
    expect(result.groups.map((g) => copyButtonLabel(g, result.named))).toEqual([
      "편의점 한빛점 문장 복사하기",
      "카페 봄날 문장 복사하기",
    ]);
  });

  it("두 가게 가운데 한 곳만 문장이 있어도 버튼에 가게 이름을 붙인다 (보이는 목록에 두 가게가 섞여 있어서)", () => {
    const result = copyAll([issue(), issue({ contractId: "store", request: undefined })], names);
    expect(result.groups).toHaveLength(1);
    expect(result.skipped).toBe(1);
    expect(copyButtonLabel(result.groups[0], result.named)).toBe("카페 봄날 문장 복사하기");
  });

  it("가게 이름은 storeNames 그대로다 (같은 이름의 계약서 둘, 이름 없는 계약서)", () => {
    const contracts = [
      { id: "a", createdAt: "2026-11-06T01:00:00Z", workplace: "카페 봄날" },
      { id: "b", createdAt: "2026-12-01T01:00:00Z", workplace: "카페 봄날" },
      { id: "c", createdAt: "2026-11-06T01:00:00Z", workplace: null },
    ];
    const result = copyAll(
      [issue({ contractId: "a" }), issue({ contractId: "b" }), issue({ contractId: "c" })],
      storeNames(contracts),
    );
    expect(result.groups.map((g) => copyButtonLabel(g, result.named))).toEqual([
      "카페 봄날 · 11월 6일 문장 복사하기",
      "카페 봄날 · 12월 1일 문장 복사하기",
      "11월 6일 저장한 계약서 문장 복사하기",
    ]);
  });

  it("거르기 칩으로 급여명세서 항목만 넘기면 계약서 문장이 없다", () => {
    const all = [issue({ request: "사장님, 계약서 문장이에요. 감사합니다!" }), payslipIssue("2026-11", "11월")];
    const { groups } = copyAll(
      all.filter((i) => i.kind === "payslip"),
      names,
    );
    expect(groups[0].text).not.toContain("계약서 문장");
    expect(groups[0].count).toBe(1);
  });
});

describe("휴게시간 문장 겹침", () => {
  const r5Issue = (missing: string[]) =>
    issue({ ruleId: "R5", status: "check", request: correctionRequest(rule("R5", { status: "check", missing })), missing });
  const breakIssue = () => issue({ ruleId: "R4", status: "check", request: REQUEST_BREAK_UNSTATED });

  it("휴게시간이 안 적힌 계약서는 R4가 휴게시간 카드 문장을, R5가 빠진 항목에 BREAK_ITEM을 낸다", () => {
    const contract = { ...MOCK_EXTRACTION, schedule: MOCK_EXTRACTION.schedule.map((e) => ({ ...e, break_minutes: null })) };
    const { results } = checkContract({ contract, today: new Date("2026-12-18") });
    expect(results.find((r) => r.id === "R4")?.request).toBe(REQUEST_BREAK_UNSTATED);
    expect(results.find((r) => r.id === "R5")?.missing).toContain(BREAK_ITEM);
  });

  it("휴게시간만 빠졌으면 한 글에서 R5 문장이 빠진다", () => {
    const result = copyAll([breakIssue(), r5Issue([BREAK_ITEM]), issue()], names);
    expect(result.groups[0].text).not.toContain("항목이 빠져");
    expect(result.groups[0].text).toContain(stripGreeting(REQUEST_BREAK_UNSTATED));
    expect(result.groups[0].count).toBe(2);
    expect(result.skipped).toBe(0);
  });

  it("휴게시간과 다른 항목이 같이 빠졌으면 R5 문장에서 휴게시간만 뺀다", () => {
    const result = copyAll([breakIssue(), r5Issue([BREAK_ITEM, "휴일(주휴일)", "근무 장소"])], names);
    expect(result.groups[0].text).toContain("근로계약서에 휴일(주휴일), 근무 장소 항목이 빠져");
    expect(result.groups[0].text).not.toContain(`${BREAK_ITEM},`);
    expect(result.groups[0].count).toBe(2);
  });

  it("휴게시간 카드 문장이 없거나, 다른 가게의 것이면 R5 문장을 그대로 둔다", () => {
    const r5 = r5Issue([BREAK_ITEM, "휴일(주휴일)"]);
    expect(copyAll([r5, issue()], names).groups[0].text).toContain(stripGreeting(r5.request!));
    const other = issue({ contractId: "store", ruleId: "R4", status: "check", request: REQUEST_BREAK_UNSTATED });
    expect(copyAll([r5, other], names).groups[0].text).toBe(r5.request);
  });

  it("카드·상세에서 쓰는 항목은 바꾸지 않는다", () => {
    const r5 = r5Issue([BREAK_ITEM]);
    const before = { ...r5 };
    copyAll([breakIssue(), r5], names);
    expect(r5).toEqual(before);
  });
});
