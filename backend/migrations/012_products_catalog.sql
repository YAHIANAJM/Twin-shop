-- 012: the Products page uses the real table.
--  * category is free text (no fixed list), the price is ONE unit price (selling_price; unit_cost stays unused)
--  * a product can be assigned to several suppliers (product_suppliers), or to none
--  * same picture fields as clients (a drawn avatar seed, or a small uploaded photo)
alter table products add column category_text text;
alter table products add column description text;
alter table products add column reserved numeric(14,3) not null default 0;
alter table products add column avatar_seed text;
alter table products add column avatar_image text;
alter table products add column created_by uuid references users(id) on delete set null;
alter table products add column updated_at timestamptz not null default now();
alter table products add constraint products_avatar_image_ok check (avatar_image is null or (avatar_image like 'data:image/%;base64,%' and length(avatar_image) <= 120000));
create unique index products_sku_lower_unique on products (lower(sku));
create index products_created_idx on products (created_at desc, code);

create table product_suppliers (
  product_id uuid not null references products(id) on delete cascade,
  supplier_id uuid not null references suppliers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (product_id, supplier_id)
);
create index product_suppliers_supplier_idx on product_suppliers (supplier_id);
alter table product_suppliers enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on product_suppliers from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then revoke all on product_suppliers from authenticated; end if;
end $$;
