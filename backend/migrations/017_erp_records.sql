-- 017: Saves what used to live only in the browser: invoices, payments, expenses, attendance, payroll, categories and the activity log.
-- One row per record (kind + id, e.g. invoices / INV-003); the record itself is JSON. A picture or PDF attached to a record is kept in erp_files.
create table erp_records (
  kind text not null,
  id text not null,
  data jsonb not null,
  created_by uuid references users(id) on delete set null,
  updated_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false, -- soft delete: the row stays, every list ignores it
  deleted_at timestamptz,
  deleted_by uuid references users(id) on delete set null,
  primary key (kind, id)
);
create index erp_records_kind_idx on erp_records (kind, created_at desc) where not deleted;

create table erp_files (
  kind text not null,
  id text not null,
  field text not null,
  data text not null,
  primary key (kind, id, field),
  foreign key (kind, id) references erp_records (kind, id) on delete cascade on update cascade
);

alter table erp_records enable row level security;
alter table erp_files enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on erp_records, erp_files from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on erp_records, erp_files from authenticated'; end if;
end $$;
