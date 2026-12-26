import { Router } from 'express'
import { z } from 'zod'
import { authenticateToken } from '../auth/middleware'
import { pool, query } from '../db/pool'
import { conditions, dbError, fail, likeOf, needs, readLimit, softDelete, text, writeLimit } from '../people/parties'

// Workshops: the work we send to outside workshops and the work we receive from outside, paid per piece.
// Two real tables (workshops, workshop_jobs). The lists are paginated by the server, like every other list.
export const workshopsRouter = Router()
workshopsRouter.use(authenticateToken)
const read = readLimit()
const write = writeLimit()
const PAGE = 'Workshops'
const can = needs([PAGE])

const TOTAL = 'round(j.qty * j.unit_price, 2)'
const JOB = `j.code as id, w.code as "workshopId", w.name as partner, coalesce(w.number, '') as "workshopNo", coalesce(w.address, '') as address,
  case j.direction when 'sending' then 'Sending' else 'Receiving' end as direction, case j.direction when 'sending' then 'Sending' else 'Receiving' end as type,
  j.work, j.qty::float8 as qty, j.unit_price::float8 as price, ${TOTAL}::float8 as total, j.paid::float8 as paid, greatest(0, ${TOTAL} - j.paid)::float8 as balance,
  to_char(j.job_date, 'YYYY-MM-DD') as date, j.status, coalesce(j.note, '') as note,
  case when ${TOTAL} > 0 and j.paid >= ${TOTAL} then 'Paid' when j.paid > 0 then 'Partially Paid' else 'Unpaid' end as payment, j.version`
const FROM = 'from workshop_jobs j join workshops w on w.id = j.workshop_id'

const day = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).default('')
const listQuery = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(8),
  q: z.string().trim().max(100).default(''),
  status: z.enum(['In progress', 'Done', '']).default(''),
  type: z.enum(['Sending', 'Receiving', '']).default(''),
  workshop: z.string().trim().max(30).default(''),
  from: day, to: day,
})

// GET /api/workshops/jobs?page=&pageSize=&q=&status=&type=&workshop=&from=&to=
workshopsRouter.get('/jobs', read, can, async (req, res) => {
  const p = listQuery.safeParse(req.query)
  if (!p.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid page, size or filter')
  const { page, pageSize, q, status, type, workshop, from, to } = p.data
  const c = conditions("not j.deleted and not w.deleted and ($1 = '' or j.work ilike $2 or w.name ilike $2 or w.number ilike $2 or j.code ilike $2)", [q, likeOf(q)])
  c.value('j.status = ?', status)
  c.value('j.direction = lower(?)', type === 'Sending' ? 'sending' : type === 'Receiving' ? 'receiving' : '')
  c.value('w.code = ?', workshop)
  c.value('j.job_date >= ?::date', from)
  c.value('j.job_date <= ?::date', to)
  try {
    const total = (await query<{ n: number }>(`select count(*)::int as n ${FROM} where ${c.where}`, c.args)).rows[0].n
    const pages = Math.max(1, Math.ceil(total / pageSize))
    const current = Math.min(page, pages)
    const { rows } = await query(`select ${JOB} ${FROM} where ${c.where} order by j.job_date desc, j.created_at desc, j.code desc ${c.limit()}`, [...c.args, pageSize, (current - 1) * pageSize])
    res.json({ items: rows, total, page: current, pageSize, pages })
  } catch (err) { dbError(res, err, 'workshop jobs list') }
})

// GET /api/workshops/summary -> the numbers on top of the page (all work, not only the shown page)
workshopsRouter.get('/summary', read, can, async (_req, res) => {
  try {
    const { rows } = await query(
      `select count(*)::int as jobs, count(*) filter (where j.status <> 'Done')::int as open, coalesce(sum(j.qty), 0)::float8 as pieces,
              coalesce(sum(greatest(0, ${TOTAL} - j.paid)) filter (where j.direction = 'sending'), 0)::float8 as owe,
              coalesce(sum(greatest(0, ${TOTAL} - j.paid)) filter (where j.direction = 'receiving'), 0)::float8 as collect
         ${FROM} where not j.deleted and not w.deleted`)
    res.json(rows[0])
  } catch (err) { dbError(res, err, 'workshops summary') }
})

// GET /api/workshops/suggestions -> the works and workshops used so far (the choices offered while typing)
workshopsRouter.get('/suggestions', read, can, async (_req, res) => {
  try {
    const works = (await query<{ v: string }>('select distinct j.work as v from workshop_jobs j where not j.deleted order by 1 limit 300')).rows.map((r) => r.v)
    const workshops = (await query("select code as id, name, coalesce(number, '') as number, coalesce(address, '') as address from workshops where not deleted order by name limit 500")).rows
    res.json({ works, workshops })
  } catch (err) { dbError(res, err, 'workshops suggestions') }
})

const jobBody = z.object({
  direction: z.enum(['Sending', 'Receiving']),
  work: text(80).min(1),
  partner: text(80).min(1),
  workshopNo: text(20).default(''),
  address: text(160).default(''),
  qty: z.number().positive().max(10_000_000),
  price: z.number().min(0).max(10_000_000),
  paid: z.number().min(0).max(1_000_000_000).default(0),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['In progress', 'Done']).default('In progress'),
  note: text(160).default(''),
})
const BAD = 'Work, workshop, quantity, price per piece and date are required'
type Tx = { query: (sql: string, params?: unknown[]) => Promise<{ rows: { id: string; code: string }[] }> }

/** The workshop of a job: found by its number (or by its name when it has no number), created when new. The address and the name typed now are kept. */
async function workshopFor(client: Tx, d: { partner: string; workshopNo: string; address: string }, userId: string): Promise<string> {
  const no = d.workshopNo.trim(), name = d.partner.trim(), address = d.address.trim()
  const found = no
    ? await client.query('select id, code from workshops where not deleted and lower(number) = lower($1) limit 1', [no])
    : await client.query('select id, code from workshops where not deleted and number is null and lower(name) = lower($1) limit 1', [name])
  if (found.rows[0]) {
    await client.query('update workshops set name = $2, address = case when $3 <> \'\' then $3 else address end, version = version + 1, updated_at = now() where id = $1 and (name <> $2 or ($3 <> \'\' and coalesce(address, \'\') <> $3))', [found.rows[0].id, name, address])
    return found.rows[0].id
  }
  return (await client.query('insert into workshops (name, number, address, created_by) values ($1, nullif($2, \'\'), nullif($3, \'\'), $4) returning id, code', [name, no, address, userId])).rows[0].id
}
const oneJob = async (code: string) => (await query(`select ${JOB} ${FROM} where j.code = $1 and not j.deleted`, [code])).rows[0]

// POST /api/workshops/jobs
workshopsRouter.post('/jobs', write, can, async (req, res) => {
  const b = jobBody.safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', BAD)
  const d = b.data
  const client = await pool.connect()
  try {
    await client.query('begin')
    const workshop = await workshopFor(client, d, req.user!.sub)
    const ins = await client.query(
      `insert into workshop_jobs (workshop_id, direction, work, qty, unit_price, paid, job_date, status, note, created_by)
       values ($1, lower($2), $3, $4, $5, least($6::numeric, round($4::numeric * $5::numeric, 2)), $7, $8, nullif($9, ''), $10) returning code, id, paid`,
      [workshop, d.direction, d.work, d.qty, d.price, d.paid, d.date, d.status, d.note, req.user!.sub])
    // an amount already paid when the work is registered is the first payment of that work
    if (Number(ins.rows[0].paid) > 0) await client.query(`insert into workshop_payments (job_id, amount, pay_date, note, created_by) values ($1, $2, $3, 'Paid when registered', $4)`, [ins.rows[0].id, ins.rows[0].paid, d.date, req.user!.sub])
    await client.query('commit')
    console.log(`[workshops] ${req.user!.code} created ${ins.rows[0].code}`)
    res.status(201).json({ row: await oneJob(ins.rows[0].code) })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    if ((err as { code?: string }).code === '23505') return fail(res, 409, 'NUMBER_TAKEN', 'That workshop number is already used by another workshop.')
    dbError(res, err, 'workshop job create')
  } finally { client.release() }
})

// PATCH /api/workshops/jobs/:code  { ...fields, version }
workshopsRouter.patch('/jobs/:code', write, can, async (req, res) => {
  const b = jobBody.extend({ version: z.number().int().positive() }).safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', BAD)
  const d = b.data
  const code = String(req.params.code)
  const client = await pool.connect()
  try {
    await client.query('begin')
    const workshop = await workshopFor(client, d, req.user!.sub)
    const upd = await client.query(
      `update workshop_jobs set workshop_id = $1, direction = lower($2), work = $3, qty = $4, unit_price = $5, paid = least(paid, round($4::numeric * $5::numeric, 2)), job_date = $6, status = $7, note = nullif($8, ''),
              version = version + 1, updated_at = now()
        where code = $9 and version = $10 and not deleted returning code`,
      [workshop, d.direction, d.work, d.qty, d.price, d.date, d.status, d.note, code, d.version])
    if (!upd.rows[0]) {
      await client.query('rollback')
      const exists = (await query('select 1 from workshop_jobs where code = $1 and not deleted', [code])).rows.length > 0
      return exists ? fail(res, 409, 'VERSION_CONFLICT', 'This work was changed by someone else. Reload and try again.') : fail(res, 404, 'NOT_FOUND', 'Not found')
    }
    await client.query('commit')
    console.log(`[workshops] ${req.user!.code} updated ${code}`)
    res.json({ row: await oneJob(code) })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    if ((err as { code?: string }).code === '23505') return fail(res, 409, 'NUMBER_TAKEN', 'That workshop number is already used by another workshop.')
    dbError(res, err, 'workshop job update')
  } finally { client.release() }
})

// POST /api/workshops/jobs/:code/done -> the work is finished
workshopsRouter.post('/jobs/:code/done', write, can, async (req, res) => {
  const code = String(req.params.code)
  try {
    const { rows } = await query("update workshop_jobs set status = 'Done', version = version + 1, updated_at = now() where code = $1 and not deleted returning code", [code])
    if (!rows[0]) return fail(res, 404, 'NOT_FOUND', 'Not found')
    console.log(`[workshops] ${req.user!.code} finished ${code}`)
    res.json({ row: await oneJob(code) })
  } catch (err) { dbError(res, err, 'workshop job done') }
})

// POST /api/workshops/jobs/:code/payments -> a payment of this work (never more than what is still to pay).
//   work we receive (the client pays us): { date, note, parts: [{ method, amount, reference }] }  (one or several methods)
//   work we send out (we pay the workshop): { date, note, amount, proof: { name, data } }  (an amount and the proof of payment, a PDF or a picture)
const METHODS = ['Bank transfer', 'Cash', 'Check', 'Card'] as const
const FILE = /^data:(application\/pdf|image\/(png|jpeg|webp));base64,[A-Za-z0-9+/=]+$/
const payBody = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), note: z.string().trim().max(160).default(''),
  amount: z.number().positive().max(100_000_000).optional(),
  parts: z.array(z.object({ method: z.enum(METHODS), amount: z.number().positive().max(100_000_000), reference: z.string().trim().max(60).default('') })).min(1).max(6).optional(),
  proof: z.object({ name: z.string().trim().min(1).max(120), data: z.string().regex(FILE).max(4_200_000) }).optional(),
})
workshopsRouter.post('/jobs/:code/payments', write, can, async (req, res) => {
  const b = payBody.safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', 'Enter the amount and a date. The proof must be a PDF or a picture up to 3 MB.')
  const code = String(req.params.code)
  const client = await pool.connect()
  try {
    await client.query('begin')
    // the job row is locked, so two payments at the same time cannot go over the total
    const job = (await client.query(`select id, direction, round(qty * unit_price, 2)::float8 as total from workshop_jobs where code = $1 and not deleted for update`, [code])).rows[0] as { id: string; direction: string; total: number } | undefined
    if (!job) { await client.query('rollback'); return fail(res, 404, 'NOT_FOUND', 'Not found') }
    const sending = job.direction === 'sending'
    let amount: number, method: string | null = null, parts: unknown = null
    if (sending) {
      if (!b.data.amount) { await client.query('rollback'); return fail(res, 400, 'BAD_REQUEST', 'Enter the amount paid.') }
      if (!b.data.proof) { await client.query('rollback'); return fail(res, 400, 'PROOF_REQUIRED', 'Upload the proof of payment (a PDF or a picture).') }
      amount = b.data.amount
    } else {
      if (!b.data.parts) { await client.query('rollback'); return fail(res, 400, 'BAD_REQUEST', 'Choose how it was paid and the amount.') }
      amount = Math.round(b.data.parts.reduce((n, x) => n + x.amount, 0) * 100) / 100
      method = [...new Set(b.data.parts.map((x) => x.method))].join(' + ')
      parts = JSON.stringify(b.data.parts)
    }
    const paid = Number((await client.query('select coalesce(sum(amount), 0)::float8 as n from workshop_payments where job_id = $1 and not deleted', [job.id])).rows[0].n)
    const left = Math.round((job.total - paid) * 100) / 100
    if (amount > left + 0.001) { await client.query('rollback'); return fail(res, 400, 'OVERPAID', left > 0 ? `Only ${left} DH is still to pay on this work.` : 'This work is already fully paid.') }
    const proof = sending ? b.data.proof! : undefined
    await client.query(
      `insert into workshop_payments (job_id, amount, pay_date, note, method, parts, proof_name, proof_mime, proof_data, created_by) values ($1, $2, $3, nullif($4, ''), $5, $6::jsonb, $7, $8, $9, $10)`,
      [job.id, amount, b.data.date, b.data.note, method, parts, proof?.name ?? null, proof ? proof.data.slice(5, proof.data.indexOf(';')) : null, proof?.data ?? null, req.user!.sub])
    await client.query('update workshop_jobs set paid = (select coalesce(sum(amount), 0) from workshop_payments where job_id = $1 and not deleted), version = version + 1, updated_at = now() where id = $1', [job.id])
    await client.query('commit')
    console.log(`[workshops] ${req.user!.code} registered a payment of ${amount} on ${code}`)
    res.status(201).json({ row: await oneJob(code) })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    dbError(res, err, 'workshop payment')
  } finally { client.release() }
})

// GET /api/workshops/jobs/:code/payments -> the payments of one work, newest first (the proof file itself is fetched on its own)
workshopsRouter.get('/jobs/:code/payments', read, can, async (req, res) => {
  try {
    const { rows } = await query(
      `select p.code as id, p.amount::float8 as amount, to_char(p.pay_date, 'YYYY-MM-DD') as date, coalesce(p.method, '') as method, p.parts, coalesce(p.note, '') as note,
              coalesce(p.proof_name, '') as "proofName", (p.proof_data is not null) as "hasProof"
         from workshop_payments p join workshop_jobs j on j.id = p.job_id
        where j.code = $1 and not j.deleted and not p.deleted order by p.pay_date desc, p.created_at desc limit 200`, [String(req.params.code)])
    res.json({ items: rows })
  } catch (err) { dbError(res, err, 'workshop payments') }
})

// GET /api/workshops/payments/:code/proof -> { name, data } (the proof as a data URL)
workshopsRouter.get('/payments/:code/proof', read, can, async (req, res) => {
  try {
    const r = (await query<{ name: string; data: string }>('select proof_name as name, proof_data as data from workshop_payments where code = $1 and not deleted and proof_data is not null', [String(req.params.code)])).rows[0]
    return r ? res.json(r) : fail(res, 404, 'NOT_FOUND', 'This payment has no proof')
  } catch (err) { return dbError(res, err, 'workshop payment proof') }
})

// DELETE /api/workshops/jobs/:code -> soft delete
workshopsRouter.delete('/jobs/:code', write, can, async (req, res) => {
  const code = String(req.params.code)
  try {
    if (!(await softDelete('workshop_jobs', code, req.user!.sub))) return fail(res, 404, 'NOT_FOUND', 'Not found')
    console.log(`[workshops] ${req.user!.code} deleted ${code}`)
    res.json({ ok: true })
  } catch (err) { dbError(res, err, 'workshop job delete') }
})

// GET /api/workshops/:code -> one workshop with the numbers of all its work
workshopsRouter.get('/:code', read, can, async (req, res) => {
  try {
    const w = (await query("select id, code, name, coalesce(number, '') as number, coalesce(address, '') as address, version from workshops where code = $1 and not deleted", [String(req.params.code)])).rows[0] as { id: string } | undefined
    if (!w) return fail(res, 404, 'NOT_FOUND', 'Not found')
    const s = (await query(
      `select count(*)::int as jobs, count(*) filter (where j.status <> 'Done')::int as open, count(*) filter (where j.status = 'Done')::int as done,
              coalesce(sum(j.qty) filter (where j.status <> 'Done'), 0)::float8 as "pendingPieces", coalesce(sum(${TOTAL}), 0)::float8 as "totalValue",
              coalesce(sum(greatest(0, ${TOTAL} - j.paid)) filter (where j.direction = 'sending'), 0)::float8 as owe,
              coalesce(sum(greatest(0, ${TOTAL} - j.paid)) filter (where j.direction = 'receiving'), 0)::float8 as collect,
              count(*) filter (where j.direction = 'sending')::int as sending, count(*) filter (where j.direction = 'receiving')::int as receiving,
              coalesce(array_agg(distinct j.work), '{}') as works
         from workshop_jobs j where j.workshop_id = $1 and not j.deleted`, [w.id])).rows[0]
    const { id: _id, ...row } = w
    res.json({ workshop: row, stats: s })
  } catch (err) { dbError(res, err, 'workshop read') }
})

// PATCH /api/workshops/:code  { name, number, address, version } -> the workshop itself (every job of it shows the new details)
workshopsRouter.patch('/:code', write, can, async (req, res) => {
  const b = z.object({ name: text(80).min(1), number: text(20).default(''), address: text(160).default(''), version: z.number().int().positive() }).safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', 'The name of the workshop is required')
  const d = b.data
  const code = String(req.params.code)
  try {
    const { rows } = await query("update workshops set name = $1, number = nullif($2, ''), address = nullif($3, ''), version = version + 1, updated_at = now() where code = $4 and version = $5 and not deleted returning code, name, coalesce(number, '') as number, coalesce(address, '') as address, version",
      [d.name, d.number, d.address, code, d.version])
    if (rows[0]) { console.log(`[workshops] ${req.user!.code} updated ${code}`); return res.json({ workshop: rows[0] }) }
    const exists = (await query('select 1 from workshops where code = $1 and not deleted', [code])).rows.length > 0
    return exists ? fail(res, 409, 'VERSION_CONFLICT', 'This workshop was changed by someone else. Reload and try again.') : fail(res, 404, 'NOT_FOUND', 'Not found')
  } catch (err) {
    if ((err as { code?: string }).code === '23505') return fail(res, 409, 'NUMBER_TAKEN', 'That workshop number is already used by another workshop.')
    dbError(res, err, 'workshop update')
  }
})
