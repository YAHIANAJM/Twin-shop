-- 022: Documents of a material purchase: any number of delivery notes (BL), quotes (devis), invoices (facture) or other papers, as PDF or picture.
-- For now the file itself is kept in the database (storage = 'db', data = a data URL). To move to an S3 bucket later: upload the file, put its object key in
-- storage_key, set storage = 's3' and clear data. Nothing else has to change.
create sequence purchase_documents_code_seq;

create table purchase_documents (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('DOC', 'purchase_documents_code_seq'),
  purchase_id uuid not null references material_purchases(id) on delete cascade,
  kind text not null check (kind in ('BL', 'Devis', 'Facture', 'Other')),
  name text not null,
  mime text not null,
  size integer not null check (size >= 0),
  storage text not null default 'db' check (storage in ('db', 's3')),
  storage_key text,
  data text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  deleted boolean not null default false,
  deleted_at timestamptz,
  deleted_by uuid references users(id) on delete set null
);
create index purchase_documents_purchase_idx on purchase_documents (purchase_id, created_at desc);

alter table purchase_documents enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on purchase_documents from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on purchase_documents from authenticated'; end if;
end $$;
