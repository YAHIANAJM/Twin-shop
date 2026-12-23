-- 019: Low-stock alerts. A product raises an alert when its stock reaches its minimum (products.min_stock).
-- Each person marks it for themselves: read = true ("mark as read") or read = false ("later": it shows again at the next login).
create table stock_alert_reads (
  user_id uuid not null references users(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  read boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

alter table stock_alert_reads enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on stock_alert_reads from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on stock_alert_reads from authenticated'; end if;
end $$;
