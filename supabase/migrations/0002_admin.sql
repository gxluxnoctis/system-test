-- 관리자 페이지: 유저 목록, 상품 추가
-- 0001_init.sql 다음에 SQL Editor에서 한 번 실행한다.
--
-- 관리자 지정 (사이트에서 먼저 가입한 계정):
--   insert into public.admins select id from auth.users where email = '아이디@id.invalid';

begin;

-- 관리자 명단. 브라우저에서는 읽을 수도 고칠 수도 없다.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
grant all on public.admins to service_role;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- 전체 유저. 비밀번호는 복원할 수 없는 형태로 저장되므로 목록에 없다.
create function public.admin_list_users()
returns table (id uuid, login_id text, nickname text, total_points integer, is_admin boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return query
    select p.id, split_part(u.email::text, '@', 1), p.nickname, p.total_points,
           exists (select 1 from public.admins a where a.user_id = p.id)
    from public.profiles p join auth.users u on u.id = p.id
    order by p.created_at;
end $$;

-- 상품 추가. 가격이 있으면 상점, 없으면(null) 뽑기 상품이 된다.
-- 뽑기 상품은 기존 인형과 같은 가중치(20)로 들어간다.
create function public.admin_add_item(p_name text, p_image_url text, p_price integer) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := 'item-' || gen_random_uuid();
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 30
     or coalesce(p_image_url, '') !~ '^https?://'
     or p_price <= 0 then
    raise exception 'INVALID_ITEM';
  end if;
  insert into public.items (id, name, image_path, price, draw_weight)
  values (v_id, trim(p_name), p_image_url, p_price, case when p_price is null then 20 else 0 end);
  return v_id;
end $$;

revoke execute on function
  public.is_admin(), public.admin_list_users(),
  public.admin_add_item(text, text, integer)
  from public, anon, authenticated;
grant execute on function
  public.is_admin(), public.admin_list_users(),
  public.admin_add_item(text, text, integer)
  to authenticated;

-- 상품 이미지 보관함: 보기는 누구나, 올리기는 관리자만
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('items', 'items', true, 2097152, array['image/png', 'image/webp', 'image/gif', 'image/jpeg']);

create policy "관리자만 상품 이미지 올리기" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'items' and (select public.is_admin()));

commit;
