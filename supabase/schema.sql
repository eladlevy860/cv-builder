-- CV Builder: database schema for Supabase (free tier).
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Safe to run again: it only creates what is missing and replaces the policies and function.
--
-- Security model (Row Level Security):
--   * documents / applications: each signed-in user reads and writes only their own rows.
--   * shares: owners manage their own share links; anyone with a link can read that ONE
--     shared document through get_share(token). Nobody can list shares.

-- Documents (CVs and cover letters). `data` is the document JSON; deleted rows keep a
-- tombstone (deleted = true, data = null) so the deletion reaches the user's other devices.
create table if not exists public.documents (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 100),
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  primary key (user_id, id),
  constraint documents_data_size check (data is null or octet_length(data::text) < 3000000),
  constraint documents_deleted_has_no_data check (not deleted or data is null)
);

-- Job tracker applications.
create table if not exists public.applications (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 100),
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  primary key (user_id, id),
  constraint applications_data_size check (data is null or octet_length(data::text) < 200000),
  constraint applications_deleted_has_no_data check (not deleted or data is null)
);

-- Public share links: a random token → a copy of one document.
create table if not exists public.shares (
  token text primary key check (char_length(token) between 20 and 64),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  document_id text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, document_id),
  constraint shares_data_size check (octet_length(data::text) < 3000000)
);

alter table public.documents enable row level security;
alter table public.applications enable row level security;
alter table public.shares enable row level security;

drop policy if exists "own documents" on public.documents;
create policy "own documents" on public.documents for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "own applications" on public.applications;
create policy "own applications" on public.applications for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "own shares" on public.shares;
create policy "own shares" on public.shares for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Visitors (not signed in) get no access to the tables at all.
revoke all on public.documents, public.applications, public.shares from anon;

-- Reading one shared document by its exact token (the share page calls this).
create or replace function public.get_share(share_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select s.data from public.shares s where s.token = share_token;
$$;
revoke all on function public.get_share(text) from public;
grant execute on function public.get_share(text) to anon, authenticated;
