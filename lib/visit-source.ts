// 유입 경로: 사용자가 어디서 들어왔는지. 탭에 한 번 정해 두고 이후 요청에 붙여 보낸다.
// 브라우저와 서버가 같이 쓰는 파일이라 여기에는 서버 전용 코드를 두지 않는다.
export const SOURCE_HEADER = "x-pc-source";
export const SAMPLE_HEADER = "x-pc-sample";
const KEY = "pc_source";

// 소문자·숫자·점·밑줄·하이픈 40자까지만 받는다. 그 밖의 값은 버린다.
export function cleanSource(value: string | null | undefined): string | null {
  const v = value?.trim().toLowerCase();
  return v && /^[a-z0-9._-]{1,40}$/.test(v) ? v : null;
}

// 처음 들어온 페이지 주소. 쿼리는 빼고, 예상 밖 모양이면 버린다.
export function cleanPath(value: string | null | undefined): string | null {
  return value && /^\/[a-z0-9/_-]{0,60}$/.test(value) ? value : null;
}

// 1) 링크에 붙인 utm_source(예: ?utm_source=instagram)  2) 들어오기 전 사이트 주소  3) 둘 다 없으면 direct
export function detectSource(search: string, referrer: string, host: string): string {
  const tagged = cleanSource(new URLSearchParams(search).get("utm_source"));
  if (tagged) return tagged;
  try {
    const from = new URL(referrer).hostname.replace(/^www\./, "");
    if (from && from !== host.replace(/^www\./, "")) return cleanSource(from) ?? "other";
  } catch {
    // 들어오기 전 사이트 정보가 없다
  }
  return "direct";
}

// 이 탭에 정해 둔 유입 경로. 아직 없거나 저장소를 못 쓰면 null.
export function readSource(): string | null {
  try {
    return cleanSource(window.sessionStorage.getItem(KEY));
  } catch {
    return null;
  }
}

// 탭에서 처음 한 번만 유입 경로를 정한다. 이미 정했거나 저장소를 못 쓰면 null (방문을 또 세지 않게).
export function claimSource(): string | null {
  try {
    if (window.sessionStorage.getItem(KEY)) return null;
    const source = detectSource(window.location.search, document.referrer, window.location.hostname);
    window.sessionStorage.setItem(KEY, source);
    return source;
  } catch {
    return null;
  }
}

// API 요청에 붙이는 헤더
export function usageHeaders(sample: boolean): Record<string, string> {
  const source = readSource();
  return { ...(source && { [SOURCE_HEADER]: source }), ...(sample && { [SAMPLE_HEADER]: "1" }) };
}
