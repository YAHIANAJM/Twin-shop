-- 026: Workshops: payments of a job. Every payment (money we pay a workshop for work sent out, or money a client pays us for work received) is a row;
-- workshop_jobs.paid stays as the total of the payments that are not deleted.
create sequence workshop_payments_code_seq;

create table workshop_payments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('WPAY', 'workshop_payments_code_seq'),
  job_id uuid not null references workshop_jobs(id),
  amount numeric(12, 2) not null check (amount > 0),
  pay_date date not null default current_date,
  note text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  deleted_at timestamptz,
  deleted_by uuid references users(id) on delete set null
);
create index workshop_payments_job_idx on workshop_payments (job_id, pay_date desc, created_at desc) where not deleted;

alter table workshop_payments enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on workshop_payments from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on workshop_payments from authenticated'; end if;
end $$;

-- jobs that already had an amount paid get it as an opening payment, so the total of the payments matches
insert into workshop_payments (job_id, amount, pay_date, note)
select j.id, j.paid, j.job_date, 'Opening payment'
  from workshop_jobs j
 where not j.deleted and j.paid > 0 and not exists (select 1 from workshop_payments p where p.job_id = j.id and not p.deleted);
