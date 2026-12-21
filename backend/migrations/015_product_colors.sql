-- A product can come in colours. Each colour is its own product row (own stock, own price): the same SKU may repeat with a different colour.
-- products.name stays the full name shown everywhere ("POLO · Red"); base_name is what the user typed.
alter table products add column if not exists base_name text;
alter table products add column if not exists color text;
alter table products add column if not exists color_hex text;
alter table products add constraint products_color_hex_ok check (color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$');
drop index if exists products_sku_lower_unique;
create unique index products_sku_color_unique on products (lower(sku), lower(coalesce(color, '')));
