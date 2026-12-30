-- 구글 시트 연동: 유저별 포인트와 보유 아이템을 시트에서 보고 고친다.
-- 0001_init.sql 이 적용된 DB의 SQL Editor에서 한 번 실행한다. (0002 적용 여부와 무관)
--
-- 연동 암호 만들기 (다시 실행하면 이전 암호는 못 쓰게 된다):
--   select public.create_sheet_token();

begin;

-- 시트에서 고친 기록을 구분한다
alter table public.point_logs drop constraint point_logs_kind_check;
alter table public.point_logs add constraint point_logs_kind_check
  check (kind in ('attendance', 'bonus', 'purchase', 'draw', 'adjust'));

-- 연동 암호는 해시만 저장한다. 브라우저에서는 읽을 수 없다.
create table public.sheet_tokens (token_hash bytea primary key);
alter table public.sheet_tokens enable row level security;
revoke all on public.sheet_tokens from anon, authenticated;

create function public.create_sheet_token() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from public.sheet_tokens where true;
  insert into public.sheet_tokens values (sha256(convert_to(v_token, 'UTF8')));
  return v_token;
end $$;

create function public.check_sheet_token(p_token text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.sheet_tokens
    where token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
  ) then
    raise exception 'BAD_TOKEN';
  end if;
end $$;

-- 시트에 보여줄 전체 유저와 상품
create function public.sheet_export(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_sheet_token(p_token);
  return jsonb_build_object(
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name)
                                order by (i.price is null), i.price, i.name), '[]')
      from public.items i
    ),
    'users', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id,
        'login_id', split_part(u.email::text, '@', 1),
        'nickname', p.nickname,
        'total', p.total_points,
        'attendance', p.attendance_points,
        'bonus', p.bonus_points,
        'spent', p.spent_points,
        'items', (select coalesce(jsonb_object_agg(v.item_id, v.quantity), '{}')
                  from public.inventory v where v.user_id = p.id)
      ) order by p.created_at), '[]')
      from public.profiles p join auth.users u on u.id = p.id
    )
  );
end $$;

-- 시트에서 고친 숫자 하나를 반영한다. p_item_id 가 null 이면 총 포인트, 아니면 그 상품의 개수.
-- 그 사이 유저가 포인트를 쓰는 등 값이 달라졌으면(p_old 와 다르면) 덮어쓰지 않고 STALE 로 거절한다.
create function public.sheet_set(
  p_token text, p_user_id uuid, p_item_id text, p_old integer, p_new integer
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.profiles;
  v_current integer;
  v_diff    integer;
  v_from_bonus integer;
begin
  perform public.check_sheet_token(p_token);
  if p_old is null or p_new is null or p_new not between 0 and 100000000 then
    raise exception 'INVALID_NUMBER';
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if v_profile.id is null then raise exception 'USER_NOT_FOUND'; end if;

  if p_item_id is null then
    v_current := v_profile.total_points;
  else
    if not exists (select 1 from public.items where id = p_item_id) then
      raise exception 'ITEM_NOT_FOUND';
    end if;
    select quantity into v_current from public.inventory
    where user_id = p_user_id and item_id = p_item_id;
    v_current := coalesce(v_current, 0);
  end if;
  if v_current <> p_old then raise exception 'STALE'; end if;
  v_diff := p_new - p_old;
  if v_diff = 0 then return; end if;

  if p_item_id is null then
    -- 늘리면 추가 포인트로 더하고, 줄이면 추가 포인트에서 빼되 모자란 만큼은 사용으로 기록한다
    v_from_bonus := greatest(v_diff, -v_profile.bonus_points);
    update public.profiles
    set bonus_points = bonus_points + v_from_bonus,
        spent_points = spent_points - (v_diff - v_from_bonus)
    where id = p_user_id;
    insert into public.point_logs (user_id, kind, amount, memo)
    values (p_user_id, 'adjust', v_diff, '시트에서 수정');
  else
    if p_new = 0 then
      delete from public.inventory where user_id = p_user_id and item_id = p_item_id;
    else
      insert into public.inventory (user_id, item_id, quantity)
      values (p_user_id, p_item_id, p_new)
      on conflict (user_id, item_id) do update set quantity = excluded.quantity;
    end if;
    insert into public.point_logs (user_id, kind, amount, item_id, quantity, memo)
    values (p_user_id, 'adjust', 0, p_item_id, v_diff, '시트에서 수정');
  end if;
end $$;

-- 시트는 로그인 없이 공개 키로 접속하므로 anon 에게만 연다. 실제 권한은 연동 암호로 확인한다.
revoke execute on function
  public.create_sheet_token(), public.check_sheet_token(text), public.sheet_export(text),
  public.sheet_set(text, uuid, text, integer, integer)
  from public, anon, authenticated;
grant execute on function
  public.sheet_export(text), public.sheet_set(text, uuid, text, integer, integer)
  to anon;

commit;
