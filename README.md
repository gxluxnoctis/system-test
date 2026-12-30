# 인형 상점

출석으로 포인트를 모아 상점과 뽑기에 쓰는 개인 프로젝트. React(Vite) + Supabase.

## 처음 설정

1. [Supabase](https://supabase.com)에서 프로젝트를 만든다.
2. SQL Editor에서 `supabase/migrations/0001_init.sql`, `supabase/migrations/0002_admin.sql`, `supabase/seed.sql`을 차례로 실행한다.
3. (개발용) 상점의 테스트 포인트 버튼을 쓰려면 `supabase/dev/test_points.sql`도 실행한다. **공개 전에는 `drop function public.grant_test_points();`로 지운다.**
4. Authentication > Sign In / Providers > Email에서 **Confirm email을 끈다.** 아이디로 가입하므로 인증 메일을 받을 주소가 없다. (비밀번호 찾기 메일도 쓸 수 없다)
5. `.env.example`을 `.env.local`로 복사하고 프로젝트 URL과 공개 키를 넣는다.
6. `npm install` 후 `npm run dev`

## 포인트 규칙

`total_points = attendance_points + bonus_points - spent_points` (DB가 자동 계산)

추가 포인트는 SQL Editor에서 지급한다.

```sql
select public.grant_bonus_points('유저 id', 50, '이벤트 참여');
```

출석 보상과 뽑기 비용은 `settings` 테이블에서 바꾼다.

## 상품

- 상점: `price`가 있는 상품 (음식·음료 12개)
- 뽑기: `draw_weight`가 0보다 큰 상품 (인형 5개)

## 관리자 페이지

주소 끝에 `#admin`을 붙여 들어간다. 관리자로 지정된 계정만 열 수 있다.

1. SQL Editor에서 `supabase/migrations/0002_admin.sql`을 한 번 실행한다.
2. 관리자로 쓸 계정을 사이트에서 가입한 뒤 SQL Editor에서 지정한다.

```sql
insert into public.admins select id from auth.users where email = '아이디@id.invalid';
```

## 구글 시트 연동

유저별 포인트와 보유 아이템을 시트에서 보고, **총 포인트**와 **아이템 개수**를 고치면 사이트에 반영된다. 시트는 본인만 볼 수 있게 둔다.

1. SQL Editor에서 `supabase/migrations/0003_sheet.sql`을 한 번 실행한다.
2. `select public.create_sheet_token();`을 실행해 나온 연동 암호를 복사한다. 암호가 새면 다시 실행해 바꾼다.
3. 시트의 확장 프로그램 > Apps Script에 `sheet/Code.gs`를 붙여넣고 저장한 뒤 시트를 새로고침한다.
4. 메뉴의 사이트 연동 > 연동 시작에서 암호를 입력한다.

## 명령

- `npm run dev`: 개발 서버
- `npm run build`: 배포용 빌드
- `npm run test:db`: DB 스키마 테스트 (Supabase 없이 실행됨)

## 배포

`main` 브랜치에 올리면 `.github/workflows/deploy.yml`이 GitHub Pages에 배포한다. 처음 한 번 저장소에서 설정한다.

1. Settings > Pages > Source를 **GitHub Actions**로 선택
2. Settings > Secrets and variables > Actions > **Variables**에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY` 등록

공개 전에 Supabase에서 `drop function public.grant_test_points();`를 실행하고, Allow new users to sign up을 끈다.
