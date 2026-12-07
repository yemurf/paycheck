-- 회원 표를 만들기 전에 가입한 사람 채우기. 한 번만 실행한다 (여러 번 실행해도 두 번 세지는 않는다).
-- 먼저 schema.sql의 members 표를 만든 뒤, Supabase 대시보드 → SQL Editor에 붙여 넣고 실행한다.
--
-- 채울 수 있는 사람: 점검 결과를 한 번이라도 저장한 사람. 가입한 때는 알 수 없어서 "처음 저장한 때"로 넣는다.
-- 채울 수 없는 사람: 로그인만 하고 저장하지 않은 사람. 이 사람들은 다음에 다시 로그인하는 날 신규 가입으로 세진다.
--
-- 회원 표에 새로 들어간 사람만큼 이용 기록에 signup 줄을 넣는다. 운영자 대시보드의 "신규 가입"이 이 줄을 센다.
-- signup 줄에는 누구인지 넣지 않는다 (날짜만).
-- 저장한 결과에는 어느 환경에서 저장했는지가 없어서 모두 production으로 넣는다.
-- 개발하면서 저장해 본 계정이 있다면 그 사람도 실제 서비스의 가입으로 세진다.

with firsts as (
  select user_id, min(created_at) as first_at
  from public.check_results
  group by user_id
),
added as (
  insert into public.members (user_id, created_at)
  select user_id, first_at from firsts
  on conflict (user_id) do nothing
  returning created_at
)
insert into public.usage_events (created_at, env, kind)
select created_at, 'production', 'signup' from added;

-- 확인: 회원 수와 signup 줄 수
-- select (select count(*) from public.members) as members,
--        (select count(*) from public.usage_events where kind = 'signup') as signups;
