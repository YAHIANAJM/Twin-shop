import { Router, type Request } from 'express'
import { z } from 'zod'
import { allowedPages } from '../assistant/access'
import { authenticateToken } from '../auth/middleware'
import { pool, query } from '../db/pool'
import { rateLimit } from 'express-rate-limit'
import { dbError, fail, readLimit } from '../people/parties'

// Invoices, payments, expenses, attendance, payroll, categories and the activity log: one JSON record each, saved so a refresh never loses them.
// A picture or PDF on a record is stored apart (erp_files); the record keeps a short marker and the file is fetched only when someone opens it.
export const recordsRouter = Router()
recordsRouter.use(authenticateToken)
const read = readLimit()
// the page saves a moment after every change, so this route gets more room than the other writes
const write = rateLimit({ keyGenerator: (req: Request) => req.user?.sub ?? 'anon', validate: { keyGeneratorIpFallback: false }, windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false, handler: (_req, res) => { fail(res, 429, 'RATE_LIMITED', 'Too many requests, slow down a little.') } })

const FINANCE = ['Invoices', 'Payments', 'Deliveries', 'Clients', 'Suppliers', 'Dashboard', 'Financial Reports']
const KINDS = {
  invoices: { read: FINANCE, write: ['Invoices', 'Deliveries'] },
  payments: { read: FINANCE, write: ['Payments', 'Invoices', 'Deliveries'] },
  expenses: { read: ['Expenses', 'Dashboard', 'Financial Reports'], write: ['Expenses'] },
  attendance: { read: ['Attendance', 'Weekly Payroll', 'Employees', 'Dashboard', 'Financial Reports'], write: ['Attendance'] },
  payroll: { read: ['Weekly Payroll', 'Employees', 'Dashboard', 'Financial Reports'], write: ['Weekly Payroll'] },
  advances: { read: ['Attendance', 'Weekly Payroll', 'Employees', 'Dashboard', 'Financial Reports'], write: ['Attendance', 'Weekly Payroll'] }, // money given to an employee before payday; taken off his weekly payroll
  categories: { read: ['Products', 'Stock Overview', 'Dashboard', 'Financial Reports'], write: ['Products', 'Stock Overview'] },
  logs: { read: ['Activity Logs', 'Clients'], write: [] as string[] }, // anybody signed in may add a line to the log
} as const
type Kind = keyof typeof KINDS
const kinds = Object.keys(KINDS) as [Kind, ...Kind[]]
const FILE_FIELDS = ['attachment', 'fileUrl'] as const
const LIMIT: Record<Kind, number> = { invoices: 3000, payments: 5000, expenses: 3000, attendance: 8000, payroll: 3000, advances: 5000, categories: 500, logs: 300 }
const marker = (kind: string, id: string, field: string) => `erp-file:${kind}:${id}:${field}`

const mayRead = (pages: string[], k: Kind) => k === 'logs' || (KINDS[k].read as readonly string[]).some((p) => pages.includes(p))
const mayWrite = (pages: string[], k: Kind) => k === 'logs' || (KINDS[k].write as readonly string[]).some((p) => pages.includes(p))
const pagesOf = (req: Request) => allowedPages({ user: req.user! })

// GET /api/erp/records?kinds=invoices,payments  ->  { records: { invoices: [...], payments: [...] } }  (only the kinds this person may read)
recordsRouter.get('/records', read, async (req, res) => {
  const wanted = String(req.query.kinds ?? '').split(',').filter((k): k is Kind => k in KINDS)
  try {
    const pages = await pagesOf(req)
    const records: Record<string, unknown[]> = {}
    for (const k of wanted.length ? wanted : kinds) {
      if (!mayRead(pages, k)) continue
      const { rows } = await query<{ data: unknown }>('select data from erp_records where kind = $1 and not deleted order by created_at desc, id desc limit $2', [k, LIMIT[k]])
      records[k] = rows.map((r) => r.data)
    }
    res.json({ records })
  } catch (err) { dbError(res, err, 'erp records') }
})

// GET /api/erp/files/invoices/INV-001/attachment  ->  { dataUrl }
recordsRouter.get('/files/:kind/:id/:field', read, async (req, res) => {
  const p = z.object({ kind: z.enum(kinds), id: z.string().max(40), field: z.enum(FILE_FIELDS) }).safeParse(req.params)
  if (!p.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid request')
  try {
    if (!mayRead(await pagesOf(req), p.data.kind)) return fail(res, 403, 'FORBIDDEN', 'You do not have access to this')
    const { rows } = await query<{ data: string }>('select data from erp_files where kind = $1 and id = $2 and field = $3 and exists (select 1 from erp_records r where r.kind = $1 and r.id = $2 and not r.deleted)', [p.data.kind, p.data.id, p.data.field])
    if (!rows[0]) return fail(res, 404, 'NOT_FOUND', 'File not found')
    res.json({ dataUrl: rows[0].data })
  } catch (err) { dbError(res, err, 'erp file') }
})

const id = z.string().trim().regex(/^[A-Za-z0-9._-]{1,40}$/)
const dataUrl = z.string().regex(/^data:(image\/(png|jpeg|webp|gif)|application\/pdf);base64,[A-Za-z0-9+/=]+$/).max(3_000_000)
const upsert = z.object({
  kind: z.enum(kinds),
  id,
  isNew: z.boolean().default(false),
  data: z.record(z.string(), z.unknown()),
  files: z.record(z.enum(FILE_FIELDS), dataUrl).default({}),
})
const sync = z.object({ upserts: z.array(upsert).max(200).default([]), deletes: z.array(z.object({ kind: z.enum(kinds), id })).max(200).default([]) })

// POST /api/erp/sync  { upserts: [{ kind, id, isNew, data, files }], deletes: [{ kind, id }] }  -- everything in one go, all or nothing.
// A new record whose id is already taken (someone else saved first) is not written: it is answered in `conflicts`. A new log line is simply renumbered.
recordsRouter.post('/sync', write, async (req, res) => {
  const b = sync.safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid request')
  const conflicts: { kind: Kind; id: string }[] = []
  const client = await pool.connect()
  try {
    const pages = await pagesOf(req)
    for (const x of [...b.data.upserts, ...b.data.deletes]) if (!mayWrite(pages, x.kind)) return fail(res, 403, 'FORBIDDEN', 'You do not have access to this')
    // the activity log is only ever added to: nobody can change or remove a line
    if (b.data.deletes.some((d) => d.kind === 'logs') || b.data.upserts.some((u) => u.kind === 'logs' && !u.isNew)) return fail(res, 403, 'FORBIDDEN', 'The activity log cannot be changed')
    await client.query('begin')
    for (const d of b.data.deletes) await client.query('update erp_records set deleted = true, deleted_at = now(), deleted_by = $3 where kind = $1 and id = $2 and not deleted', [d.kind, d.id, req.user!.sub]) // soft delete: the row stays
    for (const u of b.data.upserts) {
      let rid = u.id
      const data: Record<string, unknown> = { ...u.data, id: rid }
      for (const f of FILE_FIELDS) if (typeof data[f] === 'string' && (data[f] as string).startsWith('blob:')) delete data[f] // a file that could not be saved
      // a number that only a deleted record used is free again: the new record takes its place
      const insert = 'insert into erp_records (kind, id, data, created_by, updated_by) values ($1,$2,$3,$4,$4) on conflict (kind, id) do update set data = excluded.data, created_by = excluded.created_by, updated_by = excluded.updated_by, created_at = now(), updated_at = now(), deleted = false, deleted_at = null, deleted_by = null where erp_records.deleted returning id'
      if (u.isNew) {
        let done = (await client.query(insert, [u.kind, rid, data, req.user!.sub])).rowCount === 1
        if (!done && u.kind === 'logs') { // a log line has no references: give it the next free number
          const n = Number((await client.query("select coalesce(max(substring(id from '\\d+$')::int), 0) as n from erp_records where kind = 'logs'")).rows[0].n) + 1
          rid = `${rid.replace(/\d+$/, '')}${String(n).padStart(3, '0')}`; data.id = rid
          done = (await client.query(insert, [u.kind, rid, data, req.user!.sub])).rowCount === 1
        }
        if (!done) {
          // the same record arriving twice (a lost answer, then a retry) is not a conflict
          const have = (await client.query('select data from erp_records where kind = $1 and id = $2 and not deleted', [u.kind, rid])).rows[0]?.data
          if (!have || JSON.stringify(have) !== JSON.stringify(data)) conflicts.push({ kind: u.kind, id: u.id })
          continue
        }
      } else {
        // an edit never brings back a record somebody deleted in the meantime: it is answered as a conflict
        const upd = await client.query('update erp_records set data = $3, updated_by = $4, updated_at = now() where kind = $1 and id = $2 and not deleted', [u.kind, rid, data, req.user!.sub])
        if (upd.rowCount !== 1) { conflicts.push({ kind: u.kind, id: u.id }); continue }
      }
      for (const f of FILE_FIELDS) {
        const file = u.files[f]
        if (file) {
          await client.query('insert into erp_files (kind, id, field, data) values ($1,$2,$3,$4) on conflict (kind, id, field) do update set data = excluded.data', [u.kind, rid, f, file])
          data[f] = marker(u.kind, rid, f)
        } else if (typeof data[f] !== 'string' || !(data[f] as string).startsWith('erp-file:')) {
          await client.query('delete from erp_files where kind = $1 and id = $2 and field = $3', [u.kind, rid, f]) // the file was removed from the record
        }
      }
      await client.query('update erp_records set data = $3 where kind = $1 and id = $2', [u.kind, rid, data])
    }
    await client.query('commit')
    res.json({ ok: true, conflicts })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    dbError(res, err, 'erp sync')
  } finally { client.release() }
})
