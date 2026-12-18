-- 011: Suppliers and Employees use the real tables from their pages, with the same avatar fields as clients (see 010).
alter table suppliers add column avatar_seed text;
alter table suppliers add column avatar_image text;
alter table suppliers add column created_by uuid references users(id) on delete set null;
alter table suppliers add column updated_at timestamptz not null default now();
alter table suppliers add constraint suppliers_avatar_image_ok check (avatar_image is null or (avatar_image like 'data:image/%;base64,%' and length(avatar_image) <= 120000));
create index suppliers_created_idx on suppliers (created_at desc, code);

alter table employees add column cin text;             -- national ID card number
alter table employees add column avatar_seed text;
alter table employees add column avatar_image text;
alter table employees add column created_by uuid references users(id) on delete set null;
alter table employees add column updated_at timestamptz not null default now();
alter table employees add constraint employees_avatar_image_ok check (avatar_image is null or (avatar_image like 'data:image/%;base64,%' and length(avatar_image) <= 120000));
create unique index employees_cin_unique on employees (lower(cin)) where cin is not null and cin <> '';
create index employees_created_idx on employees (created_at desc, code);
