// AI에 보내는 요청마다 '보관하지 않는 곳으로만 보내라'(ZDR)는 설정이 들어 있는지 본다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkContract } from "@/rules";
import { anthropic } from "./claude";
import { addExplanations } from "./explain";
import { extractContract, type ContractFile } from "./extract";
import { MOCK_EXTRACTION } from "./mock-extraction";
import { extractPayslip } from "./payslip-extract";

// 실제로 보내지 않고, 보내려던 내용만 붙잡는다
const parse = vi.spyOn(anthropic.beta.messages, "parse");
const file: ContractFile = { mediaType: "image/jpeg", data: "" };

const CALLS: [string, () => Promise<unknown>][] = [
  ["계약서 읽기", () => extractContract([file])],
  ["급여명세서 읽기", () => extractPayslip([file])],
  ["쉬운 설명", () => addExplanations(checkContract({ contract: MOCK_EXTRACTION }).results)],
];

beforeEach(() => {
  parse.mockReset();
  parse.mockRejectedValue(new Error("보내지 않음"));
});
afterEach(() => vi.unstubAllEnvs());

describe("AI 요청의 보관 금지 설정(ZDR)", () => {
  it.each(CALLS)("OpenRouter로 보내는 %s 요청에는 있다", async (_name, call) => {
    vi.stubEnv("ANTHROPIC_BASE_URL", "https://openrouter.ai/api");
    await expect(call()).rejects.toThrow("보내지 않음");
    expect(parse.mock.calls[0][0]).toMatchObject({ provider: { zdr: true } });
  });

  it.each(CALLS)("Anthropic에 직접 보내는 %s 요청에는 없다 (모르는 항목이라 거절된다)", async (_name, call) => {
    vi.stubEnv("ANTHROPIC_BASE_URL", "");
    await expect(call()).rejects.toThrow("보내지 않음");
    expect(parse.mock.calls[0][0]).not.toHaveProperty("provider");
  });
});
