-- Row Level Security tests for supabase/schema.sql. Every check raises an error on failure.
\set ON_ERROR_STOP on
insert into auth.users values ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');

create function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false);
end $$;

-- Alice writes her rows.
set role authenticated;
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
insert into public.documents (id, data, updated_at) values ('doc-a', '{"title":"Alice CV"}', now());
insert into public.applications (id, data, updated_at) values ('app-a', '{"company":"Acme"}', now());
insert into public.shares (token, document_id, data) values ('aaaaaaaaaaaaaaaaaaaaaaaa', 'doc-a', '{"title":"Alice CV"}');
-- The default user_id is the signed-in user.
do $$ begin
  if (select user_id::text from public.documents where id = 'doc-a') <> '11111111-1111-1111-1111-111111111111' then raise exception 'user_id default'; end if;
end $$;

-- Bob sees none of it, and cannot write as Alice.
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
do $$ begin
  if (select count(*) from public.documents) <> 0 then raise exception 'Bob can read Alice''s documents'; end if;
  if (select count(*) from public.applications) <> 0 then raise exception 'Bob can read Alice''s applications'; end if;
  if (select count(*) from public.shares) <> 0 then raise exception 'Bob can list Alice''s shares'; end if;
end $$;
do $$ begin
  insert into public.documents (user_id, id, data, updated_at) values ('11111111-1111-1111-1111-111111111111', 'evil', '{}', now());
  raise exception 'Bob inserted a row owned by Alice';
exception when insufficient_privilege then null;
end $$;
update public.documents set data = '{"title":"hacked"}' where id = 'doc-a';
delete from public.documents where id = 'doc-a';
-- Bob can use the same document id in his own account.
insert into public.documents (id, data, updated_at) values ('doc-a', '{"title":"Bob CV"}', now());

-- Alice's rows are untouched.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
do $$ begin
  if (select data->>'title' from public.documents where id = 'doc-a') <> 'Alice CV' then raise exception 'Bob changed Alice''s document'; end if;
  if (select count(*) from public.documents) <> 1 then raise exception 'Alice sees Bob''s row'; end if;
end $$;
-- A tombstone must not keep data.
do $$ begin
  update public.documents set deleted = true where id = 'doc-a';
  raise exception 'deleted row kept its data';
exception when check_violation then null;
end $$;

-- Visitors (anon): no table access; one share by its exact token only.
reset role;
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
do $$ begin
  perform count(*) from public.documents;
  raise exception 'anon can read documents';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform count(*) from public.shares;
  raise exception 'anon can list shares';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  if public.get_share('aaaaaaaaaaaaaaaaaaaaaaaa')->>'title' <> 'Alice CV' then raise exception 'share not readable by token'; end if;
  if public.get_share('aaaaaaaaaaaaaaaaaaaaaaab') is not null then raise exception 'wrong token returned data'; end if;
end $$;
reset role;

-- Deleting a user removes their data.
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
do $$ begin
  if (select count(*) from public.documents) <> 1 or (select count(*) from public.shares) <> 0 then raise exception 'cascade delete'; end if;
end $$;
select 'ALL RLS CHECKS PASSED' as result;
