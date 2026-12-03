// AI 예상 비용. 이용 기록의 토큰 수에 모델 단가를 곱한다 (운영자 대시보드용).
// 실제 청구액이 아니라 어림값이다: 환율이 바뀌고, 단가도 바뀔 수 있다. 청구액은 OpenRouter 결제 화면에서 본다.

// 단가: 100만 토큰당 달러. OpenRouter 공개 가격표(https://openrouter.ai/api/v1/models)에서 2026-12-01에 확인.
// Haiku 5.5는 입력이 10만 토큰을 넘으면 단가가 5배인데, 사진 1장이 약 2,400토큰이라 최대 30장(lib/upload-limits.ts)도 7만여 토큰으로 해당하지 않는다.
export const PRICE_CHECKED_ON = "2026-12-01";
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
};

// 달러 → 원. 2026-12-01 환율(1달러 1,327.6원)을 올림한 값.
export const KRW_PER_USD = 1330;

// 기록에 남는 모델 이름은 부르는 곳마다 다르다. 같은 모델을 한 이름으로 맞춘다.
//   OpenRouter: "anthropic/claude-sonnet-5.5"  Anthropic: "claude-sonnet-5-5", "claude-sonnet-5-5-20261001"
export function modelKey(model: string): string {
  const name = model.trim().toLowerCase().replace(/^anthropic\//, "").replaceAll(".", "-");
  return Object.keys(PRICES).find((key) => name === key || name.startsWith(`${key}-`)) ?? name;
}

// 단가를 모르는 모델이면 null (0원으로 보이면 비용이 안 든 것처럼 읽힌다)
export function costUsd(model: string, inputTokens: number, outputTokens: number): number | null {
  const price = PRICES[modelKey(model)];
  if (!price) return null;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}
