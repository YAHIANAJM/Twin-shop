-- 002_lock_public_api: Supabase publishes every table of the public schema through its Data API
-- (readable with the project's public "anon" key). Twin Shop only talks to the database from its own
-- backend, so we close that door: Row Level Security on every table with NO policies (= deny), and no
-- privileges for the anon / authenticated API roles. The backend's own database role is not affected.

do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
  end loop;
end $$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon;
    revoke all on all sequences in schema public from anon;
    revoke all on all functions in schema public from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on all tables in schema public from authenticated;
    revoke all on all sequences in schema public from authenticated;
    revoke all on all functions in schema public from authenticated;
  end if;
end $$;

-- Tables created by later migrations must follow the same rule: the migration that creates a table
-- must also run "alter table <name> enable row level security".
