// Single source of truth for the Twin Shop database plan.
// `node build.mjs` turns this into: database.dbml, database.json, schema.preview.sql, database.html
//
// Column format: [name, type, flags, note]
//   flags (space separated): pk | u (unique) | nn (not null) | fk=table.col | del=restrict|cascade|set_null | def=<sql default>

export const enums = {
  user_role: ['director', 'assistant'],
  record_status: ['active', 'inactive'],
  purchase_status: ['draft', 'received', 'cancelled'],
  product_stage: ['sampling', 'accepted', 'rejected'],
  sample_status: ['pending', 'accepted', 'rejected'],
  order_status: ['open', 'completed', 'cancelled'],
  shipment_status: ['draft', 'confirmed', 'cancelled'],
  payment_method: ['cash', 'bank_transfer', 'cheque', 'card'],
  expense_category: ['rent', 'electricity', 'water', 'internet_phone', 'maintenance', 'transportation', 'office_supplies', 'salaries', 'other'],
  expense_status: ['paid', 'unpaid'],
  attendance_status: ['present', 'absent', 'late', 'leave', 'holiday'],
  approval_status: ['pending', 'approved'],
  payroll_status: ['draft', 'approved', 'locked'],
}

export const groups = {
  access: { title: 'Access', color: '#7C4DFF' },
  partners: { title: 'Clients & Suppliers', color: '#2F9E8F' },
  catalog: { title: 'Materials, Products & Recipe', color: '#E08A1E' },
  samples: { title: 'Client designs & samples', color: '#C8641E' },
  purchasing: { title: 'Buying materials', color: '#3B82C4' },
  sales: { title: 'Selling products', color: '#D6457A' },
  finance: { title: 'Money', color: '#8E5BD9' },
  workforce: { title: 'Workforce', color: '#5B6B7F' },
}

const id = ['id', 'uuid', 'pk def=gen_random_uuid()']
const createdAt = ['created_at', 'timestamptz', 'nn def=now()']
const createdBy = ['created_by', 'uuid', 'fk=users.id del=set_null', 'User who recorded it']
const status = ['status', 'record_status', "nn def='active'"]
const version = ['version', 'int', 'nn def=1', 'Optimistic lock: a save only works if the version is unchanged, then it becomes +1']

export const tables = [
  // ───────── ACCESS ─────────
  {
    name: 'users', group: 'access',
    note: 'People who log in. Exactly two roles: director (full access) and assistant (many allowed). Each user has a unique human code and name.',
    cols: [id,
      ['code', 'text', 'u nn', 'Human ID shown in the app, e.g. USR-001'],
      ['full_name', 'text', 'nn'],
      ['email', 'text', 'u nn', 'Login'],
      ['password_hash', 'text', 'nn', 'bcrypt/argon2 hash, never the password'],
      ['role', 'user_role', "nn def='assistant'"],
      ['must_change_password', 'boolean', 'nn def=false', 'True for a temporary password (new account / reset): forced change at next sign-in'],
      status, version, createdAt],
  },
  {
    name: 'role_page_access', group: 'access',
    note: 'Which pages an assistant may open (edited in Users & Permissions). The director always sees everything.',
    cols: [['role', 'user_role', 'nn'], ['page', 'text', 'nn', "e.g. 'Invoices'"]],
    pk: ['role', 'page'],
  },
  {
    name: 'refresh_tokens', group: 'access',
    note: 'Login sessions (added by migration 003). One row per refresh token: lets us rotate, revoke (logout) and detect reuse. No password or token text stored.',
    cols: [['id', 'uuid', 'pk', 'Equals the "jti" claim inside the refresh token'],
      ['family_id', 'uuid', 'nn', 'All tokens of one login share it; revoking the family ends the session'],
      ['user_id', 'uuid', 'nn fk=users.id del=cascade'],
      ['expires_at', 'timestamptz', 'nn'],
      ['revoked_at', 'timestamptz', '', 'Set on logout / rotation / reuse'],
      ['replaced_by', 'uuid', '', 'The token that replaced this one'],
      ['user_agent', 'text'], ['ip', 'text'], createdAt],
  },
  {
    name: 'user_invitations', group: 'access',
    note: 'Invite by email (migration 005). The link holds a random token; only its hash is stored. Accepting it creates the user with the password they chose.',
    cols: [id,
      ['email', 'text', 'nn'], ['full_name', 'text', 'nn'],
      ['role', 'user_role', "nn def='assistant'"],
      ['token_hash', 'text', 'u nn', 'SHA-256 of the token in the link'],
      ['invited_by', 'uuid', 'fk=users.id del=set_null'],
      ['expires_at', 'timestamptz', 'nn'],
      ['accepted_at', 'timestamptz'], ['revoked_at', 'timestamptz'], createdAt],
  },

  // ───────── PARTNERS ─────────
  {
    name: 'clients', group: 'partners',
    note: 'Who buys our products.',
    cols: [id,
      ['code', 'text', 'u nn', 'CL-001'],
      ['company_name', 'text', 'nn'], ['contact_person', 'text'], ['phone', 'text'], ['email', 'text'], ['address', 'text'],
      status, version, createdAt],
  },
  {
    name: 'suppliers', group: 'partners',
    note: 'Who gives us materials (fabric, zippers, thread...).',
    cols: [id,
      ['code', 'text', 'u nn', 'SUP-001'],
      ['company_name', 'text', 'nn'], ['contact_person', 'text'], ['phone', 'text'], ['email', 'text'], ['address', 'text'],
      status, version, createdAt],
  },

  // ───────── CATALOG ─────────
  {
    name: 'categories', group: 'catalog', note: 'Product categories (Hoodies, T-shirts...).',
    cols: [id, ['code', 'text', 'u nn', 'CAT-001'], ['name', 'text', 'u nn'], ['description', 'text']],
  },
  {
    name: 'materials', group: 'catalog',
    note: 'Raw materials we buy from suppliers. stock_qty is the current quantity; it changes only when a purchase is received, a sample is made, or a shipment is confirmed.',
    cols: [id,
      ['code', 'text', 'u nn', 'MAT-001'],
      ['name', 'text', 'nn', 'Cotton fleece, Zipper, Thread...'],
      ['unit', 'text', "nn def='m'", 'm, kg, pcs, roll...'],
      ['stock_qty', 'numeric(14,3)', 'nn def=0', 'Current quantity in stock'],
      ['unit_cost', 'numeric(14,2)', 'nn def=0', 'Last purchase cost per unit'],
      ['min_stock', 'numeric(14,3)', 'nn def=0', 'Low-stock alert threshold'],
      ['supplier_id', 'uuid', 'fk=suppliers.id del=set_null', 'Main supplier (optional)'],
      status, version, createdAt],
    checks: ['stock_qty >= 0'],
  },
  {
    name: 'products', group: 'catalog',
    note: 'What we sell. Starts as a client design (stage: sampling); once a sample is accepted the product can be ordered and shipped. client_id is only the client who asked for the design: any client may buy any accepted product. stock_qty is the current quantity; the recipe lives in product_materials.',
    cols: [id,
      ['code', 'text', 'u nn', 'PR-001'],
      ['sku', 'text', 'u nn'],
      ['name', 'text', 'nn', 'Hoodie'],
      ['category_id', 'uuid', 'fk=categories.id del=set_null'],
      ['client_id', 'uuid', 'fk=clients.id del=set_null', 'Client who requested this design (optional, not a restriction)'],
      ['stage', 'product_stage', "nn def='sampling'", 'sampling until a sample is accepted'],
      ['mockup_url', 'text', '', "Client's design / mock-up file or link"],
      ['accepted_at', 'timestamptz'],
      ['unit', 'text', "nn def='pcs'"],
      ['stock_qty', 'numeric(14,3)', 'nn def=0', 'Current quantity in stock'],
      ['unit_cost', 'numeric(14,2)', 'nn def=0', 'Unit price = what one unit costs us (see v_product_recipe_cost)'],
      ['selling_price', 'numeric(14,2)', 'nn def=0', 'Price charged to clients'],
      ['min_stock', 'numeric(14,3)', 'nn def=0'],
      status, version, createdAt],
    checks: ['stock_qty >= 0'],
  },
  {
    name: 'product_materials', group: 'catalog',
    note: 'THE RECIPE (bill of materials). How much of each material one unit of a product uses. Example: 1 Hoodie = 1.8 m fabric + 1 zipper + 0.05 kg thread.',
    cols: [
      ['product_id', 'uuid', 'nn fk=products.id del=cascade'],
      ['material_id', 'uuid', 'nn fk=materials.id del=restrict'],
      ['qty_per_unit', 'numeric(14,4)', 'nn', 'Material used per 1 product'],
      ['waste_percent', 'numeric(5,2)', 'nn def=0', 'Extra loss on top (cutting waste)'],
    ],
    pk: ['product_id', 'material_id'],
    checks: ['qty_per_unit > 0', 'waste_percent >= 0'],
  },

  {
    name: 'product_samples', group: 'samples',
    note: 'Each sample we make for a client design. The materials a sample used are taken out of stock. When the client accepts a sample, its usage per piece becomes the product recipe.',
    cols: [id,
      ['product_id', 'uuid', 'nn fk=products.id del=cascade'],
      ['version', 'int', 'nn def=1', 'Sample 1, 2, 3... until the client accepts one'],
      ['sample_qty', 'numeric(14,3)', 'nn def=1', 'How many pieces this sample made'],
      ['status', 'sample_status', "nn def='pending'"],
      ['made_at', 'date', 'nn def=current_date'],
      ['decided_at', 'timestamptz', '', 'When the client accepted or rejected it'],
      ['photo_url', 'text'],
      ['notes', 'text', '', "Client's feedback"], createdBy, createdAt],
    unique: [['product_id', 'version']],
    checks: ['sample_qty > 0'],
  },
  {
    name: 'product_sample_materials', group: 'samples',
    note: 'Materials used by one sample (total for the whole sample). Recipe per piece = qty_used / sample_qty.',
    cols: [
      ['sample_id', 'uuid', 'nn fk=product_samples.id del=cascade'],
      ['material_id', 'uuid', 'nn fk=materials.id del=restrict'],
      ['qty_used', 'numeric(14,4)', 'nn', 'Total used for the whole sample'],
    ],
    pk: ['sample_id', 'material_id'],
    checks: ['qty_used > 0'],
  },

  // ───────── PURCHASING ─────────
  {
    name: 'purchases', group: 'purchasing',
    note: 'A supplier invoice for materials. Marking it received adds material stock.',
    cols: [id,
      ['ref', 'text', 'u nn', 'PUR-001'],
      ['supplier_id', 'uuid', 'nn fk=suppliers.id del=restrict'],
      ['purchase_date', 'date', 'nn def=current_date'],
      ['due_date', 'date'],
      ['total', 'numeric(14,2)', 'nn def=0'],
      ['status', 'purchase_status', "nn def='draft'"],
      ['received_at', 'timestamptz'],
      ['attachment_url', 'text', 'Scanned supplier invoice'],
      ['notes', 'text'], createdBy, createdAt],
  },
  {
    name: 'purchase_lines', group: 'purchasing', note: 'Materials on a purchase.',
    cols: [id,
      ['purchase_id', 'uuid', 'nn fk=purchases.id del=cascade'],
      ['material_id', 'uuid', 'nn fk=materials.id del=restrict'],
      ['qty', 'numeric(14,3)', 'nn'],
      ['unit_cost', 'numeric(14,2)', 'nn', 'Price paid per unit']],
    checks: ['qty > 0'],
  },

  // ───────── SALES ─────────
  {
    name: 'invoices', group: 'sales',
    note: 'Sales invoices to clients. Paid / partially paid / overdue is computed from payments, not stored.',
    cols: [id,
      ['ref', 'text', 'u nn', 'INV-001'],
      ['client_id', 'uuid', 'nn fk=clients.id del=restrict'],
      ['invoice_date', 'date', 'nn def=current_date'],
      ['due_date', 'date'],
      ['total', 'numeric(14,2)', 'nn def=0'],
      ['notes', 'text'], ['attachment_url', 'text'], createdBy, createdAt],
  },
  {
    name: 'orders', group: 'sales',
    note: 'What a client wants: products and quantities. It can be shipped all at once or in several chunks.',
    cols: [id,
      ['ref', 'text', 'u nn', 'ORD-001'],
      ['client_id', 'uuid', 'nn fk=clients.id del=restrict'],
      ['order_date', 'date', 'nn def=current_date'],
      ['due_date', 'date', '', 'Date the client wants it'],
      ['discount_percent', 'numeric(5,2)', 'nn def=0'],
      ['status', 'order_status', "nn def='open'"],
      ['notes', 'text'], version, createdBy, createdAt],
  },
  {
    name: 'order_lines', group: 'sales',
    note: 'Quantity ordered per product. Only accepted products can be ordered. Delivered / remaining is calculated (v_order_progress).',
    cols: [id,
      ['order_id', 'uuid', 'nn fk=orders.id del=cascade'],
      ['product_id', 'uuid', 'nn fk=products.id del=restrict'],
      ['qty_ordered', 'numeric(14,3)', 'nn', 'How much the client wants'],
      ['unit_price', 'numeric(14,2)', 'nn', 'Agreed price per piece']],
    unique: [['order_id', 'product_id']],
    checks: ['qty_ordered > 0'],
  },
  {
    name: 'shipments', group: 'sales',
    note: 'One batch sent to the client for an order (could be the whole order or just a chunk). CONFIRMING it removes the product stock AND the recipe materials for the quantity shipped. This replaces the old delivery note.',
    cols: [id,
      ['ref', 'text', 'u nn', 'DEL-001'],
      ['order_id', 'uuid', 'nn fk=orders.id del=restrict'],
      ['shipment_date', 'date', 'nn def=current_date'],
      ['status', 'shipment_status', "nn def='draft'"],
      ['confirmed_at', 'timestamptz'],
      ['confirmed_by', 'uuid', 'fk=users.id del=set_null'],
      ['invoice_id', 'uuid', 'fk=invoices.id del=set_null', 'Invoice this shipment is billed on'],
      ['notes', 'text'], createdBy, createdAt],
  },
  {
    name: 'shipment_lines', group: 'sales',
    note: 'How many pieces of each ordered product go in this shipment. The sum over all confirmed shipments can never exceed the ordered quantity.',
    cols: [id,
      ['shipment_id', 'uuid', 'nn fk=shipments.id del=cascade'],
      ['order_line_id', 'uuid', 'nn fk=order_lines.id del=restrict'],
      ['qty', 'numeric(14,3)', 'nn', 'Pieces sent in this shipment'],
      ['unit_cost', 'numeric(14,2)', 'nn def=0', 'Cost snapshot (for profit reports)']],
    checks: ['qty > 0'],
  },

  // ───────── FINANCE ─────────
  {
    name: 'payments', group: 'finance',
    note: 'Money in from clients (against an invoice) or money out to suppliers (against a purchase). Exactly one of the two links is set.',
    cols: [id,
      ['ref', 'text', 'u nn', 'PAY-001'],
      ['invoice_id', 'uuid', 'fk=invoices.id del=restrict', 'Client payment'],
      ['purchase_id', 'uuid', 'fk=purchases.id del=restrict', 'Supplier payment'],
      ['payment_date', 'date', 'nn def=current_date'],
      ['amount', 'numeric(14,2)', 'nn'],
      ['method', 'payment_method', "nn def='bank_transfer'"],
      ['bank_reference', 'text'], ['notes', 'text'], createdBy, createdAt],
    checks: ['num_nonnulls(invoice_id, purchase_id) = 1', 'amount > 0'],
  },
  {
    name: 'expenses', group: 'finance', note: 'Running costs (rent, electricity...).',
    cols: [id,
      ['ref', 'text', 'u nn', 'EXP-001'],
      ['category', 'expense_category', 'nn'],
      ['description', 'text', 'nn'],
      ['amount', 'numeric(14,2)', 'nn'],
      ['expense_date', 'date', 'nn def=current_date'],
      ['method', 'payment_method', "nn def='cash'"],
      ['status', 'expense_status', "nn def='paid'"],
      ['receipt_url', 'text'], createdBy, createdAt],
    checks: ['amount > 0'],
  },

  // ───────── WORKFORCE ─────────
  {
    name: 'employees', group: 'workforce',
    note: 'Staff. An assistant who logs in is linked to their employee record through user_id, so their attendance/time is tracked.',
    cols: [id,
      ['code', 'text', 'u nn', 'EMP-001'],
      ['user_id', 'uuid', 'u fk=users.id del=set_null', 'Only when this employee also has a login'],
      ['full_name', 'text', 'nn'], ['email', 'text'], ['phone', 'text'],
      ['department', 'text'], ['position', 'text'],
      ['hire_date', 'date'],
      ['daily_rate', 'numeric(14,2)', 'nn def=0', 'Salary per day'],
      ['pay_method', 'text', "def='bank_transfer'"],
      status, version, createdAt],
  },
  {
    name: 'attendance', group: 'workforce', note: 'One row per employee per day.',
    cols: [id,
      ['employee_id', 'uuid', 'nn fk=employees.id del=cascade'],
      ['work_date', 'date', 'nn'],
      ['status', 'attendance_status', "nn def='present'"],
      ['overtime_hours', 'numeric(5,2)', 'nn def=0'],
      ['approval', 'approval_status', "nn def='pending'"],
      ['approved_by', 'uuid', 'fk=users.id del=set_null'],
      ['approved_at', 'timestamptz']],
    unique: [['employee_id', 'work_date']],
  },
  {
    name: 'payroll', group: 'workforce', note: 'Weekly pay per employee, calculated from approved attendance.',
    cols: [id,
      ['employee_id', 'uuid', 'nn fk=employees.id del=restrict'],
      ['week_start', 'date', 'nn', 'Monday of the week'],
      ['paid_days', 'numeric(4,1)', 'nn def=0'],
      ['base_salary', 'numeric(14,2)', 'nn def=0'],
      ['overtime_amount', 'numeric(14,2)', 'nn def=0'],
      ['bonus', 'numeric(14,2)', 'nn def=0'],
      ['deduction', 'numeric(14,2)', 'nn def=0'],
      ['net_salary', 'numeric(14,2)', 'nn def=0'],
      ['status', 'payroll_status', "nn def='draft'"],
      ['approved_by', 'uuid', 'fk=users.id del=set_null'],
      ['approved_at', 'timestamptz'], createdAt],
    unique: [['employee_id', 'week_start']],
  },


]

export const views = {
  v_shipment_material_usage: `-- "How much material did each shipment use?" (confirmed shipments x current recipe)
select s.ref as shipment_ref, s.shipment_date, mt.code as material_code, mt.name as material_name, mt.unit,
       sum(sl.qty * pm.qty_per_unit * (1 + pm.waste_percent / 100)) as qty_used
from shipments s
join shipment_lines sl on sl.shipment_id = s.id
join order_lines ol on ol.id = sl.order_line_id
join product_materials pm on pm.product_id = ol.product_id
join materials mt on mt.id = pm.material_id
where s.status = 'confirmed'
group by s.ref, s.shipment_date, mt.code, mt.name, mt.unit`,
  v_order_progress: `-- Ordered / delivered / remaining per product of each order
select o.ref as order_ref, o.status as order_status, p.name as product, ol.qty_ordered,
       coalesce(sum(sl.qty) filter (where s.status = 'confirmed'), 0) as qty_delivered,
       ol.qty_ordered - coalesce(sum(sl.qty) filter (where s.status = 'confirmed'), 0) as qty_remaining
from order_lines ol
join orders o on o.id = ol.order_id
join products p on p.id = ol.product_id
left join shipment_lines sl on sl.order_line_id = ol.id
left join shipments s on s.id = sl.shipment_id
group by ol.id, o.id, p.id`,
  v_product_recipe_cost: `-- Unit cost of a product computed from its recipe and the materials' last cost
select p.id as product_id, p.code, p.name,
       sum(pm.qty_per_unit * (1 + pm.waste_percent / 100) * m.unit_cost) as recipe_cost
from products p
join product_materials pm on pm.product_id = p.id
join materials m on m.id = pm.material_id
group by p.id`,
}

export const rules = [
  'A client sends a design. It becomes a product with stage "sampling" (client_id only records who asked; any client can buy any accepted product).',
  'Each sample we make is recorded with the materials it used (product_samples + product_sample_materials). Making a sample takes those materials out of stock.',
  'If the client rejects a sample we make a new version. When one is accepted, the product becomes "accepted" and its recipe (product_materials) is saved: material per piece = qty_used / sample_qty.',
  'A client orders quantities of accepted products (orders + order_lines).',
  'An order can be shipped all at once or in chunks. Each shipment lists how many pieces of each ordered product it carries.',
  'Confirming a shipment runs in ONE transaction: products.stock_qty -qty and, for every material in the recipe, materials.stock_qty -(qty x qty_per_unit x (1 + waste%)). It is refused if it would ship more than the quantity still remaining on the order.',
  'Cancelling a confirmed shipment puts the same quantities back. v_order_progress shows ordered / delivered / remaining; v_shipment_material_usage shows the material each shipment used (calculated with the CURRENT recipe).',
  'Receiving a purchase from a supplier adds each purchase line quantity to materials.stock_qty. Low-stock alerts compare stock_qty with min_stock.',
  'Invoice status (paid, partially paid, unpaid, overdue) is calculated from payments versus invoice total and due date.',
  'Stock can never go below zero: products.stock_qty and materials.stock_qty have CHECK (stock_qty >= 0), and every change is one atomic UPDATE ... WHERE stock_qty >= qty. (Assumption: tell us if negative stock should be allowed.)',
  'Concurrency: every action that changes stock, money or a one-time status runs in a transaction, locks the rows it depends on in a fixed order (sorted by id) and uses status guards (UPDATE ... WHERE status = draft). See the Concurrency section: 12 places.',
  'Codes (USR-001, INV-001, ORD-001...) are generated by the database from sequences through next_code(), never by "highest + 1" in the app.',
  'Records people edit by hand carry a version number; a save is accepted only if the version has not changed (otherwise: "someone else changed this, reload").',
  'Only two roles exist: director and assistant. Every user has a unique code (USR-001...) and name; an assistant can be linked to an employee record for attendance.',
]

export const example = {
  title: 'Worked example: a client orders 100 hoodies, shipped in two chunks',
  recipe: { product: 'Hoodie', perUnit: [['Cotton fleece', 1.8, 'm'], ['Zipper', 1, 'pcs'], ['Thread', 0.05, 'kg']] },
  orderQty: 100,
  firstShipment: 40,
}

// ───────── Codes generated by the database (never "max + 1" in the app) ─────────
// table -> [column, prefix]. build.mjs creates <table>_code_seq and sets the column default to next_code(prefix, seq).
export const codeColumns = {
  users: ['code', 'USR'], clients: ['code', 'CL'], suppliers: ['code', 'SUP'], categories: ['code', 'CAT'],
  materials: ['code', 'MAT'], products: ['code', 'PR'], employees: ['code', 'EMP'],
  purchases: ['ref', 'PUR'], invoices: ['ref', 'INV'], orders: ['ref', 'ORD'],
  shipments: ['ref', 'DEL'], payments: ['ref', 'PAY'], expenses: ['ref', 'EXP'],
}

export const functions = {
  next_code: `-- 'USR', 'user_code_seq'  ->  USR-001, USR-002 ... (never repeats, even when two people create a record at the same instant)
create function next_code(prefix text, seq regclass) returns text language sql as $$
  select prefix || '-' || lpad(n::text, greatest(3, length(n::text)), '0') from (select nextval(seq) as n) s
$$`,
}

// Rules that are not plain columns.
export const extraSql = [
  {
    name: 'one_accepted_sample_per_product',
    note: 'A product can have only ONE accepted sample, even if two people click "accept" at the same moment (concurrency #6).',
    sql: "create unique index one_accepted_sample_per_product on product_samples (product_id) where status = 'accepted'",
  },
]

// ───────── Concurrency: places where two people acting at the same moment could cause trouble ─────────
export const concurrency = {
  intro: 'A race condition happens when two people act at the same instant and both read the same old value (the bank withdrawal, the last cinema ticket). Every place below is protected with a transaction plus one of these tools: an atomic UPDATE with a condition, a row lock (SELECT ... FOR UPDATE, always in sorted id order to avoid deadlocks), a status guard (UPDATE ... WHERE status = \'draft\'), a database sequence, or a version check.',
  groups: [
    { title: 'Shared stock numbers', items: [
      { n: 1, where: 'Confirm a shipment', problem: 'Two shipments both read stock 100 and both ship 80. The order can also be over-shipped.', fix: 'Atomic stock update (UPDATE ... SET stock_qty = stock_qty - X WHERE stock_qty >= X); lock the product, material and order rows', risk: 'High' },
      { n: 2, where: 'Cancel a shipment', problem: 'A double click or two people cancelling puts the stock back twice.', fix: 'Status guard (only if still confirmed)', risk: 'High' },
      { n: 3, where: 'Make a sample', problem: 'Two samples use the same fabric at once: the same overselling problem.', fix: 'Atomic stock update', risk: 'High' },
      { n: 4, where: 'Receive a purchase', problem: 'Receiving twice adds the stock twice.', fix: 'Status guard (only if still draft)', risk: 'Medium' },
      { n: 5, where: 'Manual stock adjustment', problem: 'Without a ledger, two people typing a new quantity overwrite each other.', fix: 'Change by "add or subtract X", never "set to X"', risk: 'Medium' },
    ] },
    { title: 'One-time decisions', items: [
      { n: 6, where: 'Accept a sample', problem: 'Two versions get accepted at once, or the recipe is saved twice.', fix: 'Lock the product row; partial unique index allows one accepted sample', risk: 'Medium' },
      { n: 7, where: 'Bill shipments on an invoice', problem: 'Two invoices charge the same shipment.', fix: 'Update invoice_id only if it is still empty', risk: 'Medium' },
    ] },
    { title: 'Money', items: [
      { n: 8, where: 'Register a payment', problem: 'Two payments each see "500 remaining" and together overpay.', fix: 'Lock the invoice or purchase row, then re-check what remains', risk: 'High' },
      { n: 9, where: 'Weekly payroll', problem: 'Payroll is calculated while attendance is still being approved or changed.', fix: 'Lock the week once payroll is generated', risk: 'Medium' },
    ] },
    { title: 'Numbering and editing', items: [
      { n: 10, where: 'Codes (INV-001, ORD-001, USR-004...)', problem: '"Take the highest number plus one" gives two people the same number.', fix: 'Database sequences + next_code() column defaults', risk: 'High' },
      { n: 11, where: 'Editing a record', problem: 'Two people save the same client, product or price, and the second silently erases the first.', fix: 'version column: save only if the version is unchanged, then +1', risk: 'Medium' },
      { n: 12, where: 'Recipe edited while a shipment is confirmed', problem: 'The shipment deducts materials using a half-changed recipe.', fix: 'Lock the product row in both actions', risk: 'Low' },
    ] },
  ],
  alreadyProtected: [
    'Duplicate attendance rows for the same employee and day (unique rule).',
    'Duplicate payroll rows for the same week (unique rule).',
    'Duplicate emails and duplicate codes (unique rules reject the second one with an error).',
    'Negative stock (CHECK stock_qty >= 0) - assumption, see the note below.',
  ],
  caveat: 'You have one Director and a few Assistants, so most of these will be rare. Several can still happen with a double click, and the money ones (#8) and the numbering one (#10) deserve the most care. ASSUMPTION: stock may not go below zero, so a shipment with too little stock is refused. If you want it allowed with a warning, remove the two CHECK (stock_qty >= 0) rules.',
}
