-- 014: Materials bought from suppliers (the second part of the inventory).
-- A material is counted in a free unit (piece, kg, metre...). Each purchase adds to its stock and keeps the price paid for one unit and,
-- optionally, the supplier's quote (devis) as a small file (PDF or picture, up to 3 MB) so it is never lost.
-- The materials table from 001 is reused (it is empty); the name becomes unique so the same material is not created twice.
create sequence material_purchases_code_seq;
create unique index materials_name_lower_key on materials (lower(name));

create table material_purchases (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('PUR', 'material_purchases_code_seq'),
  material_id uuid not null references materials(id) on delete restrict,
  supplier_id uuid references suppliers(id) on delete set null,
  qty numeric(14,3) not null check (qty > 0),
  unit text not null,
  unit_price numeric(14,2) not null check (unit_price >= 0),
  purchase_date date not null default current_date,
  quote_name text,
  quote_data text,
  notes text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index material_purchases_material_idx on material_purchases (material_id, created_at desc);

alter table material_purchases enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on material_purchases from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on material_purchases from authenticated'; end if;
end $$;
