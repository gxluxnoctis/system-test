-- 개발용: 로그인한 유저가 스스로 1,000포인트를 받는 함수.
-- 누구나 호출할 수 있으므로 공개 전에 반드시 지운다:
--   drop function public.grant_test_points();
create or replace function public.grant_test_points() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  return jsonb_build_object(
    'points', 1000,
    'total_points', public.grant_bonus_points(auth.uid(), 1000, '테스트 지급')
  );
end $$;
revoke execute on function public.grant_test_points() from public, anon;
grant execute on function public.grant_test_points() to authenticated;
