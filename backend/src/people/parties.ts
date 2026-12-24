import { Router, type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { allowedPages } from '../assistant/access'
import { authenticateToken } from '../auth/middleware'
import { query } from '../db/pool'

// Clients and Suppliers: the real tables (same columns). Every route needs a signed-in user who may open the page (the same rule as the sidebar),
// is rate limited per person, and the list is paginated by the server so the page never loads every row at once.
// `table` and `page` come from the two calls at the bottom (never from the request), so they are safe to put in the SQL.

export const fail = (res: Response, status: number, code: string, message: string) => res.status(status).json({ error: { code, message } })
const tooMany = (_req: Request, res: Response) => fail(res, 429, 'RATE_LIMITED', 'Too many requests, slow down a little.')
const perUser = { keyGenerator: (req: Request) => req.user?.sub ?? 'anon', validate: { keyGeneratorIpFallback: false }, standardHeaders: true, legacyHeaders: false, handler: tooMany } as const
export const readLimit = () => rateLimit({ ...perUser, windowMs: 60_000, limit: 120 })
export const writeLimit = () => rateLimit({ ...perUser, windowMs: 60_000, limit: 20 })

/** Who may use an endpoint: someone who may open at least one of these pages. */
export const needs = (pages: string[]) => async (req: Request, res: Response, next: () => void) => {
  const mine = await allowedPages({ user: req.user! })
  return pages.some((p) => mine.includes(p)) ? next() : fail(res, 403, 'FORBIDDEN', 'You do not have access to this')
}

/** Soft delete: the row stays in the table with deleted = true (and who / when); every list ignores it. Returns false when there is no such live row. */
export async function softDelete(table: string, code: string, userId: string) {
  return (await query(`update ${table} set deleted = true, deleted_at = now(), deleted_by = $2 where code = $1 and not deleted`, [code, userId])).rowCount === 1
}
export const text = (max: number) => z.string().trim().max(max)
/** A small picture the user uploaded (the browser resizes it first). null = remove it, undefined = unchanged. */
export const avatarImage = z.string().regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/).max(120_000).nullable().optional()
export const listQuery = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(8),
  q: z.string().trim().max(100).default(''),
  status: z.enum(['Active', 'Inactive', '']).default(''),
})
const yesNo = z.enum(['yes', 'no', '']).default('')
const day = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).default('')
const amount = z.union([z.literal(''), z.string().regex(/^\d{1,9}(\.\d{1,2})?$/)]).default('')
const word = z.string().trim().max(80).default('')
/** The extra ways to narrow a list (what each table stores): every list reads the ones that fit it and ignores the rest. */
export const extraQuery = z.object({
  from: day, to: day, // created on / hired on / dated between
  phone: yesNo, email: yesNo, address: yesNo, // has this contact detail
  activity: yesNo, // client: has deliveries · supplier: has purchases
  overtime: yesNo, // employee works overtime
  position: word, color: word, category: word, unit: word, supplier: word, product: word,
  level: z.enum(['low', 'out', 'ok', '']).default(''), // stock level
  min: amount, max: amount, // price / salary range
  flat: z.enum(['1', '']).default(''), // products: one row per colour (the default is one row per product)
})
/** Builds the WHERE of a list step by step: every filter that is set adds a condition with its own $n placeholder. */
export function conditions(base: string, baseArgs: unknown[]) {
  let where = base
  const args = [...baseArgs]
  return {
    args,
    get where() { return where },
    /** `?` in the SQL is replaced by the value; nothing happens when the value is empty */
    value(sql: string, v: string) { if (!v) return; args.push(v); where += ` and (${sql.replace(/\?/g, `$${args.length}`)})` },
    /** yes = the SQL is true, no = it is not */
    flag(sql: string, v: string) { if (v === 'yes') where += ` and coalesce((${sql}), false)`; else if (v === 'no') where += ` and not coalesce((${sql}), false)` },
    raw(sql: string) { where += ` and (${sql})` },
    limit: () => `limit $${args.length + 1} offset $${args.length + 2}`,
  }
}
export const likeOf = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
export const dbError = (res: Response, err: unknown, what: string) => {
  console.error(`[${what}] failed:`, (err as Error).message)
  return fail(res, 500, 'SERVER_ERROR', 'Something went wrong')
}

const COLUMNS = `code as id, company_name as name, coalesce(contact_person, '') as contact, coalesce(phone, '') as phone, coalesce(email, '') as email,
  coalesce(address, '') as address, initcap(status::text) as status, avatar_seed as "avatarSeed", avatar_image as "avatarImage", version, created_at as "createdAt"`

const body = z.object({
  name: text(120).min(1),
  contact: text(120).min(1),
  phone: text(40).min(1),
  // Optional: clients have no email any more; when it is left out, the saved one is kept.
  email: z.union([z.literal(''), z.string().trim().toLowerCase().email().max(254)]).optional(),
  address: text(250).min(1),
  status: z.enum(['Active', 'Inactive']).default('Active'),
  avatarSeed: text(80).nullable().optional(),
  avatarImage,
})
const BAD = 'Name, contact, phone and address are required, and an email must be valid'

export function partyRouter(table: 'clients' | 'suppliers', page: string, lookupPages: string[]) {
  // a supplier also carries what we bought from it (material purchases): the page shows it as "Purchases"
  const COLS = table === 'suppliers' ? `${COLUMNS}, coalesce((select sum(mp.qty * mp.unit_price) from material_purchases mp where mp.supplier_id = suppliers.id and not mp.deleted), 0)::float8 as "materialsTotal", coalesce((select sum(least(mp.paid, round((mp.qty * mp.unit_price)::numeric, 2))) from material_purchases mp where mp.supplier_id = suppliers.id and not mp.deleted), 0)::float8 as "materialsPaid"` : COLUMNS
  const router = Router()
  router.use(authenticateToken)
  const log = `[${table}]`
  const read = readLimit()
  const write = writeLimit()

  // GET /api/<table>?page=1&pageSize=8&q=&status=   -> one page + the totals
  router.get('/', read, needs([page]), async (req, res) => {
    const p = listQuery.safeParse(req.query)
    if (!p.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid page, size or filter')
    const { page: n, pageSize, q, status } = p.data
    const x = extraQuery.safeParse(req.query)
    if (!x.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid filter')
    const c = conditions("not deleted and ($1 = '' or company_name ilike $2 or contact_person ilike $2 or phone ilike $2 or email ilike $2 or code ilike $2) and ($3 = '' or status = lower($3)::record_status)", [q, likeOf(q), status])
    c.flag("coalesce(phone, '') <> ''", x.data.phone)
    c.flag("coalesce(email, '') <> ''", x.data.email)
    c.flag("coalesce(address, '') <> ''", x.data.address)
    c.flag(table === 'clients' ? `exists (select 1 from deliveries d where d.client_id = clients.id and not d.deleted)` : `exists (select 1 from material_purchases mp where mp.supplier_id = suppliers.id and not mp.deleted)`, x.data.activity)
    c.value('created_at::date >= ?::date', x.data.from)
    c.value('created_at::date <= ?::date', x.data.to)
    try {
      const total = (await query<{ n: number }>(`select count(*)::int as n from ${table} where ${c.where}`, c.args)).rows[0].n
      const pages = Math.max(1, Math.ceil(total / pageSize))
      const current = Math.min(n, pages)
      const { rows } = await query(`select ${COLS} from ${table} where ${c.where} order by created_at desc, code desc ${c.limit()}`, [...c.args, pageSize, (current - 1) * pageSize])
      res.json({ items: rows, total, page: current, pageSize, pages })
    } catch (err) { dbError(res, err, `${table} list`) }
  })

  // GET /api/<table>/lookup -> id, name, status and the contact lines of every row (small, no picture), for the drop-downs and pickers of other pages
  router.get('/lookup', read, needs(lookupPages), async (_req, res) => {
    try {
      const { rows } = await query(`select code as id, company_name as name, coalesce(contact_person, '') as contact, coalesce(phone, '') as phone, coalesce(email, '') as email, coalesce(address, '') as address, initcap(status::text) as status from ${table} where not deleted order by company_name limit 2000`)
      res.json({ items: rows })
    } catch (err) { dbError(res, err, `${table} lookup`) }
  })

  // GET /api/suppliers/:code/purchases -> every material bought from this supplier (newest first)
  if (table === 'suppliers') router.get('/:code/purchases', read, needs([page, 'Stock Overview']), async (req, res) => {
    try {
      const { rows } = await query(
        `select p.code as id, to_char(p.purchase_date, 'YYYY-MM-DD') as date, m.name as material, p.qty::float8 as qty, p.unit, p.unit_price::float8 as "unitPrice", (p.qty * p.unit_price)::float8 as total, p.paid::float8 as paid,
                case when p.paid >= round((p.qty * p.unit_price)::numeric, 2) then 'Paid' when p.paid > 0 then 'Partially Paid' else 'Unpaid' end as status
           from material_purchases p join suppliers s on s.id = p.supplier_id join materials m on m.id = p.material_id
          where s.code = $1 and not p.deleted order by p.purchase_date desc, p.created_at desc limit 500`, [String(req.params.code)])
      res.json({ items: rows })
    } catch (err) { dbError(res, err, 'supplier purchases') }
  })

  // POST /api/<table>
  router.post('/', write, needs([page]), async (req, res) => {
    const b = body.safeParse(req.body)
    if (!b.success) return fail(res, 400, 'BAD_REQUEST', BAD)
    const d = b.data
    try {
      const { rows } = await query(
        `insert into ${table} (company_name, contact_person, phone, email, address, status, avatar_seed, avatar_image, created_by)
         values ($1,$2,nullif($3,''),nullif($4,''),nullif($5,''),lower($6)::record_status,$7,$8,$9) returning ${COLS}`,
        [d.name, d.contact, d.phone, d.email ?? null, d.address, d.status, d.avatarSeed ?? null, d.avatarImage ?? null, req.user!.sub])
      console.log(`${log} ${req.user!.code} created ${rows[0].id}`)
      res.status(201).json({ client: rows[0], row: rows[0] })
    } catch (err) { dbError(res, err, `${table} create`) }
  })

  // PATCH /api/<table>/:code  { ...fields, version }  (version = the one the screen showed: two people cannot overwrite each other silently)
  router.patch('/:code', write, needs([page]), async (req, res) => {
    const b = body.extend({ version: z.number().int().positive() }).safeParse(req.body)
    if (!b.success) return fail(res, 400, 'BAD_REQUEST', BAD)
    const d = b.data
    const code = String(req.params.code)
    try {
      const { rows } = await query(
        `update ${table} set company_name=$1, contact_person=$2, phone=nullif($3,''), email = case when $4::text is null then email else nullif($4,'') end, address=nullif($5,''), status=lower($6)::record_status,
                avatar_seed = coalesce($7, avatar_seed),
                avatar_image = case when $9::boolean then $8 else avatar_image end,
                version = version + 1, updated_at = now()
          where code = $10 and version = $11 and not deleted returning ${COLS}`,
        [d.name, d.contact, d.phone, d.email ?? null, d.address, d.status, d.avatarSeed ?? null, d.avatarImage ?? null, d.avatarImage !== undefined, code, d.version])
      if (rows[0]) { console.log(`${log} ${req.user!.code} updated ${rows[0].id}`); return res.json({ client: rows[0], row: rows[0] }) }
      const exists = (await query(`select 1 from ${table} where code = $1 and not deleted`, [code])).rows.length > 0
      return exists ? fail(res, 409, 'VERSION_CONFLICT', 'This record was changed by someone else. Reload and try again.') : fail(res, 404, 'NOT_FOUND', 'Not found')
    } catch (err) { dbError(res, err, `${table} update`) }
  })

  // DELETE /api/<table>/:code  -> soft delete: the row stays in the database with deleted = true and disappears from every list
  router.delete('/:code', write, needs([page]), async (req, res) => {
    const code = String(req.params.code)
    try {
      const used = table === 'clients'
        ? await query('select 1 from deliveries d join clients c on c.id = d.client_id where c.code = $1 and not d.deleted limit 1', [code])
        : await query('select 1 from material_purchases p join suppliers s on s.id = p.supplier_id where s.code = $1 and not p.deleted limit 1', [code])
      if (used.rows.length) return fail(res, 409, 'IN_USE', table === 'clients' ? 'This client still has deliveries. Delete them first.' : 'This supplier still has purchases, so it cannot be deleted.')
      if (!(await softDelete(table, code, req.user!.sub))) return fail(res, 404, 'NOT_FOUND', 'Not found')
      console.log(`${log} ${req.user!.code} deleted ${code}`)
      res.json({ ok: true })
    } catch (err) { dbError(res, err, `${table} delete`) }
  })
  return router
}

export const clientsRouter = partyRouter('clients', 'Clients', ['Clients', 'Deliveries', 'Invoices', 'Payments', 'Dashboard', 'Financial Reports'])
export const suppliersRouter = partyRouter('suppliers', 'Suppliers', ['Suppliers', 'Products', 'Invoices', 'Payments', 'Stock Overview', 'Dashboard', 'Financial Reports'])
