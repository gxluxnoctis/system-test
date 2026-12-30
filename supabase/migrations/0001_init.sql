-- 출석 / 포인트 / 상점 / 뽑기 스키마
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 한 번 실행한다.

begin;

-- ───────────── 테이블 ─────────────

-- 운영 설정 (항상 한 행)
create table public.settings (
  id                boolean primary key default true check (id),
  attendance_reward integer not null default 10  check (attendance_reward > 0),
  draw_cost         integer not null default 100 check (draw_cost > 0)
);
insert into public.settings default values;

-- 유저와 포인트
-- attendance_points, bonus_points 는 "지금까지 얻은" 누적치라 줄어들지 않는다.
-- 사용분은 spent_points 에 쌓이고, total_points 는 DB가 자동 계산한다.
create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  nickname          text not null check (char_length(nickname) between 1 and 20),
  attendance_points integer not null default 0 check (attendance_points >= 0),
  bonus_points      integer not null default 0 check (bonus_points >= 0),
  spent_points      integer not null default 0 check (spent_points >= 0),
  total_points      integer not null
    generated always as (attendance_points + bonus_points - spent_points) stored
    check (total_points >= 0),
  created_at        timestamptz not null default now()
);

-- 출석 기록. 기본키가 하루 두 번 출석을 막는다.
create table public.attendances (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  attended_on date not null,
  points      integer not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, attended_on)
);

-- 상품. id 는 구글 시트의 상품 코드와 같은 값을 쓴다.
create table public.items (
  id          text primary key,
  name        text not null,
  description text not null default '',
  image_path  text,
  price       integer check (price > 0),                       -- null = 상점에서 팔지 않음
  draw_weight integer not null default 0 check (draw_weight >= 0), -- 0 = 뽑기에 안 나옴
  is_active   boolean not null default true
);

-- 보유 상품. acquired_at 은 처음 얻은 시각이며 인벤토리 정렬에 쓴다.
create table public.inventory (
  user_id  uuid not null references public.profiles (id) on delete cascade,
  item_id  text not null references public.items (id),
  quantity integer not null check (quantity > 0),
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

-- 포인트 변동 내역 (구매·뽑기 기록을 겸한다)
create table public.point_logs (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('attendance', 'bonus', 'purchase', 'draw')),
  amount     integer not null,  -- 획득은 +, 사용은 -
  item_id    text references public.items (id),
  quantity   integer,
  memo       text not null default '',
  created_at timestamptz not null default now()
);
create index point_logs_user_idx on public.point_logs (user_id, created_at desc);

-- ───────────── 권한 ─────────────
-- 브라우저(authenticated)는 조회만 가능하고, 변경은 아래 함수로만 한다.

alter table public.settings    enable row level security;
alter table public.profiles    enable row level security;
alter table public.attendances enable row level security;
alter table public.items       enable row level security;
alter table public.inventory   enable row level security;
alter table public.point_logs  enable row level security;

revoke all on public.settings, public.profiles, public.attendances,
              public.items, public.inventory, public.point_logs
  from anon, authenticated;
grant select on public.settings, public.profiles, public.attendances,
                public.items, public.inventory, public.point_logs
  to authenticated;
grant all on public.settings, public.profiles, public.attendances,
             public.items, public.inventory, public.point_logs
  to service_role;

create policy "설정 조회" on public.settings
  for select to authenticated using (true);
create policy "판매 중인 상품과 보유 상품 조회" on public.items
  for select to authenticated using (
    is_active or exists (
      select 1 from public.inventory v
      where v.item_id = items.id and v.user_id = (select auth.uid())
    )
  );
create policy "내 프로필 조회" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "내 출석 조회" on public.attendances
  for select to authenticated using (user_id = (select auth.uid()));
create policy "내 보유 상품 조회" on public.inventory
  for select to authenticated using (user_id = (select auth.uid()));
create policy "내 포인트 내역 조회" on public.point_logs
  for select to authenticated using (user_id = (select auth.uid()));

-- ───────────── 함수 ─────────────

-- 회원가입하면 프로필을 자동으로 만든다
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nickname)
  values (
    new.id,
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'nickname'), 20), ''), '이름 없음')
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 출석체크 (한국 날짜 기준 하루 한 번)
create function public.check_in() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user   uuid := auth.uid();
  v_today  date := (now() at time zone 'Asia/Seoul')::date;
  v_reward integer;
  v_total  integer;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  select attendance_reward into v_reward from public.settings;

  insert into public.attendances (user_id, attended_on, points)
  values (v_user, v_today, v_reward)
  on conflict do nothing;
  if not found then raise exception 'ALREADY_CHECKED_IN'; end if;

  update public.profiles set attendance_points = attendance_points + v_reward
  where id = v_user returning total_points into v_total;
  insert into public.point_logs (user_id, kind, amount) values (v_user, 'attendance', v_reward);

  return jsonb_build_object('attended_on', v_today, 'points', v_reward, 'total_points', v_total);
end $$;

-- 상점 구매
create function public.purchase_item(p_item_id text, p_quantity integer default 1) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user  uuid := auth.uid();
  v_total integer;
  v_item  public.items;
  v_cost  bigint;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if p_quantity is null or p_quantity not between 1 and 99 then
    raise exception 'INVALID_QUANTITY';
  end if;

  -- 행을 잠가 동시 요청으로 포인트가 이중 사용되지 않게 한다
  select total_points into v_total from public.profiles where id = v_user for update;
  select * into v_item from public.items where id = p_item_id;
  if v_item.id is null or not v_item.is_active or v_item.price is null then
    raise exception 'ITEM_NOT_FOUND';
  end if;
  v_cost := v_item.price::bigint * p_quantity;
  if v_total is null or v_total < v_cost then raise exception 'NOT_ENOUGH_POINTS'; end if;

  update public.profiles set spent_points = spent_points + v_cost
  where id = v_user returning total_points into v_total;
  insert into public.inventory as v (user_id, item_id, quantity)
  values (v_user, p_item_id, p_quantity)
  on conflict (user_id, item_id) do update set quantity = v.quantity + excluded.quantity;
  insert into public.point_logs (user_id, kind, amount, item_id, quantity)
  values (v_user, 'purchase', -v_cost, p_item_id, p_quantity);

  return jsonb_build_object('item_id', p_item_id, 'quantity', p_quantity, 'total_points', v_total);
end $$;

-- 랜덤뽑기 1회. 당첨 확률 = 상품의 draw_weight / 뽑기 상품 전체의 draw_weight 합
create function public.draw_item() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user  uuid := auth.uid();
  v_total integer;
  v_cost  integer;
  v_item  text;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  select draw_cost into v_cost from public.settings;

  select total_points into v_total from public.profiles where id = v_user for update;
  if v_total is null or v_total < v_cost then raise exception 'NOT_ENOUGH_POINTS'; end if;

  select id into v_item from public.items
  where is_active and draw_weight > 0
  order by -ln(1 - random()) / draw_weight
  limit 1;
  if v_item is null then raise exception 'NO_DRAW_ITEMS'; end if;

  update public.profiles set spent_points = spent_points + v_cost
  where id = v_user returning total_points into v_total;
  insert into public.inventory as v (user_id, item_id, quantity)
  values (v_user, v_item, 1)
  on conflict (user_id, item_id) do update set quantity = v.quantity + 1;
  insert into public.point_logs (user_id, kind, amount, item_id, quantity)
  values (v_user, 'draw', -v_cost, v_item, 1);

  return jsonb_build_object('item_id', v_item, 'total_points', v_total);
end $$;

-- 활동 보상 지급 (관리자 전용: SQL Editor 또는 서버에서만 호출 가능)
create function public.grant_bonus_points(p_user_id uuid, p_amount integer, p_memo text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_total integer;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  update public.profiles set bonus_points = bonus_points + p_amount
  where id = p_user_id returning total_points into v_total;
  if not found then raise exception 'USER_NOT_FOUND'; end if;
  insert into public.point_logs (user_id, kind, amount, memo)
  values (p_user_id, 'bonus', p_amount, coalesce(p_memo, ''));
  return v_total;
end $$;

-- 함수 실행 권한: 기본으로 열려 있으므로 모두 닫고 필요한 것만 연다
revoke execute on function
  public.handle_new_user(), public.check_in(), public.purchase_item(text, integer),
  public.draw_item(), public.grant_bonus_points(uuid, integer, text)
  from public, anon, authenticated;
grant execute on function
  public.check_in(), public.purchase_item(text, integer), public.draw_item()
  to authenticated;
grant execute on function public.grant_bonus_points(uuid, integer, text) to service_role;

commit;
