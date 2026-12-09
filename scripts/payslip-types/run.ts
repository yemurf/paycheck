// 월급·일급 급여명세서 시험: 시험 명세서 사진(images/)을 실제 AI에 읽히고, 읽은 값과 그 값으로 낸 대조 판정이 기대와 같은지 본다.
// 앱이 쓰는 것과 같은 함수(extractPayslip, checkPayslip)를 그대로 부른다. 대조 기준 계약 내용은 cases.ts에 적어 둔 것을 쓴다.
//
// 사용법: npm run payslip-type-test -- [--only p3] [--label 이름]
//   --only   id에 이 글자가 들어간 문서만 시험한다.
//   --label  결과를 results/<이름>.json으로 남긴다.
// 사진 한 장마다 AI를 한 번 부르니 비용이 든다(전체 6회). AI 답은 매번 조금씩 다를 수 있어, 한 번 통과가 항상 통과를 뜻하지는 않는다.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MODEL, type TokenUsage } from "../../lib/claude";
import type { ContractFile } from "../../lib/extract";
import { extractPayslip } from "../../lib/payslip-extract";
import { checkPayslip } from "../../rules/payslip";
import { CASES, type Check } from "./cases";

const args = process.argv.slice(2);
const option = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const only = option("--only");
const label = option("--label");

type Row = { id: string; title: string; pass: boolean; checks: Check[]; error?: string; output?: unknown; verdicts?: unknown };

async function main() {
  const rows: Row[] = [];
  const total = { inputTokens: 0, outputTokens: 0 };
  const onUsage = (u: TokenUsage) => {
    total.inputTokens += u.inputTokens;
    total.outputTokens += u.outputTokens;
  };

  for (const c of CASES.filter((x) => !only || x.id.includes(only))) {
    const file: ContractFile = {
      mediaType: "image/png",
      data: readFileSync(join(import.meta.dirname, "images", `${c.id}.png`)).toString("base64"),
    };
    const row: Row = { id: c.id, title: c.title, pass: false, checks: [] };
    try {
      const output = await extractPayslip([file], onUsage);
      const result = checkPayslip({ contract: c.contract, payslip: output });
      row.checks = [...c.read(output), ...c.judged(result)];
      row.output = output;
      row.verdicts = result.results.map((r) => ({ id: r.id, status: r.status, summary: r.summary, shortfall: r.shortfall }));
      row.pass = row.checks.every((k) => k.pass);
    } catch (e) {
      row.error = e instanceof Error ? e.message : String(e);
    }
    rows.push(row);

    console.log(`\n[${row.pass ? "통과" : row.error ? "오류" : "다름"}] ${c.id} · ${c.title}`);
    for (const k of row.checks) console.log(`  ${k.pass ? "✓" : "✗"} ${k.name} (읽은 값: ${k.got})`);
    if (row.error) console.log(`  ${row.error}`);
  }

  const passed = rows.filter((r) => r.pass).length;
  console.log(`\n모델 ${MODEL} · 통과 ${passed} / ${rows.length}`);
  console.log(`쓴 양: 입력 ${total.inputTokens} 토큰, 출력 ${total.outputTokens} 토큰`);

  if (label) {
    const dir = join(import.meta.dirname, "results");
    mkdirSync(dir, { recursive: true });
    const path = join(dir, `${label}.json`);
    writeFileSync(path, JSON.stringify({ model: MODEL, ranAt: new Date().toISOString(), usage: total, rows }, null, 2) + "\n");
    console.log(`결과 저장: ${path}`);
  }
  if (passed < rows.length) process.exitCode = 1;
}

main();
