import Anthropic from "@anthropic-ai/sdk";

// API 키는 서버 환경변수(ANTHROPIC_API_KEY)에서만 읽는다.
// PRD 7장: 30초 넘으면 1회 자동 재시도 후 중단.
export const anthropic = new Anthropic({
  timeout: 30_000,
  maxRetries: 1,
});

// OpenRouter를 쓸 때는 CLAUDE_MODEL=anthropic/claude-opus-5.5 처럼 바꾼다.
// AI를 한 번 부를 때 쓴 양. 이용 기록에 남겨 비용을 계산한다 (lib/usage.ts).
export type TokenUsage = { model: string; inputTokens: number; outputTokens: number };

export function usageOf(response: { model: string; usage: { input_tokens: number; output_tokens: number } }): TokenUsage {
  return { model: response.model, inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens };
}

export const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";

// AI 회사가 사진과 입력값을 보관하지 않게 하는 설정(ZDR, Zero Data Retention). AI를 부르는 모든 요청에 붙인다.
// 보관하지 않는 곳(Claude는 Google Vertex, Amazon Bedrock)으로만 보내고, 받을 곳이 없으면 오류가 난다. 보관하는 곳으로 대신 보내지 않는다.
// OpenRouter에만 있는 항목이라 Anthropic에 직접 연결할 때(ANTHROPIC_BASE_URL이 없을 때)는 붙이지 않는다.
// 이 설정을 바꾸면 개인정보처리방침(app/privacy) 3장·4장도 같이 고친다.
export function noRetention(): { provider?: { zdr: true } } {
  return process.env.ANTHROPIC_BASE_URL ? { provider: { zdr: true } } : {};
}
