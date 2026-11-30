// 금액 입력 칸에 세 자리마다 쉼표를 넣는다 (예: 165000 → 165,000).
// 숫자가 아닌 글자는 버리고, 앞의 0도 뗀다("05" → "5").
export function formatMoneyText(raw: string): string {
  const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

// 쉼표를 넣은 뒤 커서를 둘 자리. 커서 앞에 있던 숫자 개수를 그대로 지킨다.
// 그러지 않으면 가운데 숫자를 고칠 때마다 커서가 맨 뒤로 튄다.
export function moneyCaret(raw: string, caret: number): number {
  const formatted = formatMoneyText(raw);
  const digits = raw.replace(/\D/g, "");
  const dropped = digits.length - formatted.replaceAll(",", "").length; // 떼어 낸 앞의 0 개수
  const digitsBefore = raw.slice(0, caret).replace(/\D/g, "").length - dropped;
  if (digitsBefore <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (formatted[i] !== "," && ++seen === digitsBefore) return i + 1;
  }
  return formatted.length;
}
