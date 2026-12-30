# 인형 상점

출석으로 포인트를 모아 상점과 뽑기에 쓰는 개인 프로젝트. React(Vite) + Supabase.

## 처음 설정

1. [Supabase](https://supabase.com)에서 프로젝트를 만든다.
2. SQL Editor에서 `supabase/migrations/0001_init.sql`, `supabase/migrations/0002_admin.sql`, `supabase/migrations/0004_attendance_ranking.sql`, `supabase/migrations/0005_admin_edit_item.sql`, `supabase/migrations/0006_admin_delete_item.sql`, `supabase/seed.sql`, `supabase/dev/test_points.sql`을 차례로 실행한다.
3. Authentication > Sign In / Providers > Email에서 **Confirm email을 끈다.** 아이디로 가입하므로 인증 메일을 받을 주소가 없다. (비밀번호 찾기 메일도 쓸 수 없다)
4. `.env.example`을 `.env.local`로 복사하고 프로젝트 URL과 공개 키를 넣는다.
5. `npm install` 후 `npm run dev`

## 포인트 규칙

`total_points = attendance_points + bonus_points - spent_points` (DB가 자동 계산)

추가 포인트는 SQL Editor에서 지급한다.

```sql
select public.grant_bonus_points('유저 id', 50, '이벤트 참여');
```

출석은 하루 한 번이고 한국 시간 오전 9시에 새 하루가 시작된다. 출석 순위도 이때 초기화된다.

상점의 무료 포인트 버튼은 `grant_test_points()` 함수를 쓴다. 횟수 제한이 없으니 그만 주려면 `drop function public.grant_test_points();`를 실행한다.

출석 보상과 뽑기 비용은 `settings` 테이블에서 바꾼다.

## 상품

- 상점: `price`가 있는 상품 (음식·음료 12개)
- 뽑기: `draw_weight`가 0보다 큰 상품 (인형 5개)

## 관리자 페이지

주소 끝에 `#admin`을 붙여 들어간다. 관리자로 지정된 계정만 열 수 있다.

1. SQL Editor에서 `supabase/migrations/0002_admin.sql`, `0005_admin_edit_item.sql`, `0006_admin_delete_item.sql`을 한 번씩 실행한다.
2. 관리자로 쓸 계정을 사이트에서 가입한 뒤 SQL Editor에서 지정한다.

```sql
insert into public.admins select id from auth.users where email = '아이디@id.invalid';
```

상품을 삭제하면 상점과 뽑기에서만 사라지고 이미 얻은 유저의 인벤토리에는 남는다. 되돌리려면:

```sql
update public.items set is_active = true where name = '상품 이름';
```

## 명령

- `npm run dev`: 개발 서버
- `npm run build`: 배포용 빌드
- `npm run test:db`: DB 스키마 테스트 (Supabase 없이 실행됨)

## 배포

`main` 브랜치에 올리면 `.github/workflows/deploy.yml`이 GitHub Pages에 배포한다. 처음 한 번 저장소에서 설정한다.

1. Settings > Pages > Source를 **GitHub Actions**로 선택
2. Settings > Secrets and variables > Actions > **Variables**에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY` 등록

가입을 그만 받으려면 Supabase에서 Allow new users to sign up을 끈다.
