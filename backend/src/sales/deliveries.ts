import { Router } from 'express'
import { z } from 'zod'
import { authenticateToken } from '../auth/middleware'
import { pool, query } from '../db/pool'
import { dbError, fail, likeOf, needs, readLimit, text, writeLimit } from '../people/parties'

// Deliveries: goods leaving for a client on a day (and time). On the way -> Delivered (stock goes out, in one transaction).
export const deliveriesRouter = Router()
deliveriesRouter.use(authenticateToken)
const read = readLimit()
const write = writeLimit()

const LINES = `coalesce((select json_agg(json_build_object('product', p.code, 'qty', l.qty::float8, 'price', l.unit_price::float8) order by l.position)
                           from delivery_lines l join products p on p.id = l.product_id where l.delivery_id = d.id), '[]')`
const COLUMNS = `d.code as id, c.code as party, c.company_name as "partyName", to_char(d.delivery_date, 'YYYY-MM-DD') as date, to_char(d.delivery_time, 'HH24:MI') as time,
  d.discount_percent::float8 as discount, coalesce(d.notes, '') as notes, (d.status = 'delivered') as confirmed, ${LINES} as lines,
  round((select coalesce(sum(l.qty * l.unit_price), 0) from delivery_lines l where l.delivery_id = d.id) * (1 - d.discount_percent / 100), 2)::float8 as total,
  d.version, d.created_at as "createdAt"`
const FROM = 'from deliveries d join clients c on c.id = d.client_id'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const body = z.object({
  client: text(30).min(1),
  date,
  time: z.union([z.literal(''), z.string().regex(/^\d{2}:\d{2}$/)]).default(''),
  discount: z.number().min(0).max(100).default(0),
  notes: text(500).default(''),
  lines: z.array(z.object({ product: text(30).min(1), qty: z.number().positive().max(10_000_000), price: z.number().min(0).max(10_000_000) })).min(1).max(100),
})
const BAD = 'Choose a client, a date and at least one product with a quantity and a price'
const listQuery = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(8),
  q: z.string().trim().max(100).default(''),
  status: z.enum(['On the way', 'Delivered', '']).default(''),
  client: z.string().trim().max(30).default(''),
  product: z.string().trim().max(30).default(''), // only deliveries that carry this product (its code)
  from: date.or(z.literal('')).default(''),
  to: date.or(z.literal('')).default(''),
})
const one = async (code: string) => (await query(`select ${COLUMNS} ${FROM} where d.code = $1 and not d.deleted`, [code])).rows[0]

/** Links the lines to the products; fails (returns the missing code) if a product does not exist. */
async function insertLines(client: import('pg').PoolClient, deliveryId: string, lines: z.infer<typeof body>['lines']): Promise<string | null> {
  const codes = [...new Set(lines.map((l) => l.product))]
  const { rows } = await client.query('select id, code from products where code = any($1::text[]) and not deleted', [codes])
  const ids = new Map(rows.map((r) => [r.code as string, r.id as string]))
  const missing = codes.find((c) => !ids.has(c))
  if (missing) return missing
  for (const [i, l] of lines.entries()) await client.query('insert into delivery_lines (delivery_id, product_id, position, qty, unit_price) values ($1,$2,$3,$4,$5)', [deliveryId, ids.get(l.product), i, l.qty, l.price])
  return null
}

/** A delivery may not ask for more of a product than the stock holds: returns the message of the first product that is short (nothing if all is available). */
async function shortage(client: import('pg').PoolClient, lines: z.infer<typeof body>['lines']): Promise<string | null> {
  const want = new Map<string, number>()
  for (const l of lines) want.set(l.product, (want.get(l.product) ?? 0) + l.qty)
  const { rows } = await client.query('select code, name, stock_qty::float8 as stock from products where code = any($1::text[]) and not deleted', [[...want.keys()]])
  for (const r of rows as { code: string; name: string; stock: number }[]) {
    const have = Math.max(0, r.stock)
    if (have < (want.get(r.code) ?? 0)) return have <= 0 ? `${r.name} is out of stock.` : `Not enough stock of ${r.name}: only ${have} in stock.`
  }
  return null
}

// GET /api/deliveries?page&pageSize&q&status&client&from&to
deliveriesRouter.get('/', read, needs(['Deliveries']), async (req, res) => {
  const p = listQuery.safeParse(req.query)
  if (!p.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid page, size or filter')
  const { page, pageSize, q, status, client, product, from, to } = p.data
  const where = `not d.deleted and ($1 = '' or d.code ilike $2 or c.company_name ilike $2 or d.notes ilike $2 or exists (select 1 from delivery_lines l join products pr on pr.id = l.product_id where l.delivery_id = d.id and (pr.name ilike $2 or pr.sku ilike $2)))
    and ($3 = '' or d.status = case $3 when 'Delivered' then 'delivered' else 'on_the_way' end) and ($4 = '' or c.code = $4)
    and ($5 = '' or d.delivery_date >= $5::date) and ($6 = '' or d.delivery_date <= $6::date)
    and ($7 = '' or exists (select 1 from delivery_lines l2 join products p2 on p2.id = l2.product_id where l2.delivery_id = d.id and p2.code = $7))`
  const args = [q, likeOf(q), status, client, from, to, product]
  try {
    const total = (await query<{ n: number }>(`select count(*)::int as n ${FROM} where ${where}`, args)).rows[0].n
    const pages = Math.max(1, Math.ceil(total / pageSize))
    const current = Math.min(page, pages)
    const { rows } = await query(`select ${COLUMNS} ${FROM} where ${where} order by d.delivery_date desc, d.delivery_time desc nulls last, d.code desc limit $8 offset $9`, [...args, pageSize, (current - 1) * pageSize])
    res.json({ items: rows, total, page: current, pageSize, pages })
  } catch (err) { dbError(res, err, 'deliveries list') }
})

// GET /api/deliveries/recent -> the last 120 days, for the dashboard, client profiles and invoice linking
deliveriesRouter.get('/recent', read, needs(['Deliveries', 'Invoices', 'Payments', 'Clients', 'Dashboard', 'Financial Reports']), async (_req, res) => {
  try {
    const { rows } = await query(`select ${COLUMNS} ${FROM} where not d.deleted and d.delivery_date >= current_date - 120 order by d.delivery_date desc, d.code desc limit 2000`)
    res.json({ items: rows })
  } catch (err) { dbError(res, err, 'deliveries recent') }
})

deliveriesRouter.post('/', write, needs(['Deliveries']), async (req, res) => {
  const b = body.safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', BAD)
  const d = b.data
  const client = await pool.connect()
  try {
    await client.query('begin')
    const c = await client.query("select id from clients where code = $1 and status = 'active' and not deleted", [d.client])
    if (!c.rows[0]) { await client.query('rollback'); return fail(res, 400, 'BAD_CLIENT', 'Choose an active client') }
    const short = await shortage(client, d.lines)
    if (short) { await client.query('rollback'); return fail(res, 409, 'NOT_ENOUGH_STOCK', short) }
    const ins = await client.query('insert into deliveries (client_id, delivery_date, delivery_time, discount_percent, notes, created_by) values ($1,$2,nullif($3,\'\')::time,$4,nullif($5,\'\'),$6) returning id, code', [c.rows[0].id, d.date, d.time, d.discount, d.notes, req.user!.sub])
    const missing = await insertLines(client, ins.rows[0].id, d.lines)
    if (missing) { await client.query('rollback'); return fail(res, 400, 'BAD_PRODUCT', `Unknown product ${missing}`) }
    await client.query('commit')
    console.log(`[deliveries] ${req.user!.code} opened ${ins.rows[0].code}`)
    res.status(201).json({ row: await one(ins.rows[0].code) })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    dbError(res, err, 'deliveries create')
  } finally { client.release() }
})

// PATCH /api/deliveries/:code { ...fields, version } -> only while it is still on the way
deliveriesRouter.patch('/:code', write, needs(['Deliveries']), async (req, res) => {
  const b = body.extend({ version: z.number().int().positive() }).safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', BAD)
  const d = b.data
  const code = String(req.params.code)
  const client = await pool.connect()
  try {
    await client.query('begin')
    const cur = (await client.query('select id, status, version from deliveries where code = $1 and not deleted for update', [code])).rows[0]
    if (!cur) { await client.query('rollback'); return fail(res, 404, 'NOT_FOUND', 'Not found') }
    if (cur.status !== 'on_the_way') { await client.query('rollback'); return fail(res, 409, 'LOCKED', 'Delivered deliveries cannot be edited.') }
    if (cur.version !== d.version) { await client.query('rollback'); return fail(res, 409, 'VERSION_CONFLICT', 'This delivery was changed by someone else. Reload and try again.') }
    const c = await client.query("select id from clients where code = $1 and status = 'active' and not deleted", [d.client])
    if (!c.rows[0]) { await client.query('rollback'); return fail(res, 400, 'BAD_CLIENT', 'Choose an active client') }
    const short = await shortage(client, d.lines)
    if (short) { await client.query('rollback'); return fail(res, 409, 'NOT_ENOUGH_STOCK', short) }
    await client.query("update deliveries set client_id=$1, delivery_date=$2, delivery_time=nullif($3,'')::time, discount_percent=$4, notes=nullif($5,''), version=version+1, updated_at=now() where id=$6", [c.rows[0].id, d.date, d.time, d.discount, d.notes, cur.id])
    await client.query('delete from delivery_lines where delivery_id = $1', [cur.id])
    const missing = await insertLines(client, cur.id, d.lines)
    if (missing) { await client.query('rollback'); return fail(res, 400, 'BAD_PRODUCT', `Unknown product ${missing}`) }
    await client.query('commit')
    console.log(`[deliveries] ${req.user!.code} updated ${code}`)
    res.json({ row: await one(code) })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    dbError(res, err, 'deliveries update')
  } finally { client.release() }
})

// POST /api/deliveries/:code/deliver -> the goods are handed over: the quantities leave the product stock (all or nothing)
deliveriesRouter.post('/:code/deliver', write, needs(['Deliveries']), async (req, res) => {
  const code = String(req.params.code)
  const client = await pool.connect()
  try {
    await client.query('begin')
    const cur = (await client.query('select d.id, d.status, d.delivery_date, c.code as client_code from deliveries d join clients c on c.id = d.client_id where d.code = $1 and not d.deleted for update of d', [code])).rows[0]
    if (!cur) { await client.query('rollback'); return fail(res, 404, 'NOT_FOUND', 'Not found') }
    if (cur.status === 'delivered') { await client.query('rollback'); return fail(res, 409, 'LOCKED', 'This delivery is already delivered.') }
    const need = (await client.query('select product_id, sum(qty)::float8 as qty from delivery_lines where delivery_id = $1 group by product_id order by product_id', [cur.id])).rows
    // lock the products in a fixed order (two deliveries at once cannot deadlock or both take the last pieces)
    const products = (await client.query('select id, code, name, stock_qty::float8 as stock, reserved::float8 as reserved from products where id = any($1::uuid[]) order by id for update', [need.map((n) => n.product_id)])).rows
    for (const n of need) {
      const p = products.find((x) => x.id === n.product_id)!
      if (p.stock < n.qty) { await client.query('rollback'); return fail(res, 409, 'NOT_ENOUGH_STOCK', `Not enough stock of ${p.name}: only ${p.stock} in stock.`) }
    }
    for (const n of need) {
      await client.query('update products set stock_qty = stock_qty - $2, version = version + 1, updated_at = now() where id = $1', [n.product_id, n.qty])
      await client.query("insert into stock_movements (product_id, qty, type, reference, party_code, movement_date, created_by) values ($1,$2,'Confirmed delivery',$3,$4,$5,$6)", [n.product_id, -n.qty, code, cur.client_code, cur.delivery_date, req.user!.sub])
    }
    await client.query("update deliveries set status = 'delivered', delivered_at = now(), delivered_by = $2, version = version + 1, updated_at = now() where id = $1", [cur.id, req.user!.sub])
    await client.query('commit')
    console.log(`[deliveries] ${req.user!.code} delivered ${code}`)
    const stock = (await query('select code as id, stock_qty::float8 as stock from products where id = any($1::uuid[])', [need.map((n) => n.product_id)])).rows
    res.json({ row: await one(code), stock })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    dbError(res, err, 'deliveries deliver')
  } finally { client.release() }
})

// DELETE /api/deliveries/:code -> soft delete (deleted = true). A delivered delivery already took its goods out of stock, so it stays.
deliveriesRouter.delete('/:code', write, needs(['Deliveries']), async (req, res) => {
  const code = String(req.params.code)
  try {
    const cur = (await query('select status from deliveries where code = $1 and not deleted', [code])).rows[0]
    if (!cur) return fail(res, 404, 'NOT_FOUND', 'Not found')
    if (cur.status === 'delivered') return fail(res, 409, 'DELIVERED', 'A delivered delivery cannot be deleted: its goods already left the stock.')
    // only while it is still on the way (a delivery being delivered at the same moment wins)
    const done = await query("update deliveries set deleted = true, deleted_at = now(), deleted_by = $2 where code = $1 and not deleted and status <> 'delivered'", [code, req.user!.sub])
    if (done.rowCount !== 1) return fail(res, 409, 'DELIVERED', 'A delivered delivery cannot be deleted: its goods already left the stock.')
    console.log(`[deliveries] ${req.user!.code} deleted ${code}`)
    res.json({ ok: true })
  } catch (err) { dbError(res, err, 'deliveries delete') }
})
