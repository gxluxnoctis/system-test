-- 관리자 페이지: 기존 상품의 이미지, 이름, 가격 수정
-- 0002_admin.sql 다음에 SQL Editor에서 한 번 실행한다.

begin;

-- p_image_url 이 null 이면 지금 이미지를 그대로 둔다.
-- 상점 상품은 가격이 꼭 있어야 하고 뽑기 상품은 가격을 가질 수 없다. (상점 <-> 뽑기 이동 방지)
create function public.admin_update_item(p_id text, p_name text, p_image_url text, p_price integer)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_item public.items;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  select * into v_item from public.items where id = p_id for update;
  if v_item.id is null then raise exception 'ITEM_NOT_FOUND'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 30
     or p_image_url !~ '^https?://'
     or p_price <= 0
     or (v_item.price is null) <> (p_price is null) then
    raise exception 'INVALID_ITEM';
  end if;
  update public.items
  set name = trim(p_name), image_path = coalesce(p_image_url, image_path), price = p_price
  where id = p_id;
end $$;

revoke execute on function public.admin_update_item(text, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.admin_update_item(text, text, text, integer) to authenticated;

commit;
