import { z } from "zod";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { logUsage } from "@/lib/usage";
import { cleanPath, cleanSource } from "@/lib/visit-source";

// 방문 한 번을 이용 기록에 남긴다 (components/VisitBeacon.tsx가 탭마다 한 번 부른다).
// 요청: { source: 유입 경로, path: 처음 들어온 페이지 }  응답: 204
// IP는 요청 수를 제한하는 데만 쓰고 기록하지 않는다.
const VisitSchema = z.object({ source: z.string().max(60), path: z.string().max(80) });

export async function POST(request: Request) {
  if (isRateLimited(`visit:${clientIp(request)}`)) return new Response(null, { status: 429 });

  const parsed = VisitSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });

  logUsage({ kind: "visit", source: cleanSource(parsed.data.source) ?? "other", path: cleanPath(parsed.data.path) });
  return new Response(null, { status: 204 });
}
