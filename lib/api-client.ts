// 브라우저에서 부르는 API. 실패하면 화면에 그대로 보여줄 문구를 담아 던진다.
import type { ContractExtraction } from "./contract-schema";
import { fitPhotosToBudget, type Photo } from "./image";
import type { PayslipCheckResponse } from "./payslip-results";
import type { PayslipExtraction } from "./payslip-schema";
import { UPLOAD_BUDGET_BYTES } from "./upload-limits";
import { usageHeaders } from "./visit-source";
import type { CheckResult } from "@/rules";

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
  // Vercel이 요청 본문 한도(4.5MB)를 넘겨 막은 경우. 이때는 우리 서버 코드까지 오지 않아 JSON 응답이 없다
  if (res.status === 413) {
    throw new ApiError("TOO_LARGE", "사진이 너무 커서 보내지 못했어요. 장 수를 줄여서 다시 올려 주세요.");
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

// 사진을 서버로 보낼 폼. 장이 많아 합계가 크면 보내기 직전에 더 줄인다 (lib/upload-limits.ts)
async function photoForm(photos: Photo[]): Promise<FormData> {
  const blobs = await fitPhotosToBudget(photos, UPLOAD_BUDGET_BYTES);
  const form = new FormData();
  blobs.forEach((blob, i) => form.append("images", blob, `${photos[i].id}.jpg`));
  return form;
}

// sample: 샘플 계약서 체험인지. 이용 통계에서 실제 점검과 나눠 세려고 보낸다.
export async function extractContract(photos: Photo[], sample: boolean): Promise<ContractExtraction> {
  const form = await photoForm(photos);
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
  const form = await photoForm(photos);
  return call("/api/payslip/extract", { method: "POST", headers: usageHeaders(false), body: form });
}

// 로그인한 계정에 대조 결과를 자동으로 저장한다. 저장했는지는 saved에 담겨 온다(저장이 실패해도 대조 결과는 온다).
export async function checkPayslip(contractId: string, payslip: PayslipExtraction): Promise<PayslipCheckResponse> {
  return call("/api/payslip/check", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...usageHeaders(false) },
    body: JSON.stringify({ contractId, payslip }),
  });
}
