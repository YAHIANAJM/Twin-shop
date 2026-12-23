-- Employees who work overtime shifts: the usual hours of a shift and what one overtime hour costs (DH).
alter table employees add column if not exists overtime_enabled boolean not null default false;
alter table employees add column if not exists overtime_hours numeric(5,2) not null default 0 check (overtime_hours >= 0);
alter table employees add column if not exists overtime_rate numeric(12,2) not null default 0 check (overtime_rate >= 0);
