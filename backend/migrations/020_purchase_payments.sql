-- How much of each material purchase has been paid to the supplier (0 = not paid yet, = total -> paid in full).
alter table material_purchases add column if not exists paid numeric(14,2) not null default 0 check (paid >= 0);
