-- 관리자 페이지: 상품 삭제
-- 0002_admin.sql 다음에 SQL Editor에서 한 번 실행한다.
--
-- 상점과 뽑기에서만 내린다. 이미 얻은 유저의 인벤토리와 포인트 기록에는 남는다.
-- 되돌리기: update public.items set is_active = true where name = '상품 이름';

begin;

create function public.admin_delete_item(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  update public.items set is_active = false where id = p_id and is_active;
  if not found then raise exception 'ITEM_NOT_FOUND'; end if;
end $$;

revoke execute on function public.admin_delete_item(text) from public, anon, authenticated;
grant execute on function public.admin_delete_item(text) to authenticated;

commit;
