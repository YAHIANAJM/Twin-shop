-- The first catalogue also made the SKU unique on its own, which would block the same SKU in another colour.
-- The SKU + colour pair stays unique (products_sku_color_unique from 015).
alter table products drop constraint if exists products_sku_key;
drop index if exists products_sku_key;
