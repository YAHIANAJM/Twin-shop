-- 010: the Clients page now uses the real table. Each client has a drawn avatar (the seed the picture is generated from)
-- and, optionally, a picture the user uploaded (a small resized image stored as a data URL, max ~120 KB).
alter table clients add column avatar_seed text;
alter table clients add column avatar_image text;
alter table clients add column created_by uuid references users(id) on delete set null;
alter table clients add column updated_at timestamptz not null default now();
alter table clients add constraint clients_avatar_image_ok check (avatar_image is null or (avatar_image like 'data:image/%;base64,%' and length(avatar_image) <= 120000));
-- search + newest-first paging
create index clients_created_idx on clients (created_at desc, code);
