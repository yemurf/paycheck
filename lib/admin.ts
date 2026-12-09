// 운영자 확인. 운영자 대시보드(/admin)와 그 API는 운영자만 볼 수 있다.
// 운영자는 환경변수 ADMIN_USER_IDS에 회원번호로 적는다. 여러 명이면 쉼표로 잇는다.
//   예: ADMIN_USER_IDS=kakao:1234567890,google:109876543210987654321
// 내 회원번호는 로그인한 상태로 /api/auth/me를 열면 나온다.
// 환경변수가 없으면 아무도 운영자가 아니다 (설정을 빠뜨렸다고 화면이 모두에게 열리면 안 된다).
import type { SessionUser } from "./session";

// "kakao:123", "google:123", "123"(카카오로 본다) 세 모양만 받는다. 그 밖의 값은 버린다.
export function adminIds(raw = process.env.ADMIN_USER_IDS): string[] {
  return (raw ?? "")
    .split(",")
    .map((v) => v.trim())
    .map((v) => (/^\d+$/.test(v) ? `kakao:${v}` : v))
    .filter((v) => /^(kakao|google):\d+$/.test(v));
}

export function isAdmin(user: SessionUser | null, raw = process.env.ADMIN_USER_IDS): boolean {
  return user != null && adminIds(raw).includes(user.id);
}
