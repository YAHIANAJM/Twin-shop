-- 018: Soft delete. Nothing is ever removed: a deleted row keeps its data, gets deleted = true (and who / when) and disappears from every list.
alter table clients add column deleted boolean not null default false, add column deleted_at timestamptz, add column deleted_by uuid references users(id) on delete set null;
alter table suppliers add column deleted boolean not null default false, add column deleted_at timestamptz, add column deleted_by uuid references users(id) on delete set null;
alter table employees add column deleted boolean not null default false, add column deleted_at timestamptz, add column deleted_by uuid references users(id) on delete set null;
alter table products add column deleted boolean not null default false, add column deleted_at timestamptz, add column deleted_by uuid references users(id) on delete set null;
alter table deliveries add column deleted boolean not null default false, add column deleted_at timestamptz, add column deleted_by uuid references users(id) on delete set null;
alter table materials add column deleted boolean not null default false, add column deleted_at timestamptz, add column deleted_by uuid references users(id) on delete set null;
alter table material_purchases add column deleted boolean not null default false, add column deleted_at timestamptz, add column deleted_by uuid references users(id) on delete set null;

-- a deleted row must not block a new one with the same CIN / REF + colour / material name
drop index employees_cin_unique;
create unique index employees_cin_unique on employees (lower(cin)) where cin is not null and cin <> '' and not deleted;
drop index products_sku_color_unique;
create unique index products_sku_color_unique on products (lower(sku), lower(coalesce(color, ''))) where not deleted;
drop index materials_name_lower_key;
create unique index materials_name_lower_key on materials (lower(name)) where not deleted;
