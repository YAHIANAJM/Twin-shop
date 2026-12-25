import { Router } from 'express'
import { z } from 'zod'
import { authenticateToken } from '../auth/middleware'
import { pool, query } from '../db/pool'
import { conditions, dbError, extraQuery, fail, likeOf, listQuery, needs, readLimit, softDelete, text, writeLimit } from '../people/parties'

// Materials: what we buy from suppliers to make the clothes. Counted in a free unit (piece, kg, metre...).
// Recording a purchase adds to the material's stock and keeps the price paid for one unit and the supplier's quote (devis), in one transaction.
export const materialsRouter = Router()
materialsRouter.use(authenticateToken)
const read = readLimit()
const write = writeLimit()
const PAGES = ['Stock Overview']
/** Payment state of a purchase row `p`: nothing paid / part of it / all of it. */
export const STATUS = "case when p.paid >= round((p.qty * p.unit_price)::numeric, 2) then 'Paid' when p.paid > 0 then 'Partially Paid' else 'Unpaid' end"

const purchase = z.object({
  material: text(120).min(1),
  unit: text(20).min(1),
  supplier: text(30).optional(),
  qty: z.number().positive().max(10_000_000),
  unitPrice: z.number().min(0).max(10_000_000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: text(300).default(''),
  paid: z.number().min(0).max(100_000_000).default(0), // what was paid to the supplier already
  quoteName: text(150).optional(),
  quoteData: z.string().regex(/^data:(application\/pdf|image\/(png|jpeg|webp));base64,[A-Za-z0-9+/=]+$/).max(4_200_000).optional(),
})

// GET /api/materials?page=1&pageSize=8&q=
materialsRouter.get('/', read, needs(PAGES), async (req, res) => {
  const p = listQuery.safeParse(req.query)
  if (!p.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid page, size or filter')
  const { page, pageSize, q } = p.data
  const x = extraQuery.safeParse(req.query)
  if (!x.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid filter')
  const c = conditions("not m.deleted and ($1 = '' or m.name ilike $2 or m.code ilike $2)", [q, likeOf(q)])
  c.value('m.unit::text = ?', x.data.unit)
  c.value('m.supplier_id = (select id from suppliers where code = ?)', x.data.supplier)
  if (x.data.level === 'out') c.raw('m.stock_qty <= 0')
  else if (x.data.level === 'ok') c.raw('m.stock_qty > 0')
  c.value('m.created_at::date >= ?::date', x.data.from)
  c.value('m.created_at::date <= ?::date', x.data.to)
  const where = c.where
  try {
    const total = (await query<{ n: number }>(`select count(*)::int as n from materials m where ${where}`, c.args)).rows[0].n
    const pages = Math.max(1, Math.ceil(total / pageSize))
    const current = Math.min(page, pages)
    const { rows } = await query(
      `select m.code as id, m.name, m.unit, m.stock_qty::float8 as stock, m.unit_cost::float8 as "unitCost", (m.stock_qty * m.unit_cost)::float8 as value,
              coalesce(s.company_name, '') as supplier,
              coalesce((select to_char(max(p.purchase_date), 'YYYY-MM-DD') from material_purchases p where p.material_id = m.id and not p.deleted), '') as "lastPurchase"
         from materials m left join suppliers s on s.id = m.supplier_id
        where ${where} order by m.created_at desc, m.code desc ${c.limit()}`, [...c.args, pageSize, (current - 1) * pageSize])
    res.json({ items: rows, total, page: current, pageSize, pages })
  } catch (err) { dbError(res, err, 'materials list') }
})

// GET /api/materials/lookup -> name + unit of every material, so the purchase form can suggest them
materialsRouter.get('/lookup', read, needs(PAGES), async (_req, res) => {
  try { res.json({ items: (await query('select code as id, name, unit from materials where not deleted order by name limit 2000')).rows }) } catch (err) { dbError(res, err, 'materials lookup') }
})

// GET /api/materials/summary -> the big numbers of the Stock Overview: how many materials, what they are worth, how many are empty, how many purchases
materialsRouter.get('/summary', read, needs(PAGES), async (_req, res) => {
  try {
    const { rows } = await query<{ count: number; value: number; empty: number; purchases: number }>(
      `select (select count(*)::int from materials where not deleted) as count,
              (select coalesce(sum(stock_qty * unit_cost), 0)::float8 from materials where not deleted) as value,
              (select count(*)::int from materials where not deleted and stock_qty <= 0) as empty,
              (select count(*)::int from material_purchases p join materials m on m.id = p.material_id where not p.deleted and not m.deleted) as purchases`)
    res.json(rows[0])
  } catch (err) { dbError(res, err, 'materials summary') }
})

// GET /api/materials/purchases -> the latest purchases of every material (the Expenses page shows them beside the other expenses)
materialsRouter.get('/purchases', read, needs(['Stock Overview', 'Expenses']), async (_req, res) => {
  try {
    const { rows } = await query(
      `select p.code as id, m.code as "materialId", m.name as material, to_char(p.purchase_date, 'YYYY-MM-DD') as date, coalesce(s.company_name, '') as supplier, p.qty::float8 as qty, p.unit,
              p.unit_price::float8 as "unitPrice", (p.qty * p.unit_price)::float8 as total, p.paid::float8 as paid, ${STATUS} as status
         from material_purchases p join materials m on m.id = p.material_id left join suppliers s on s.id = p.supplier_id
        where not p.deleted order by p.purchase_date desc, p.created_at desc limit 1000`)
    res.json({ items: rows })
  } catch (err) { dbError(res, err, 'all purchases') }
})

// GET /api/materials/:code/purchases  (newest first; the quote file itself is fetched separately)
materialsRouter.get('/:code/purchases', read, needs(PAGES), async (req, res) => {
  try {
    const { rows } = await query(
      `select p.code as id, to_char(p.purchase_date, 'YYYY-MM-DD') as date, coalesce(s.company_name, '') as supplier, p.qty::float8 as qty, p.unit, p.unit_price::float8 as "unitPrice",
              (p.qty * p.unit_price)::float8 as total, p.quote_name is not null as "hasQuote", coalesce(p.quote_name, '') as "quoteName", coalesce(p.notes, '') as notes,
              p.paid::float8 as paid, ${STATUS} as status
         from material_purchases p join materials m on m.id = p.material_id left join suppliers s on s.id = p.supplier_id
        where m.code = $1 and not p.deleted order by p.created_at desc limit 200`, [String(req.params.code)])
    res.json({ items: rows })
  } catch (err) { dbError(res, err, 'material purchases') }
})

// GET /api/materials/purchases/:code/quote -> { name, data } (the supplier's devis as a data URL)
materialsRouter.get('/purchases/:code/quote', read, needs(PAGES), async (req, res) => {
  try {
    const r = (await query<{ name: string; data: string }>('select quote_name as name, quote_data as data from material_purchases where code = $1 and quote_data is not null and not deleted', [String(req.params.code)])).rows[0]
    return r ? res.json(r) : fail(res, 404, 'NOT_FOUND', 'No quote was uploaded for this purchase')
  } catch (err) { return dbError(res, err, 'material quote') }
})

// POST /api/materials/purchases  (creates the material the first time its name is used)
materialsRouter.post('/purchases', write, needs(PAGES), async (req, res) => {
  const b = purchase.safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', 'Enter the material, a quantity, its unit, the price of one unit and a date. The quote must be a PDF or a picture up to 3 MB.')
  const d = b.data
  const client = await pool.connect()
  try {
    await client.query('begin')
    let supplierId: string | null = null
    const total = Math.round(d.qty * d.unitPrice * 100) / 100
    if (d.paid > total + 0.004) { await client.query('rollback'); return fail(res, 400, 'BAD_REQUEST', 'The amount paid is more than the total of this purchase.') }
    if (d.supplier) {
      supplierId = (await client.query('select id from suppliers where code = $1 and not deleted', [d.supplier])).rows[0]?.id ?? null
      if (!supplierId) { await client.query('rollback'); return fail(res, 400, 'BAD_REQUEST', 'Choose a supplier from the list') }
    }
    let m = (await client.query<{ id: string; code: string; unit: string }>('select id, code, unit from materials where lower(name) = lower($1) and not deleted for update', [d.material])).rows[0]
    if (!m) m = (await client.query<{ id: string; code: string; unit: string }>('insert into materials (name, unit) values ($1, $2) returning id, code, unit', [d.material, d.unit])).rows[0]
    else if (m.unit.toLowerCase() !== d.unit.toLowerCase()) { await client.query('rollback'); return fail(res, 409, 'UNIT_MISMATCH', `This material is counted in ${m.unit}. Use the same unit.`) }
    await client.query('update materials set stock_qty = stock_qty + $2, unit_cost = $3, supplier_id = coalesce($4, supplier_id), version = version + 1 where id = $1', [m.id, d.qty, d.unitPrice, supplierId])
    const p = (await client.query<{ code: string }>(
      `insert into material_purchases (material_id, supplier_id, qty, unit, unit_price, purchase_date, quote_name, quote_data, notes, created_by, paid)
       values ($1,$2,$3,$4,$5,$6,$7,$8,nullif($9,''),$10,$11) returning code`,
      [m.id, supplierId, d.qty, m.unit, d.unitPrice, d.date, d.quoteData ? d.quoteName ?? 'Quote' : null, d.quoteData ?? null, d.notes, req.user!.sub, Math.min(d.paid, total)])).rows[0]
    await client.query('commit')
    console.log(`[materials] ${req.user!.code} ${p.code} bought ${d.qty} ${m.unit} of ${m.code}`)
    res.status(201).json({ purchase: { id: p.code, material: m.code } })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    if ((err as { code?: string }).code === '23505') return fail(res, 409, 'DUPLICATE', 'This material already exists. Try again.')
    dbError(res, err, 'material purchase')
  } finally { client.release() }
})

// POST /api/materials/purchases/:code/pay { amount } -> one more payment to the supplier (never more than what is left)
materialsRouter.post('/purchases/:code/pay', write, needs(PAGES), async (req, res) => {
  const b = z.object({ amount: z.number().positive().max(100_000_000) }).safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', 'Enter the amount paid.')
  const client = await pool.connect()
  try {
    await client.query('begin')
    const p = (await client.query<{ id: string; paid: number; total: number }>('select id, paid::float8 as paid, round((qty * unit_price)::numeric, 2)::float8 as total from material_purchases where code = $1 and not deleted for update', [String(req.params.code)])).rows[0]
    if (!p) { await client.query('rollback'); return fail(res, 404, 'NOT_FOUND', 'Not found') }
    const left = Math.round((p.total - p.paid) * 100) / 100
    if (b.data.amount > left + 0.004) { await client.query('rollback'); return fail(res, 400, 'BAD_REQUEST', left <= 0 ? 'This purchase is already paid in full.' : `Only ${left} is left to pay on this purchase.`) }
    await client.query('update material_purchases set paid = paid + $2 where id = $1', [p.id, b.data.amount])
    await client.query('commit')
    console.log(`[materials] ${req.user!.code} paid ${b.data.amount} on ${req.params.code}`)
    res.json({ ok: true, paid: Math.round((p.paid + b.data.amount) * 100) / 100 })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    dbError(res, err, 'material purchase payment')
  } finally { client.release() }
})

// DELETE /api/materials/purchases/:code -> soft delete of one purchase; the quantity it added leaves the material's stock again
materialsRouter.delete('/purchases/:code', write, needs(PAGES), async (req, res) => {
  const client = await pool.connect()
  try {
    await client.query('begin')
    const p = (await client.query('select id, material_id, qty::float8 as qty from material_purchases where code = $1 and not deleted for update', [String(req.params.code)])).rows[0]
    if (!p) { await client.query('rollback'); return fail(res, 404, 'NOT_FOUND', 'Not found') }
    await client.query('update material_purchases set deleted = true, deleted_at = now(), deleted_by = $2 where id = $1', [p.id, req.user!.sub])
    await client.query('update materials set stock_qty = greatest(0, stock_qty - $2), version = version + 1 where id = $1', [p.material_id, p.qty])
    await client.query('commit')
    console.log(`[materials] ${req.user!.code} deleted purchase ${req.params.code}`)
    res.json({ ok: true })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    dbError(res, err, 'material purchase delete')
  } finally { client.release() }
})

// DELETE /api/materials/:code -> soft delete of the material (its purchases stay in the database)
materialsRouter.delete('/:code', write, needs(PAGES), async (req, res) => {
  try {
    if (!(await softDelete('materials', String(req.params.code), req.user!.sub))) return fail(res, 404, 'NOT_FOUND', 'Not found')
    console.log(`[materials] ${req.user!.code} deleted ${req.params.code}`)
    res.json({ ok: true })
  } catch (err) { dbError(res, err, 'material delete') }
})
