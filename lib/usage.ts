// 이용 기록 (supabase/schema.sql의 usage_events). 운영자 대시보드가 이 표를 읽는다.
// 누가 했는지 알 수 있는 값(IP, 로그인 정보, 계약 내용)은 받지도 남기지도 않는다.
// 기록은 응답을 보낸 뒤에 하고, 실패해도 사용자 화면에는 영향을 주지 않는다.
import { after } from "next/server";
import type { TokenUsage } from "./claude";
import { db, dbConfigured } from "./db";
import { SAMPLE_HEADER, SOURCE_HEADER, cleanSource } from "./visit-source";
import type { RuleResult } from "../rules";

export type UsageEvent = {
  // signup: 처음 로그인(가입). lib/members.ts가 남긴다. 누구인지는 여기에 넣지 않는다
  kind: "visit" | "signup" | "extract" | "check" | "save" | "payslip_extract" | "payslip_check";
  source?: string | null;
  path?: string | null;
  sample?: boolean | null;
  outcome?: string;
  ms?: number;
  usage?: TokenUsage | null;
  results?: { id: string; status: RuleResult["status"] }[]; // 계약서 점검(R)과 명세서 대조(P) 결과 모두
};

// 브라우저가 요청에 붙여 보낸 유입 경로와 샘플 여부 (lib/api-client.ts)
export function requestInfo(request: Request): { source: string | null; sample: boolean } {
  return {
    source: cleanSource(request.headers.get(SOURCE_HEADER)),
    sample: request.headers.get(SAMPLE_HEADER) === "1",
  };
}

// 기록에 남기는 실행 환경(env). Vercel 밖(로컬)에서는 "development"라서 로컬 기록이 실제 서비스 통계와 하루 한도에 섞이지 않는다.
export const usageEnv = () => process.env.VERCEL_ENV ?? "development";

export function toRow(event: UsageEvent, env = usageEnv()) {
  return {
    env,
    kind: event.kind,
    source: event.source ?? null,
    path: event.path ?? null,
    sample: event.sample ?? null,
    outcome: event.outcome ?? null,
    ms: event.ms ?? null,
    model: event.usage?.model ?? null,
    input_tokens: event.usage?.inputTokens ?? null,
    output_tokens: event.usage?.outputTokens ?? null,
    statuses: event.results ? Object.fromEntries(event.results.map((r) => [r.id, r.status])) : null,
  };
}

export function logUsage(event: UsageEvent): void {
  if (!dbConfigured()) return;
  const row = toRow(event);
  after(async () => {
    try {
      await db("usage_events", { method: "POST", body: row, prefer: "return=minimal" });
    } catch (e) {
      console.error("usage log failed:", e instanceof Error ? e.message : e);
    }
  });
}
