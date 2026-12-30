// Supabase의 auth, storage 스키마와 역할을 흉내 낸 메모리 DB에 실제 마이그레이션을 적용한다
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

export async function createLocalDb() {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    grant usage on schema auth, public to anon, authenticated, service_role;
    create table auth.users (
      id uuid primary key, raw_user_meta_data jsonb, email text unique
    );
    create schema storage;
    grant usage on schema storage to authenticated;
    create table storage.buckets (
      id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant all on storage.objects to authenticated;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `)
  await db.exec(await read('../migrations/0001_init.sql'))
  await db.exec(await read('../migrations/0002_admin.sql'))
  await db.exec(await read('../migrations/0004_attendance_ranking.sql'))
  await db.exec(await read('../migrations/0005_admin_edit_item.sql'))
  await db.exec(await read('../migrations/0006_admin_delete_item.sql'))
  await db.exec(await read('../seed.sql'))
  await db.exec(await read('../dev/test_points.sql'))
  return db
}

// 브라우저에서 로그인한 유저와 같은 권한으로 쿼리한다
export function asUser(db, userId, sql, params) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId])
    await tx.exec('set local role authenticated')
    return (await tx.query(sql, params)).rows
  })
}
