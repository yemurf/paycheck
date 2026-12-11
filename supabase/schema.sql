-- 페이체크 DB 스키마. Supabase 대시보드 → SQL Editor에 붙여 넣고 실행한다.
-- 로그인한 사용자의 계약서 점검 결과와 급여명세서 대조 결과를 저장한다. 사진은 저장하지 않는다.
-- 두 번 실행해도 오류가 나지 않게 쓴다. 표나 열을 더하면 코드를 배포하기 전에 여기 SQL부터 실행한다.

create table if not exists public.check_results (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,                      -- "kakao:12345" 또는 "google:12345" (lib/session.ts의 SessionUser.id)
  created_at timestamptz not null default now(),
  rules_version text not null,                -- 판정 기준 버전 (rules/version.ts)
  contract jsonb not null,                    -- 사용자가 확인한 계약 내용. 근거 문장(evidence)은 빼고 저장
  weekly_hours numeric,                       -- 스케줄 근무일 때 입력한 주 근로시간
  minor boolean not null default false,       -- 18세 미만 여부
  result jsonb not null                       -- 판정 결과 (CheckResult)
);

create index if not exists check_results_user_created
  on public.check_results (user_id, created_at desc);

-- 브라우저에서 바로 읽고 쓰지 못하게 막는다. 정책을 만들지 않으면 서버의 비밀 키로만 접근할 수 있다.
alter table public.check_results enable row level security;

-- 계약서 점검 항목의 "해결됐어요"(사장님께 말할 것). 예: {R2,R4}
-- 표를 따로 두지 않고 줄에 남겨서, 계약서를 지우면 해결 표시도 같이 사라진다.
-- 코드(lib/saved-results.ts의 listResults)가 이 열을 읽으므로, 코드를 배포하기 전에 먼저 실행한다.
alter table public.check_results add column if not exists resolved_rules text[] not null default '{}';

-- 급여명세서 대조 결과. 로그인해서 대조하면 자동으로 저장한다(lib/payslip-results.ts). 계약서 하나에 일한 달마다 한 줄.
-- 사진과 명세서에서 읽은 값(항목 이름, 지급일 등)은 저장하지 않는다. 판정 문장 안의 금액은 들어 있다.
-- 계약서(check_results)를 지우면 그 계약서로 대조한 결과도 함께 지워진다(on delete cascade).
create table if not exists public.payslip_results (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,                      -- check_results.user_id와 같은 값
  contract_id uuid not null references public.check_results(id) on delete cascade,
  created_at timestamptz not null default now(),   -- 다시 대조하면 그때로 바꾼다
  pay_month text not null check (pay_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),  -- 일한 달 "2026-11"
  rules_version text not null,                -- 대조 기준 버전 (PAYSLIP_RULES_VERSION)
  shortfall integer not null default 0,       -- 덜 받은 금액 합계(원)
  notice text,                                -- 금액을 대조하지 못한 계약일 때의 안내
  results jsonb not null,                     -- 항목별 판정 결과 PayslipRuleResult[] (problem → check → ok 순). AI 설명은 빼고 저장
  resolved_rules text[] not null default '{}',     -- "해결됐어요"를 누른 항목. 예: {P3}
  unique (user_id, contract_id, pay_month)    -- 같은 달을 다시 대조하면 덮어쓴다
);

create index if not exists payslip_results_user_created
  on public.payslip_results (user_id, created_at desc);

alter table public.payslip_results enable row level security;

-- 이용 기록. 운영자 대시보드(방문·점검 횟수, 유입 경로, AI 사용량, 자주 걸리는 조항)에 쓴다.
-- 누가 했는지는 남기지 않는다: IP, 로그인 정보, 계약 내용, 사진 없음.
create table if not exists public.usage_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  env text not null,                          -- production | preview | development. 통계는 production만 센다
  kind text not null,                         -- visit(방문) | signup(처음 로그인) | extract(계약서 읽기) | check(점검) | save(저장) | payslip_extract(명세서 읽기) | payslip_check(명세서 대조)
  source text,                                -- 유입 경로. utm_source 값이나 들어오기 전 사이트 주소, 없으면 direct
  path text,                                  -- visit: 처음 들어온 페이지 주소
  sample boolean,                             -- 샘플 계약서 체험이면 true
  outcome text,                               -- ok 또는 오류 코드 (NOT_CONTRACT, TIMEOUT 등)
  ms integer,                                 -- 응답까지 걸린 시간
  model text,                                 -- AI를 불렀다면 모델 이름
  input_tokens integer,                       -- AI 사용량 (비용 계산용)
  output_tokens integer,
  statuses jsonb                              -- check, payslip_check: 규칙별 판정. 예: {"R1":"problem","R4":"ok"}
);

create index if not exists usage_events_created
  on public.usage_events (created_at desc);

alter table public.usage_events enable row level security;

-- 회원. 처음 로그인한 사람인지 가리는 데만 쓴다 (lib/members.ts).
-- 처음 로그인하면 여기에 한 줄 넣고, 이용 기록에 signup을 한 줄 남긴다. 운영자 대시보드의 "신규 가입"은 그 signup 줄을 센다.
-- 회원번호와 가입한 때만 둔다. 닉네임은 넣지 않는다. 탈퇴하면 지운다.
-- 이 표가 없어도 로그인은 되지만 신규 가입이 세지지 않으니, 배포하기 전에 먼저 만든다.
create table if not exists public.members (
  user_id text primary key,                   -- "kakao:12345" 또는 "google:12345" (lib/session.ts의 SessionUser.id)
  created_at timestamptz not null default now()
);

alter table public.members enable row level security;
