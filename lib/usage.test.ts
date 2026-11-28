import { describe, expect, it, vi } from "vitest";

// after는 요청 처리 중에만 쓸 수 있어서 테스트에서는 막아 둔다 (toRow, requestInfo만 검사)
vi.mock("next/server", () => ({ after: () => {} }));

import { requestInfo, toRow } from "./usage";
import type { RuleResult } from "../rules";

const result = (id: RuleResult["id"], status: RuleResult["status"]): RuleResult => ({
  id,
  title: "",
  status,
  summary: "시급 9,000원",
  detail: "",
  basis: "",
});

describe("이용 기록", () => {
  it("점검 기록에는 규칙별 판정만 남고 금액·문장은 남지 않는다", () => {
    const row = toRow({ kind: "check", source: "instagram", sample: false, results: [result("R1", "problem"), result("R4", "ok")] }, "production");
    expect(row.statuses).toEqual({ R1: "problem", R4: "ok" });
    expect(JSON.stringify(row)).not.toContain("9,000");
  });

  it("AI 사용량과 환경을 같이 적는다", () => {
    const row = toRow({ kind: "extract", outcome: "ok", ms: 1200, usage: { model: "m", inputTokens: 100, outputTokens: 20 } }, "preview");
    expect(row).toMatchObject({ env: "preview", kind: "extract", outcome: "ok", ms: 1200, model: "m", input_tokens: 100, output_tokens: 20, statuses: null });
  });

  it("요청 헤더에서 유입 경로와 샘플 여부를 읽고, 이상한 값은 버린다", () => {
    const ok = new Request("https://x.test", { headers: { "x-pc-source": "kakao", "x-pc-sample": "1" } });
    expect(requestInfo(ok)).toEqual({ source: "kakao", sample: true });
    const bad = new Request("https://x.test", { headers: { "x-pc-source": "a b c" } });
    expect(requestInfo(bad)).toEqual({ source: null, sample: false });
  });
});
