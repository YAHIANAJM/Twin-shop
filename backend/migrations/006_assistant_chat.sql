-- Assistant chat memory. Groq keeps nothing between calls, so the conversation lives here.
-- One session per user at a time; it expires 24 h after its first message (expires_at). Expired sessions are deleted hourly and ignored before that.
create table assistant_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index assistant_sessions_user on assistant_sessions (user_id, expires_at desc);

-- Every step of the conversation, in order: what the user wrote, what the assistant answered, and each tool it called (with its result).
create table assistant_messages (
  id bigint generated always as identity primary key,
  session_id uuid not null references assistant_sessions(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'tool')),
  content text,
  tool_calls jsonb,          -- on an assistant row: the tools it asked for
  tool_call_id text,         -- on a tool row: which call this answers
  tool_name text,
  ok boolean,                -- on a tool row: did it succeed
  ms integer,                -- on a tool row: how long it took
  created_at timestamptz not null default now()
);
create index assistant_messages_session on assistant_messages (session_id, id);

alter table assistant_sessions enable row level security;
alter table assistant_messages enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table assistant_sessions, assistant_messages from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table assistant_sessions, assistant_messages from authenticated;
  end if;
end $$;
