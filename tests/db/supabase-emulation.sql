-- The parts of Supabase that supabase/schema.sql relies on, for testing on a plain Postgres:
-- the anon/authenticated roles, auth.users, auth.uid() (from the request's JWT claims),
-- and Supabase's default grants on the public schema (RLS is what restricts access).
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
