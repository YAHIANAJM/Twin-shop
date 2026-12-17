-- Refresh tokens: one row per issued refresh token (the row id is the token's "jti" claim).
-- The token itself is a signed JWT held by the browser in an httpOnly cookie; this table is what lets us
--   * rotate it (each use revokes the old row and inserts a new one in the same family),
--   * revoke it (logout / disabled user),
--   * detect reuse (a revoked token presented again => the whole family is revoked).
-- No password and no token text is stored here.
create table refresh_tokens (
  id uuid primary key,
  family_id uuid not null,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  replaced_by uuid,
  user_agent text,
  ip text,
  created_at timestamptz not null default now()
);

create index refresh_tokens_user_idx on refresh_tokens (user_id);
create index refresh_tokens_family_idx on refresh_tokens (family_id);
create index refresh_tokens_expires_idx on refresh_tokens (expires_at);

-- Same rule as 002: never reachable through Supabase's public Data API.
alter table refresh_tokens enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table refresh_tokens from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table refresh_tokens from authenticated;
  end if;
end $$;
