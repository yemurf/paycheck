// 브라우저에서 부르는 API. 실패하면 화면에 그대로 보여줄 문구를 담아 던진다.
import type { ContractExtraction } from "./contract-schema";
import type { Photo } from "./image";
import type { PayslipExtraction } from "./payslip-schema";
import { usageHeaders } from "./visit-source";
import type { CheckResult } from "@/rules";
import type { PayslipCheckResult } from "@/rules/payslip";

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(input: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch {
    throw new ApiError("NETWORK", "인터넷 연결을 확인해 주세요.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.data) {
    throw new ApiError(
      body?.error?.code ?? "UNKNOWN",
      body?.error?.message ?? "분석이 늦어지고 있어요. 잠시 후 다시 눌러주세요.",
    );
  }
  return body.data as T;
}

// sample: 샘플 계약서 체험인지. 이용 통계에서 실제 점검과 나눠 세려고 보낸다.
export async function extractContract(photos: Photo[], sample: boolean): Promise<ContractExtraction> {
  const form = new FormData();
  for (const photo of photos) {
    form.append("images", photo.blob, `${photo.id}.jpg`);
  }
  return call("/api/extract", { method: "POST", headers: usageHeaders(sample), body: form });
}

export async function checkContract(
  contract: ContractExtraction,
  weeklyHours: number | null,
  minor: boolean,
  sample: boolean,
): Promise<CheckResult> {
  return call("/api/check", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...usageHeaders(sample) },
    body: JSON.stringify({ contract, weeklyHours, minor }),
  });
}

// 급여명세서 대조 (로그인 필요). 명세서를 읽고, 저장해 둔 계약서(contractId)와 견준다.
export async function extractPayslip(photos: Photo[]): Promise<PayslipExtraction> {
  const form = new FormData();
  for (const photo of photos) {
    form.append("images", photo.blob, `${photo.id}.jpg`);
  }
  return call("/api/payslip/extract", { method: "POST", headers: usageHeaders(false), body: form });
}

export async function checkPayslip(contractId: string, payslip: PayslipExtraction): Promise<PayslipCheckResult> {
  return call("/api/payslip/check", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...usageHeaders(false) },
    body: JSON.stringify({ contractId, payslip }),
  });
}
