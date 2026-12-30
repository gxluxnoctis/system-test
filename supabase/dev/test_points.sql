-- 상점의 무료 포인트 [받기] 버튼: 로그인한 유저가 스스로 1,000포인트를 받는다.
-- 횟수 제한이 없다. 그만 주려면 아래를 실행하고 ShopPage.jsx의 버튼을 뺀다:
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
