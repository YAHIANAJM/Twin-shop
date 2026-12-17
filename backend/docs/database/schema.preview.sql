-- Twin Shop schema PREVIEW (generated from spec.mjs). Not applied to the database yet.

create type user_role as enum ('director', 'assistant');
create type record_status as enum ('active', 'inactive');
create type purchase_status as enum ('draft', 'received', 'cancelled');
create type product_stage as enum ('sampling', 'accepted', 'rejected');
create type sample_status as enum ('pending', 'accepted', 'rejected');
create type order_status as enum ('open', 'completed', 'cancelled');
create type shipment_status as enum ('draft', 'confirmed', 'cancelled');
create type payment_method as enum ('cash', 'bank_transfer', 'cheque', 'card');
create type expense_category as enum ('rent', 'electricity', 'water', 'internet_phone', 'maintenance', 'transportation', 'office_supplies', 'salaries', 'other');
create type expense_status as enum ('paid', 'unpaid');
create type attendance_status as enum ('present', 'absent', 'late', 'leave', 'holiday');
create type approval_status as enum ('pending', 'approved');
create type payroll_status as enum ('draft', 'approved', 'locked');

create sequence users_code_seq;
create sequence clients_code_seq;
create sequence suppliers_code_seq;
create sequence categories_code_seq;
create sequence materials_code_seq;
create sequence products_code_seq;
create sequence employees_code_seq;
create sequence purchases_code_seq;
create sequence invoices_code_seq;
create sequence orders_code_seq;
create sequence shipments_code_seq;
create sequence payments_code_seq;
create sequence expenses_code_seq;

-- 'USR', 'user_code_seq'  ->  USR-001, USR-002 ... (never repeats, even when two people create a record at the same instant)
create function next_code(prefix text, seq regclass) returns text language sql as $$
  select prefix || '-' || lpad(n::text, greatest(3, length(n::text)), '0') from (select nextval(seq) as n) s
$$;

-- People who log in. Exactly two roles: director (full access) and assistant (many allowed). Each user has a unique human code and name.
create table users (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('USR', 'users_code_seq'),
  full_name text not null,
  email text not null unique,
  password_hash text not null,
  role user_role not null default 'assistant',
  must_change_password boolean not null default false,
  status record_status not null default 'active',
  version int not null default 1,
  created_at timestamptz not null default now()
);

-- Which pages an assistant may open (edited in Users & Permissions). The director always sees everything.
create table role_page_access (
  role user_role not null,
  page text not null,
  primary key (role, page)
);

-- Login sessions (added by migration 003). One row per refresh token: lets us rotate, revoke (logout) and detect reuse. No password or token text stored.
create table refresh_tokens (
  id uuid primary key,
  family_id uuid not null,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  replaced_by uuid,
  user_agent text,
  ip text,
  created_at timestamptz not null default now()
);

-- Invite by email (migration 005). The link holds a random token; only its hash is stored. Accepting it creates the user with the password they chose.
create table user_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text not null,
  role user_role not null default 'assistant',
  token_hash text not null unique,
  invited_by uuid references users(id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- Who buys our products.
create table clients (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('CL', 'clients_code_seq'),
  company_name text not null,
  contact_person text,
  phone text,
  email text,
  address text,
  status record_status not null default 'active',
  version int not null default 1,
  created_at timestamptz not null default now()
);

-- Who gives us materials (fabric, zippers, thread...).
create table suppliers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('SUP', 'suppliers_code_seq'),
  company_name text not null,
  contact_person text,
  phone text,
  email text,
  address text,
  status record_status not null default 'active',
  version int not null default 1,
  created_at timestamptz not null default now()
);

-- Product categories (Hoodies, T-shirts...).
create table categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('CAT', 'categories_code_seq'),
  name text not null unique,
  description text
);

-- Raw materials we buy from suppliers. stock_qty is the current quantity; it changes only when a purchase is received, a sample is made, or a shipment is confirmed.
create table materials (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('MAT', 'materials_code_seq'),
  name text not null,
  unit text not null default 'm',
  stock_qty numeric(14,3) not null default 0,
  unit_cost numeric(14,2) not null default 0,
  min_stock numeric(14,3) not null default 0,
  supplier_id uuid references suppliers(id) on delete set null,
  status record_status not null default 'active',
  version int not null default 1,
  created_at timestamptz not null default now(),
  check (stock_qty >= 0)
);

-- What we sell. Starts as a client design (stage: sampling); once a sample is accepted the product can be ordered and shipped. client_id is only the client who asked for the design: any client may buy any accepted product. stock_qty is the current quantity; the recipe lives in product_materials.
create table products (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('PR', 'products_code_seq'),
  sku text not null unique,
  name text not null,
  category_id uuid references categories(id) on delete set null,
  client_id uuid references clients(id) on delete set null,
  stage product_stage not null default 'sampling',
  mockup_url text,
  accepted_at timestamptz,
  unit text not null default 'pcs',
  stock_qty numeric(14,3) not null default 0,
  unit_cost numeric(14,2) not null default 0,
  selling_price numeric(14,2) not null default 0,
  min_stock numeric(14,3) not null default 0,
  status record_status not null default 'active',
  version int not null default 1,
  created_at timestamptz not null default now(),
  check (stock_qty >= 0)
);

-- THE RECIPE (bill of materials). How much of each material one unit of a product uses. Example: 1 Hoodie = 1.8 m fabric + 1 zipper + 0.05 kg thread.
create table product_materials (
  product_id uuid not null references products(id) on delete cascade,
  material_id uuid not null references materials(id) on delete restrict,
  qty_per_unit numeric(14,4) not null,
  waste_percent numeric(5,2) not null default 0,
  primary key (product_id, material_id),
  check (qty_per_unit > 0),
  check (waste_percent >= 0)
);

-- Each sample we make for a client design. The materials a sample used are taken out of stock. When the client accepts a sample, its usage per piece becomes the product recipe.
create table product_samples (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  version int not null default 1,
  sample_qty numeric(14,3) not null default 1,
  status sample_status not null default 'pending',
  made_at date not null default current_date,
  decided_at timestamptz,
  photo_url text,
  notes text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (product_id, version),
  check (sample_qty > 0)
);

-- Materials used by one sample (total for the whole sample). Recipe per piece = qty_used / sample_qty.
create table product_sample_materials (
  sample_id uuid not null references product_samples(id) on delete cascade,
  material_id uuid not null references materials(id) on delete restrict,
  qty_used numeric(14,4) not null,
  primary key (sample_id, material_id),
  check (qty_used > 0)
);

-- A supplier invoice for materials. Marking it received adds material stock.
create table purchases (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default next_code('PUR', 'purchases_code_seq'),
  supplier_id uuid not null references suppliers(id) on delete restrict,
  purchase_date date not null default current_date,
  due_date date,
  total numeric(14,2) not null default 0,
  status purchase_status not null default 'draft',
  received_at timestamptz,
  attachment_url text,
  notes text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Materials on a purchase.
create table purchase_lines (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references purchases(id) on delete cascade,
  material_id uuid not null references materials(id) on delete restrict,
  qty numeric(14,3) not null,
  unit_cost numeric(14,2) not null,
  check (qty > 0)
);

-- Sales invoices to clients. Paid / partially paid / overdue is computed from payments, not stored.
create table invoices (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default next_code('INV', 'invoices_code_seq'),
  client_id uuid not null references clients(id) on delete restrict,
  invoice_date date not null default current_date,
  due_date date,
  total numeric(14,2) not null default 0,
  notes text,
  attachment_url text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- What a client wants: products and quantities. It can be shipped all at once or in several chunks.
create table orders (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default next_code('ORD', 'orders_code_seq'),
  client_id uuid not null references clients(id) on delete restrict,
  order_date date not null default current_date,
  due_date date,
  discount_percent numeric(5,2) not null default 0,
  status order_status not null default 'open',
  notes text,
  version int not null default 1,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Quantity ordered per product. Only accepted products can be ordered. Delivered / remaining is calculated (v_order_progress).
create table order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid not null references products(id) on delete restrict,
  qty_ordered numeric(14,3) not null,
  unit_price numeric(14,2) not null,
  unique (order_id, product_id),
  check (qty_ordered > 0)
);

-- One batch sent to the client for an order (could be the whole order or just a chunk). CONFIRMING it removes the product stock AND the recipe materials for the quantity shipped. This replaces the old delivery note.
create table shipments (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default next_code('DEL', 'shipments_code_seq'),
  order_id uuid not null references orders(id) on delete restrict,
  shipment_date date not null default current_date,
  status shipment_status not null default 'draft',
  confirmed_at timestamptz,
  confirmed_by uuid references users(id) on delete set null,
  invoice_id uuid references invoices(id) on delete set null,
  notes text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- How many pieces of each ordered product go in this shipment. The sum over all confirmed shipments can never exceed the ordered quantity.
create table shipment_lines (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references shipments(id) on delete cascade,
  order_line_id uuid not null references order_lines(id) on delete restrict,
  qty numeric(14,3) not null,
  unit_cost numeric(14,2) not null default 0,
  check (qty > 0)
);

-- Money in from clients (against an invoice) or money out to suppliers (against a purchase). Exactly one of the two links is set.
create table payments (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default next_code('PAY', 'payments_code_seq'),
  invoice_id uuid references invoices(id) on delete restrict,
  purchase_id uuid references purchases(id) on delete restrict,
  payment_date date not null default current_date,
  amount numeric(14,2) not null,
  method payment_method not null default 'bank_transfer',
  bank_reference text,
  notes text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(invoice_id, purchase_id) = 1),
  check (amount > 0)
);

-- Running costs (rent, electricity...).
create table expenses (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default next_code('EXP', 'expenses_code_seq'),
  category expense_category not null,
  description text not null,
  amount numeric(14,2) not null,
  expense_date date not null default current_date,
  method payment_method not null default 'cash',
  status expense_status not null default 'paid',
  receipt_url text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (amount > 0)
);

-- Staff. An assistant who logs in is linked to their employee record through user_id, so their attendance/time is tracked.
create table employees (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('EMP', 'employees_code_seq'),
  user_id uuid unique references users(id) on delete set null,
  full_name text not null,
  email text,
  phone text,
  department text,
  position text,
  hire_date date,
  daily_rate numeric(14,2) not null default 0,
  pay_method text default 'bank_transfer',
  status record_status not null default 'active',
  version int not null default 1,
  created_at timestamptz not null default now()
);

-- One row per employee per day.
create table attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  work_date date not null,
  status attendance_status not null default 'present',
  overtime_hours numeric(5,2) not null default 0,
  approval approval_status not null default 'pending',
  approved_by uuid references users(id) on delete set null,
  approved_at timestamptz,
  unique (employee_id, work_date)
);

-- Weekly pay per employee, calculated from approved attendance.
create table payroll (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete restrict,
  week_start date not null,
  paid_days numeric(4,1) not null default 0,
  base_salary numeric(14,2) not null default 0,
  overtime_amount numeric(14,2) not null default 0,
  bonus numeric(14,2) not null default 0,
  deduction numeric(14,2) not null default 0,
  net_salary numeric(14,2) not null default 0,
  status payroll_status not null default 'draft',
  approved_by uuid references users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (employee_id, week_start)
);

-- A product can have only ONE accepted sample, even if two people click "accept" at the same moment (concurrency #6).
create unique index one_accepted_sample_per_product on product_samples (product_id) where status = 'accepted';

create view v_shipment_material_usage as
-- "How much material did each shipment use?" (confirmed shipments x current recipe)
select s.ref as shipment_ref, s.shipment_date, mt.code as material_code, mt.name as material_name, mt.unit,
       sum(sl.qty * pm.qty_per_unit * (1 + pm.waste_percent / 100)) as qty_used
from shipments s
join shipment_lines sl on sl.shipment_id = s.id
join order_lines ol on ol.id = sl.order_line_id
join product_materials pm on pm.product_id = ol.product_id
join materials mt on mt.id = pm.material_id
where s.status = 'confirmed'
group by s.ref, s.shipment_date, mt.code, mt.name, mt.unit;

create view v_order_progress as
-- Ordered / delivered / remaining per product of each order
select o.ref as order_ref, o.status as order_status, p.name as product, ol.qty_ordered,
       coalesce(sum(sl.qty) filter (where s.status = 'confirmed'), 0) as qty_delivered,
       ol.qty_ordered - coalesce(sum(sl.qty) filter (where s.status = 'confirmed'), 0) as qty_remaining
from order_lines ol
join orders o on o.id = ol.order_id
join products p on p.id = ol.product_id
left join shipment_lines sl on sl.order_line_id = ol.id
left join shipments s on s.id = sl.shipment_id
group by ol.id, o.id, p.id;

create view v_product_recipe_cost as
-- Unit cost of a product computed from its recipe and the materials' last cost
select p.id as product_id, p.code, p.name,
       sum(pm.qty_per_unit * (1 + pm.waste_percent / 100) * m.unit_cost) as recipe_cost
from products p
join product_materials pm on pm.product_id = p.id
join materials m on m.id = pm.material_id
group by p.id;

