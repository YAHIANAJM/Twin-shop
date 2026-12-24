import { Router } from 'express'
import { z } from 'zod'
import { authenticateToken } from '../auth/middleware'
import { pool, query } from '../db/pool'
import { avatarImage, conditions, dbError, extraQuery, fail, likeOf, listQuery, needs, readLimit, softDelete, text, writeLimit } from './parties'

// Products: the real table. Same rules as the other people pages (page permission, rate limit, server-side pages, version check), plus
// ONE unit price, a free-text category, and the suppliers a product is assigned to (none, one or many).
export const productsRouter = Router()
productsRouter.use(authenticateToken)
const read = readLimit()
const write = writeLimit()

const SUPPLIERS = (agg: string) => `(select ${agg} from product_suppliers ps join suppliers s on s.id = ps.supplier_id where ps.product_id = p.id and not s.deleted)`
const COLUMNS = `p.code as id, p.sku, p.name, coalesce(p.category_text, '') as category, p.unit, initcap(p.status::text) as status,
  p.selling_price::float8 as price, p.selling_price::float8 as cost, p.min_stock::float8 as minimum, p.stock_qty::float8 as stock, p.reserved::float8 as reserved, coalesce(p.description, '') as description,
  coalesce(p.base_name, p.name) as "baseName", p.color, p.color_hex as "colorHex",
  coalesce(${SUPPLIERS('array_agg(s.code order by s.company_name)')}, '{}') as "supplierIds",
  coalesce(${SUPPLIERS("string_agg(s.company_name, ', ' order by s.company_name)")}, '') as suppliers,
  p.avatar_seed as "avatarSeed", p.avatar_image as "avatarImage", p.version, p.created_at as "createdAt"`
// the group of a product: the same name + REF in other colours is the same product (a product without colour is a group of its own)
const GROUP = "(case when p.color is null then p.code else lower(coalesce(p.base_name, p.name)) || '|' || lower(p.sku) end)"
const LIGHT = COLUMNS.replace('p.avatar_image as "avatarImage", ', '')

const body = z.object({
  name: text(150).min(1),
  sku: text(60).min(1),
  category: text(80).optional(), // products have no category any more: when it is left out, the stored one is kept
  price: z.number().min(0).max(10_000_000),
  unit: z.enum(['Piece', 'Meter', 'Roll', 'Box', 'Kilogram']).default('Piece'),
  status: z.enum(['Active', 'Inactive']).default('Active'),
  // The form has ONE stock field: how many we have. Minimum / reserved are no longer typed (when left out, the stored values are kept).
  stock: z.number().min(0).max(10_000_000).optional(),
  minimum: z.number().min(0).max(10_000_000).optional(),
  reserved: z.number().min(0).max(10_000_000).optional(),
  description: text(500).default(''),
  avatarSeed: text(80).nullable().optional(),
  avatarImage,
  // optional colour: the product is then saved as its own row, named "<name> · <colour>", so the same product in another colour is separate stock
  color: text(40).nullable().optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
})
const colored = (name: string, color?: string | null) => (color && !color.startsWith('#') ? `${name} · ${color}` : name)
const BAD = 'Name, REF and unit price are required'
const isDuplicate = (err: unknown) => (err as { code?: string }).code === '23505'
const SKU_TAKEN = 'That REF is already in use.'

// GET /api/products?page=&pageSize=&q=&status=
productsRouter.get('/', read, needs(['Products']), async (req, res) => {
  // the one filter of the page also offers the stock state: "In stock" / "Out of stock" next to Active / Inactive
  const p = listQuery.extend({ status: z.enum(['Active', 'Inactive', 'In stock', 'Out of stock', '']).default('') }).safeParse(req.query)
  if (!p.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid page, size or filter')
  const { page, pageSize, q } = p.data
  const state = p.data.status === 'Active' || p.data.status === 'Inactive' ? p.data.status : ''
  const stock = p.data.status === 'In stock' ? 'in' : p.data.status === 'Out of stock' ? 'out' : ''
  const x = extraQuery.safeParse(req.query)
  if (!x.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid filter')
  const c = conditions("not p.deleted and ($1 = '' or p.name ilike $2 or p.sku ilike $2 or p.code ilike $2 or p.category_text ilike $2 or p.color ilike $2) and ($3 = '' or p.status = lower($3)::record_status) and ($4 = '' or ($4 = 'in' and p.stock_qty > 0) or ($4 = 'out' and p.stock_qty <= 0))", [q, likeOf(q), state, stock])
  c.value('p.color = ?', x.data.color)
  c.value('p.category_text = ?', x.data.category)
  c.value('p.unit::text = ?', x.data.unit)
  if (x.data.level === 'low') c.raw('p.stock_qty > 0 and p.stock_qty <= p.min_stock')
  else if (x.data.level === 'out') c.raw('p.stock_qty <= 0')
  else if (x.data.level === 'ok') c.raw('p.stock_qty > p.min_stock')
  c.value('p.selling_price >= ?::numeric', x.data.min)
  c.value('p.selling_price <= ?::numeric', x.data.max)
  c.value('p.created_at::date >= ?::date', x.data.from)
  c.value('p.created_at::date <= ?::date', x.data.to)
  try {
    if (x.data.flat) { // one row per colour (a single product is looked up by its own code)
      const total = (await query<{ n: number }>(`select count(*)::int as n from products p where ${c.where}`, c.args)).rows[0].n
      const pages = Math.max(1, Math.ceil(total / pageSize))
      const current = Math.min(page, pages)
      const { rows } = await query(`select ${COLUMNS} from products p where ${c.where} order by p.created_at desc, p.code desc ${c.limit()}`, [...c.args, pageSize, (current - 1) * pageSize])
      return res.json({ items: rows, total, page: current, pageSize, pages })
    }
    // one row per PRODUCT: the colours of a product (same name and REF) are grouped; the colours come with it, the page switches between them
    const total = (await query<{ n: number }>(`select count(distinct ${GROUP}) ::int as n from products p where ${c.where}`, c.args)).rows[0].n
    const pages = Math.max(1, Math.ceil(total / pageSize))
    const current = Math.min(page, pages)
    const { rows } = await query<Record<string, unknown> & { id: string; baseName: string; sku: string; color: string | null }>(
      `select ${COLUMNS} from products p where p.id in (select distinct on (g) id from (select p.id, p.created_at, p.code, ${GROUP} as g from products p where ${c.where}) x order by g, created_at, code)
        order by p.created_at desc, p.code desc ${c.limit()}`, [...c.args, pageSize, (current - 1) * pageSize])
    const keys = rows.filter((r) => r.color).map((r) => `${r.baseName.toLowerCase()}|${r.sku.toLowerCase()}`)
    const colours = keys.length ? (await query<{ g: string; id: string; color: string; colorHex: string | null; stock: number; price: number; minimum: number; status: string }>(
      `select ${GROUP} as g, p.code as id, p.color, p.color_hex as "colorHex", p.stock_qty::float8 as stock, p.selling_price::float8 as price, p.min_stock::float8 as minimum, initcap(p.status::text) as status
         from products p where not p.deleted and p.color is not null and ${GROUP} = any($1::text[]) order by p.created_at, p.code`, [keys])).rows : []
    const items = rows.map((r) => r.color ? { ...r, variants: colours.filter((v) => v.g === `${r.baseName.toLowerCase()}|${r.sku.toLowerCase()}`).map(({ g: _g, ...v }) => v) } : r)
    res.json({ items, total, page: current, pageSize, pages })
  } catch (err) { dbError(res, err, 'products list') }
})

// GET /api/products/facets -> the colours, categories and units that exist (the choices of those filters)
productsRouter.get('/facets', read, needs(['Products']), async (_req, res) => {
  const list = async (col: string) => (await query<{ v: string }>(`select distinct ${col}::text as v from products p where not p.deleted and coalesce(${col}::text, '') <> '' and ${col}::text !~ '^#' order by 1`)).rows.map((r) => r.v)
  try { res.json({ colors: await list('p.color'), categories: await list('p.category_text'), units: await list('p.unit') }) } catch (err) { dbError(res, err, 'products facets') }
})

// GET /api/products/lookup -> every product without its photo, for the drop-downs, stock and delivery pages
productsRouter.get('/lookup', read, needs(['Products', 'Deliveries', 'Invoices', 'Stock Overview', 'Stock Movements', 'Dashboard', 'Financial Reports']), async (_req, res) => {
  try {
    const { rows } = await query(`select ${LIGHT} from products p where not p.deleted order by p.name limit 2000`)
    res.json({ items: rows })
  } catch (err) { dbError(res, err, 'products lookup') }
})

// GET /api/products/pictures?ids=PR-001,PR-002 -> the saved photos of just those products (the stock cards on screen)
productsRouter.get('/pictures', read, needs(['Products', 'Stock Overview']), async (req, res) => {
  const ids = String(req.query.ids ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 60)
  if (!ids.length) { res.json({ items: [] }); return }
  try {
    const { rows } = await query(`select p.code as id, p.avatar_image as "avatarImage" from products p where p.code = any($1::text[]) and not p.deleted and coalesce(p.avatar_image, '') <> ''`, [ids])
    res.json({ items: rows })
  } catch (err) { dbError(res, err, 'products pictures') }
})

const one = async (code: string) => (await query(`select ${COLUMNS} from products p where p.code = $1 and not p.deleted`, [code])).rows[0]

type Tx = { query: (text: string, params?: unknown[]) => Promise<{ rows: { id: string; code: string }[] }> }
type NewProduct = z.infer<typeof body> & { supplier?: string }
/** Inserts one product row (+ its opening stock movement and supplier link) inside the caller's transaction. */
async function insertProduct(client: Tx, d: NewProduct, userId: string) {
  const ins = await client.query(
    `insert into products (sku, name, category_text, unit, selling_price, status, min_stock, reserved, description, avatar_seed, avatar_image, stage, accepted_at, created_by, stock_qty, base_name, color, color_hex)
     values ($1,$2,$3,$4,$5,lower($6)::record_status,$7,$8,nullif($9,''),$10,$11,'accepted',now(),$12,$13,$14,$15,$16) returning id, code`,
    [d.sku, colored(d.name, d.color), d.category ?? null, d.unit, d.price, d.status, d.minimum ?? 10, d.reserved ?? 0, d.description, d.avatarSeed ?? null, d.avatarImage ?? null, userId, d.stock ?? 0, d.name, d.color ?? null, d.color ? d.colorHex ?? null : null])
  if (d.stock) await client.query("insert into stock_movements (product_id, qty, type, reference, created_by) values ($1,$2,'Adjustment in','Opening stock',$3)", [ins.rows[0].id, d.stock, userId])
  if (d.supplier) await client.query('insert into product_suppliers (product_id, supplier_id) select $1, id from suppliers where code = $2 and not deleted', [ins.rows[0].id, d.supplier])
  return ins.rows[0]
}

// POST /api/products   (+ optional `supplier`: the code of one supplier to assign at once; none is fine)
productsRouter.post('/', write, needs(['Products']), async (req, res) => {
  const b = body.extend({ supplier: text(30).optional() }).safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', BAD)
  const client = await pool.connect()
  try {
    await client.query('begin')
    const made = await insertProduct(client, b.data, req.user!.sub)
    await client.query('commit')
    console.log(`[products] ${req.user!.code} created ${made.code}`)
    res.status(201).json({ row: await one(made.code) })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    if (isDuplicate(err)) return fail(res, 409, 'SKU_TAKEN', SKU_TAKEN)
    dbError(res, err, 'products create')
  } finally { client.release() }
})

// POST /api/products/batch   one product in several colours: each colour is its own row with its own price, stock and minimum, all saved together or not at all
const variant = z.object({
  color: text(40).min(1),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  price: z.number().min(0).max(10_000_000),
  stock: z.number().min(0).max(10_000_000).default(0),
  minimum: z.number().min(0).max(10_000_000).default(10),
})
productsRouter.post('/batch', write, needs(['Products']), async (req, res) => {
  const b = body.omit({ price: true, stock: true, minimum: true, color: true, colorHex: true }).extend({ supplier: text(30).optional(), variants: z.array(variant).min(1).max(20) }).safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', BAD)
  const { variants, ...common } = b.data
  if (new Set(variants.map((v) => v.color.toLowerCase())).size !== variants.length) return fail(res, 400, 'BAD_REQUEST', 'Each colour can be added only once.')
  const client = await pool.connect()
  try {
    await client.query('begin')
    const codes: string[] = []
    for (const v of variants) codes.push((await insertProduct(client, { ...common, ...v }, req.user!.sub)).code)
    await client.query('commit')
    console.log(`[products] ${req.user!.code} created ${codes.join(', ')} (${variants.length} colours of one product)`)
    res.status(201).json({ rows: await Promise.all(codes.map(one)) })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    if (isDuplicate(err)) return fail(res, 409, 'SKU_TAKEN', 'That REF is already used with one of these colours.')
    dbError(res, err, 'products batch create')
  } finally { client.release() }
})

// PATCH /api/products/:code  { ...fields, version }
productsRouter.patch('/:code', write, needs(['Products']), async (req, res) => {
  const b = body.extend({ version: z.number().int().positive() }).safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', BAD)
  const d = b.data
  const code = String(req.params.code)
  const client = await pool.connect()
  try {
    await client.query('begin')
    const upd = await client.query(
      `update products set sku=$1, name=$2, category_text=coalesce($3, category_text), unit=$4, selling_price=$5, status=lower($6)::record_status,
              min_stock=coalesce($7, min_stock), reserved=coalesce($8, reserved), description=nullif($9,''),
              avatar_seed = coalesce($10, avatar_seed), base_name=$15, color=$16, color_hex=$17,
              avatar_image = case when $12::boolean then $11 else avatar_image end,
              version = version + 1, updated_at = now()
        where code = $13 and version = $14 and not deleted returning id, stock_qty::float8 as before`,
      [d.sku, colored(d.name, d.color), d.category ?? null, d.unit, d.price, d.status, d.minimum ?? null, d.reserved ?? null, d.description, d.avatarSeed ?? null, d.avatarImage ?? null, d.avatarImage !== undefined, code, d.version, d.name, d.color ?? null, d.color ? d.colorHex ?? null : null])
    if (upd.rows[0]) {
      // the stock typed in the form is the new quantity: the difference is written as one movement so the history stays true
      const { id, before } = upd.rows[0] as { id: string; before: number }
      if (d.stock !== undefined && d.stock !== before) {
        await client.query('update products set stock_qty = $2 where id = $1', [id, d.stock])
        await client.query('insert into stock_movements (product_id, qty, type, reference, created_by) values ($1,$2,$3,$4,$5)', [id, d.stock - before, d.stock > before ? 'Adjustment in' : 'Adjustment out', 'Edited in the product form', req.user!.sub])
      }
      await client.query('commit')
      console.log(`[products] ${req.user!.code} updated ${code}`)
      return res.json({ row: await one(code) })
    }
    await client.query('rollback')
    const exists = (await query('select 1 from products where code = $1 and not deleted', [code])).rows.length > 0
    return exists ? fail(res, 409, 'VERSION_CONFLICT', 'This record was changed by someone else. Reload and try again.') : fail(res, 404, 'NOT_FOUND', 'Not found')
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    if (isDuplicate(err)) return fail(res, 409, 'SKU_TAKEN', SKU_TAKEN)
    dbError(res, err, 'products update')
  } finally { client.release() }
})

// PUT /api/products/:code/suppliers  { suppliers: ["SUP-001", ...] }  -> the product is assigned to exactly these suppliers (an empty list = none)
productsRouter.put('/:code/suppliers', write, needs(['Products']), async (req, res) => {
  const b = z.object({ suppliers: z.array(text(30)).max(200) }).safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', 'Send the list of supplier codes')
  const code = String(req.params.code)
  const client = await pool.connect()
  try {
    await client.query('begin')
    const found = await client.query('select id from products where code = $1 and not deleted for update', [code])
    if (!found.rows[0]) { await client.query('rollback'); return fail(res, 404, 'NOT_FOUND', 'Not found') }
    await client.query('delete from product_suppliers where product_id = $1', [found.rows[0].id])
    if (b.data.suppliers.length) await client.query('insert into product_suppliers (product_id, supplier_id) select $1, id from suppliers where code = any($2::text[]) and not deleted', [found.rows[0].id, b.data.suppliers])
    await client.query('commit')
    console.log(`[products] ${req.user!.code} assigned ${code} to ${b.data.suppliers.length} supplier(s)`)
    res.json({ row: await one(code) })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    dbError(res, err, 'products suppliers')
  } finally { client.release() }
})

// DELETE /api/products/:code -> soft delete (deleted = true). A product that is on a delivery cannot go: delete or change that delivery first.
productsRouter.delete('/:code', write, needs(['Products']), async (req, res) => {
  const code = String(req.params.code)
  try {
    const used = await query('select 1 from delivery_lines l join products p on p.id = l.product_id join deliveries d on d.id = l.delivery_id where p.code = $1 and not d.deleted limit 1', [code])
    if (used.rows.length) return fail(res, 409, 'IN_USE', 'This product is on a delivery. Delete that delivery first.')
    if (!(await softDelete('products', code, req.user!.sub))) return fail(res, 404, 'NOT_FOUND', 'Not found')
    console.log(`[products] ${req.user!.code} deleted ${code}`)
    res.json({ ok: true })
  } catch (err) { dbError(res, err, 'products delete') }
})
