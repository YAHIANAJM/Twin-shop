-- 013: Deliveries and stock movements become real.
-- A delivery is what really happens in the factory: goods leave for a client on a given day (and time), with the products, quantities and unit prices.
-- It starts "on the way"; marking it delivered takes the quantities out of the product stock (and writes one stock movement per product), in one transaction.
-- (The old order -> shipments tables from 001 stay untouched; the Deliveries page does not use them.)
create sequence deliveries_code_seq;
create sequence stock_movements_code_seq;

create table deliveries (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('DEL', 'deliveries_code_seq'),
  client_id uuid not null references clients(id) on delete restrict,
  delivery_date date not null default current_date,
  delivery_time time,
  discount_percent numeric(5,2) not null default 0 check (discount_percent >= 0 and discount_percent <= 100),
  notes text,
  status text not null default 'on_the_way' check (status in ('on_the_way', 'delivered')),
  delivered_at timestamptz,
  delivered_by uuid references users(id) on delete set null,
  version int not null default 1,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index deliveries_date_idx on deliveries (delivery_date desc, code desc);
create index deliveries_client_date_idx on deliveries (client_id, delivery_date desc);

create table delivery_lines (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references deliveries(id) on delete cascade,
  product_id uuid not null references products(id) on delete restrict,
  position int not null default 0,
  qty numeric(14,3) not null check (qty > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0)
);
create index delivery_lines_delivery_idx on delivery_lines (delivery_id, position);
create index delivery_lines_product_idx on delivery_lines (product_id);

-- Every change of a product's stock, with who/what/when (the quantity is negative when goods leave).
create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('STK', 'stock_movements_code_seq'),
  product_id uuid not null references products(id) on delete restrict,
  qty numeric(14,3) not null check (qty <> 0),
  type text not null,
  reference text,
  party_code text,
  movement_date date not null default current_date,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index stock_movements_product_idx on stock_movements (product_id, created_at desc);

alter table deliveries enable row level security;
alter table delivery_lines enable row level security;
alter table stock_movements enable row level security;
do $$
declare t text;
begin
  foreach t in array array['deliveries', 'delivery_lines', 'stock_movements'] loop
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on %I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on %I from authenticated', t); end if;
  end loop;
end $$;
