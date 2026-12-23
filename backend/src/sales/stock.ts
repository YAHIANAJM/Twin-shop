import { Router } from 'express'
import { z } from 'zod'
import { authenticateToken } from '../auth/middleware'
import { pool, query } from '../db/pool'
import { dbError, fail, needs, readLimit, text, writeLimit } from '../people/parties'

// Stock movements: receipts and adjustments change the product stock; deliveries write their own movements (see deliveries.ts). Quantity out can never go below zero.
export const stockRouter = Router()
stockRouter.use(authenticateToken)
const read = readLimit()
const write = writeLimit()
const PAGES = ['Stock Overview', 'Stock Movements']

const TYPES = ['Purchase receipt', 'Stock out', 'Adjustment in', 'Adjustment out'] as const
const OUT = new Set(['Stock out', 'Adjustment out'])
const body = z.object({
  product: text(30).min(1),
  type: z.enum(TYPES),
  qty: z.number().positive().max(10_000_000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reference: text(120).min(1),
  party: text(30).optional(),
})

// GET /api/stock/movements?product=PR-001&limit=50  (newest first)
stockRouter.get('/movements', read, needs(PAGES), async (req, res) => {
  const p = z.object({ product: z.string().trim().max(30).default(''), limit: z.coerce.number().int().min(1).max(200).default(50) }).safeParse(req.query)
  if (!p.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid request')
  try {
    const { rows } = await query(
      `select m.code as id, pr.code as product, m.qty::float8 as qty, m.type, coalesce(m.reference, '') as reference, coalesce(m.party_code, '') as party, to_char(m.movement_date, 'YYYY-MM-DD') as date
         from stock_movements m join products pr on pr.id = m.product_id where not pr.deleted and ($1 = '' or pr.code = $1) order by m.created_at desc, m.code desc limit $2`, [p.data.product, p.data.limit])
    res.json({ items: rows })
  } catch (err) { dbError(res, err, 'stock movements') }
})

// POST /api/stock/movements
stockRouter.post('/movements', write, needs(PAGES), async (req, res) => {
  const b = body.safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', 'Choose a product, a type, a quantity, a date and a reference')
  const d = b.data
  const signed = OUT.has(d.type) ? -d.qty : d.qty
  const client = await pool.connect()
  try {
    await client.query('begin')
    const p = (await client.query('select id, code, name, stock_qty::float8 as stock, reserved::float8 as reserved from products where code = $1 and not deleted for update', [d.product])).rows[0]
    if (!p) { await client.query('rollback'); return fail(res, 404, 'NOT_FOUND', 'Product not found') }
    if (signed < 0 && p.stock < -signed) { await client.query('rollback'); return fail(res, 409, 'NOT_ENOUGH_STOCK', 'Not enough stock for this movement.') }
    await client.query('update products set stock_qty = stock_qty + $2, version = version + 1, updated_at = now() where id = $1', [p.id, signed])
    const m = (await client.query("insert into stock_movements (product_id, qty, type, reference, party_code, movement_date, created_by) values ($1,$2,$3,$4,nullif($5,''),$6,$7) returning code", [p.id, signed, d.type, d.reference, d.party ?? '', d.date, req.user!.sub])).rows[0]
    await client.query('commit')
    console.log(`[stock] ${req.user!.code} ${m.code} ${d.type} ${d.product}`)
    res.status(201).json({ movement: { id: m.code, product: p.code, qty: signed, type: d.type, reference: d.reference, party: d.party ?? '', date: d.date }, stock: { id: p.code, stock: p.stock + signed } })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    dbError(res, err, 'stock movement')
  } finally { client.release() }
})
