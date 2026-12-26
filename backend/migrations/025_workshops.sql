-- 025: Workshops: the work we send to an outside workshop (finition, retouche...) and the work we receive from outside, paid per piece.
-- Two real tables: a workshop (name, optional number and address) and its jobs (direction, work, quantity, price of one piece, paid, status).
create sequence workshops_code_seq;
create sequence workshop_jobs_code_seq;

create table workshops (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('WS', 'workshops_code_seq'),
  name text not null check (length(btrim(name)) > 0),
  number text,
  address text,
  version integer not null default 1,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  deleted_at timestamptz,
  deleted_by uuid references users(id) on delete set null
);
-- a workshop number is used by one workshop only
create unique index workshops_number_uq on workshops (lower(number)) where number is not null and not deleted;
create index workshops_name_idx on workshops (lower(name)) where not deleted;

create table workshop_jobs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('WRK', 'workshop_jobs_code_seq'),
  workshop_id uuid not null references workshops(id),
  direction text not null check (direction in ('sending', 'receiving')),
  work text not null check (length(btrim(work)) > 0),
  qty numeric(12, 2) not null check (qty > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  paid numeric(12, 2) not null default 0 check (paid >= 0),
  job_date date not null default current_date,
  status text not null default 'In progress' check (status in ('In progress', 'Done')),
  note text,
  version integer not null default 1,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  deleted_at timestamptz,
  deleted_by uuid references users(id) on delete set null
);
create index workshop_jobs_workshop_idx on workshop_jobs (workshop_id, job_date desc, created_at desc) where not deleted;
create index workshop_jobs_date_idx on workshop_jobs (job_date desc, created_at desc) where not deleted;

alter table workshops enable row level security;
alter table workshop_jobs enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on workshops, workshop_jobs from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on workshops, workshop_jobs from authenticated'; end if;
end $$;

-- jobs that were saved before these tables existed (as saved records) move here; the old records are marked deleted, not erased
do $$
declare r record; w uuid; no text;
begin
  for r in select id, data from erp_records where kind = 'workshops' and not deleted order by created_at, id loop
    no := nullif(btrim(coalesce(r.data->>'workshopNo', '')), '');
    select id into w from workshops
     where not deleted and ((no is not null and lower(number) = lower(no)) or (no is null and number is null and lower(name) = lower(r.data->>'partner'))) limit 1;
    if w is null then
      insert into workshops (name, number, address) values (coalesce(nullif(btrim(r.data->>'partner'), ''), 'Workshop'), no, nullif(btrim(coalesce(r.data->>'address', '')), '')) returning id into w;
    end if;
    insert into workshop_jobs (workshop_id, direction, work, qty, unit_price, paid, job_date, status, note)
    values (w, case when r.data->>'direction' = 'Receiving' then 'receiving' else 'sending' end, coalesce(nullif(btrim(r.data->>'work'), ''), 'Work'),
            greatest(coalesce((r.data->>'qty')::numeric, 1), 0.01), greatest(coalesce((r.data->>'price')::numeric, 0), 0), greatest(coalesce((r.data->>'paid')::numeric, 0), 0),
            coalesce((r.data->>'date')::date, current_date), case when r.data->>'status' = 'Done' then 'Done' else 'In progress' end, nullif(btrim(coalesce(r.data->>'note', '')), ''));
    update erp_records set deleted = true, deleted_at = now() where kind = 'workshops' and id = r.id;
  end loop;
end $$;
