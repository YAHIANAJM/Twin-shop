import { Router } from 'express'
import { z } from 'zod'
import { authenticateToken } from '../auth/middleware'
import { query } from '../db/pool'
import { dbError, fail, needs, readLimit, text, writeLimit } from './parties'

// Low-stock alerts: a product whose stock has reached its minimum. Every person marks them for themselves:
// read = true ("mark as read") hides it, read = false ("later") keeps it for the next login.
export const alertsRouter = Router()
alertsRouter.use(authenticateToken)
const read = readLimit()
const write = writeLimit()
const PAGES = ['Dashboard', 'Products', 'Stock Overview', 'Stock Movements', 'Deliveries']

// GET /api/alerts/stock -> { items: [{ id, name, sku, stock, minimum, read }] }
alertsRouter.get('/stock', read, needs(PAGES), async (req, res) => {
  const me = req.user!.sub
  try {
    // a product that is fine again (restocked, deleted, no minimum) forgets the marks, so the next time it runs low it is a new alert
    await query('delete from stock_alert_reads r using products p where r.user_id = $1 and p.id = r.product_id and (p.deleted or p.min_stock <= 0 or p.stock_qty > p.min_stock)', [me])
    const { rows } = await query(
      `select p.code as id, coalesce(p.base_name, p.name) as name, p.color, p.sku, p.stock_qty::float8 as stock, p.min_stock::float8 as minimum, coalesce(r.read, false) as read
         from products p left join stock_alert_reads r on r.product_id = p.id and r.user_id = $1
        where not p.deleted and p.status = 'active' and p.min_stock > 0 and p.stock_qty <= p.min_stock
        order by p.stock_qty - p.min_stock, p.name limit 200`, [me])
    res.json({ items: rows })
  } catch (err) { dbError(res, err, 'stock alerts') }
})

// POST /api/alerts/stock/read  { products: ["PR-001", ...] }  -> marked as read for the signed-in person
alertsRouter.post('/stock/read', write, needs(PAGES), async (req, res) => {
  const b = z.object({ products: z.array(text(30)).min(1).max(500) }).safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', 'Send the products to mark as read')
  try {
    await query(
      `insert into stock_alert_reads (user_id, product_id, read) select $1, id, true from products where code = any($2::text[])
         on conflict (user_id, product_id) do update set read = true, updated_at = now()`, [req.user!.sub, b.data.products])
    res.json({ ok: true })
  } catch (err) { dbError(res, err, 'stock alerts read') }
})
