-- Invitations: the Director invites someone by email; they open the link and choose their own password.
-- The link carries a random token; only its SHA-256 hash is stored here (a database leak cannot be used to accept an invite).
create table user_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text not null,
  role user_role not null default 'assistant',
  token_hash text not null unique,
  invited_by uuid references users(id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- At most one open invitation per email (a re-invite revokes the previous one first).
create unique index user_invitations_one_pending on user_invitations (lower(email)) where accepted_at is null and revoked_at is null;

alter table user_invitations enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table user_invitations from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table user_invitations from authenticated;
  end if;
end $$;
