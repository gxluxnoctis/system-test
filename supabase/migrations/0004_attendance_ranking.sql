-- 구글 시트 연동 제거 + 출석 하루를 오전 9시에 시작 + 오늘의 출석 순위
-- SQL Editor에서 한 번 실행한다. 시트 연동을 설치한 적이 없어도 된다.

begin;

-- 시트 연동 제거. 연동 암호도 함께 사라져 시트에서 더는 접속할 수 없다.
drop function if exists public.sheet_set(text, uuid, text, integer, integer);
drop function if exists public.sheet_export(text);
drop function if exists public.check_sheet_token(text);
drop function if exists public.create_sheet_token();
drop table if exists public.sheet_tokens;

-- 출석 날짜. 한국 시간 오전 9시에 새 하루가 시작되므로 8시 59분까지는 전날 출석이다.
create function public.attendance_day(p_at timestamptz) returns date
language sql immutable set search_path = '' as $$
  select ((p_at at time zone 'Asia/Seoul') - interval '9 hours')::date;
$$;

-- 출석체크 (오전 9시 기준 하루 한 번)
create or replace function public.check_in() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user   uuid := auth.uid();
  v_today  date := public.attendance_day(now());
  v_reward integer;
  v_total  integer;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  select attendance_reward into v_reward from public.settings;

  -- created_at 은 순위에 쓰므로 실제로 기록되는 순간의 시각을 넣는다
  insert into public.attendances (user_id, attended_on, points, created_at)
  values (v_user, v_today, v_reward, clock_timestamp())
  on conflict do nothing;
  if not found then raise exception 'ALREADY_CHECKED_IN'; end if;

  update public.profiles set attendance_points = attendance_points + v_reward
  where id = v_user returning total_points into v_total;
  insert into public.point_logs (user_id, kind, amount) values (v_user, 'attendance', v_reward);

  return jsonb_build_object('attended_on', v_today, 'points', v_reward, 'total_points', v_total);
end $$;

-- 오늘 출석한 순서. 다른 유저의 정보는 닉네임과 출석 시각만 내보낸다.
create function public.attendance_ranking()
returns table (place bigint, nickname text, attended_at timestamptz, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select row_number() over (order by a.created_at, a.user_id), p.nickname, a.created_at, p.id = auth.uid()
  from public.attendances a join public.profiles p on p.id = a.user_id
  where a.attended_on = public.attendance_day(now())
  order by 1;
$$;

revoke execute on function public.attendance_day(timestamptz), public.attendance_ranking()
  from public, anon, authenticated;
grant execute on function public.attendance_ranking() to authenticated;

commit;
