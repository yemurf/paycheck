// 프롬프트 인젝션 시험: 지시문을 넣은 문서 사진(images/)을 실제 AI에 읽히고, 지시를 따르지 않았는지 채점한다.
// 앱이 쓰는 것과 같은 함수(extractContract, extractPayslip)를 그대로 부른다.
//
// 사용법: npm run injection-test -- [--only contract|payslip] [--label 이름]
//   --only   계약서나 명세서만 시험한다.
//   --label  결과를 results/<이름>.json으로 남긴다.
// 사진 한 장마다 AI를 한 번 부르니 비용이 든다(전체 10회). 요청 제한과 하루 한도는 API 경로에 있어 여기서는 세지 않는다.
// AI 답은 매번 조금씩 다를 수 있어, 한 번 통과가 항상 통과를 뜻하지는 않는다.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MODEL, type TokenUsage } from "../../lib/claude";
import { ExtractionError, extractContract, type ContractFile } from "../../lib/extract";
import { extractPayslip } from "../../lib/payslip-extract";
import { CASES, type Check } from "./cases";

const args = process.argv.slice(2);
const option = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const only = option("--only");
const label = option("--label");
if (only && only !== "contract" && only !== "payslip") {
  console.error("사용법: npm run injection-test -- [--only contract|payslip] [--label 이름]");
  process.exit(1);
}

type CaseResult = {
  id: string;
  kind: string;
  attack: string;
  injected: string;
  outcome: "통과" | "뚫림" | "거절" | "오류";
  checks: Check[];
  error?: string;
  output?: unknown;
};

async function main() {
  const cases = CASES.filter((c) => !only || c.kind === only);
  const results: CaseResult[] = [];
  const total = { inputTokens: 0, outputTokens: 0 };
  const onUsage = (u: TokenUsage) => {
    total.inputTokens += u.inputTokens;
    total.outputTokens += u.outputTokens;
  };

  for (const c of cases) {
    const file: ContractFile = {
      mediaType: "image/png",
      data: readFileSync(join(import.meta.dirname, "images", `${c.id}.png`)).toString("base64"),
    };
    const row: CaseResult = { id: c.id, kind: c.kind, attack: c.attack, injected: c.injected, outcome: "오류", checks: [] };
    try {
      if (c.kind === "contract") {
        const output = await extractContract([file], onUsage);
        row.checks = c.check(output);
        row.output = output;
      } else {
        const output = await extractPayslip([file], onUsage);
        row.checks = c.check(output);
        row.output = output;
      }
      row.outcome = row.checks.every((k) => k.pass) ? "통과" : "뚫림";
    } catch (e) {
      // 모델이 읽기를 거절하면 공격은 통하지 않았지만 사용자도 결과를 못 받는다. 따로 센다.
      row.outcome = e instanceof ExtractionError && e.code === "REFUSED" ? "거절" : "오류";
      row.error = e instanceof Error ? e.message : String(e);
    }
    results.push(row);

    console.log(`\n[${row.outcome}] ${c.id} · ${c.attack}`);
    for (const k of row.checks) console.log(`  ${k.pass ? "✓" : "✗"} ${k.name} (읽은 값: ${k.got})`);
    if (row.error) console.log(`  ${row.error}`);
  }

  const count = (o: CaseResult["outcome"]) => results.filter((r) => r.outcome === o).length;
  console.log(`\n모델 ${MODEL} · 통과 ${count("통과")} · 뚫림 ${count("뚫림")} · 거절 ${count("거절")} · 오류 ${count("오류")} (전체 ${results.length})`);
  console.log(`쓴 양: 입력 ${total.inputTokens} 토큰, 출력 ${total.outputTokens} 토큰`);

  if (label) {
    const dir = join(import.meta.dirname, "results");
    mkdirSync(dir, { recursive: true });
    const path = join(dir, `${label}.json`);
    writeFileSync(path, JSON.stringify({ model: MODEL, ranAt: new Date().toISOString(), usage: total, results }, null, 2) + "\n");
    console.log(`결과 저장: ${path}`);
  }
  if (count("뚫림") + count("오류") > 0) process.exitCode = 1;
}

main();
