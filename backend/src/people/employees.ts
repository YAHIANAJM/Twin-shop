import { Router } from 'express'
import { z } from 'zod'
import { allowedPages } from '../assistant/access'
import { authenticateToken } from '../auth/middleware'
import { query } from '../db/pool'
import { avatarImage, conditions, dbError, extraQuery, fail, likeOf, listQuery, needs, readLimit, softDelete, text, writeLimit } from './parties'

// Employees: the real table. Same rules as clients (page permission, rate limit, server-side pages, version check) plus the CIN (national ID card), unique per person.
export const employeesRouter = Router()
employeesRouter.use(authenticateToken)
const read = readLimit()
const write = writeLimit()

const COLUMNS = `code as id, full_name as name, coalesce(cin, '') as cin, coalesce(phone, '') as phone, coalesce(position, '') as position, coalesce(department, '') as department,
  to_char(hire_date, 'YYYY-MM-DD') as date, daily_rate::float as rate, overtime_enabled as "hasOvertime", overtime_hours::float8 as "overtimeHours", overtime_rate::float8 as "overtimeRate", initcap(status::text) as status, avatar_seed as "avatarSeed", avatar_image as "avatarImage", version, created_at as "createdAt"`

const body = z.object({
  name: text(120).min(1),
  cin: text(30).min(1),
  phone: text(40).min(1),
  position: text(80).min(1),
  department: text(80).optional(), // no longer asked for: when left out the stored one is kept
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rate: z.number().min(0).max(1_000_000),
  status: z.enum(['Active', 'Inactive']).default('Active'),
  hasOvertime: z.boolean().default(false), // works overtime shifts
  overtimeHours: z.number().min(0).max(24).default(0), // usual hours of one overtime shift
  overtimeRate: z.number().min(0).max(100_000).default(0), // DH per overtime hour
  avatarSeed: text(80).nullable().optional(),
  avatarImage,
})
const BAD = 'All fields are required (name, CIN, phone, position, a valid date and a salary)'
const isDuplicate = (err: unknown) => (err as { code?: string }).code === '23505'

// GET /api/employees?page=&pageSize=&q=&status=
employeesRouter.get('/', read, needs(['Employees']), async (req, res) => {
  const p = listQuery.safeParse(req.query)
  if (!p.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid page, size or filter')
  const { page, pageSize, q, status } = p.data
  const x = extraQuery.safeParse(req.query)
  if (!x.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid filter')
  const c = conditions("not deleted and ($1 = '' or full_name ilike $2 or cin ilike $2 or phone ilike $2 or position ilike $2 or department ilike $2 or code ilike $2) and ($3 = '' or status = lower($3)::record_status)", [q, likeOf(q), status])
  c.value('position = ?', x.data.position)
  c.flag('overtime_enabled', x.data.overtime)
  c.flag("coalesce(phone, '') <> ''", x.data.phone)
  c.value('hire_date >= ?::date', x.data.from)
  c.value('hire_date <= ?::date', x.data.to)
  c.value('daily_rate >= ?::numeric', x.data.min)
  c.value('daily_rate <= ?::numeric', x.data.max)
  try {
    const total = (await query<{ n: number }>(`select count(*)::int as n from employees where ${c.where}`, c.args)).rows[0].n
    const pages = Math.max(1, Math.ceil(total / pageSize))
    const current = Math.min(page, pages)
    const { rows } = await query(`select ${COLUMNS} from employees where ${c.where} order by created_at desc, code desc ${c.limit()}`, [...c.args, pageSize, (current - 1) * pageSize])
    res.json({ items: rows, total, page: current, pageSize, pages })
  } catch (err) { dbError(res, err, 'employees list') }
})

// GET /api/employees/facets -> the positions that exist (the choices of the Position filter)
employeesRouter.get('/facets', read, needs(['Employees']), async (_req, res) => {
  try { res.json({ positions: (await query<{ v: string }>("select distinct position as v from employees where not deleted and coalesce(position, '') <> '' order by 1")).rows.map((r) => r.v) }) } catch (err) { dbError(res, err, 'employees facets') }
})

// GET /api/employees/lookup -> id, name, status (+ the day rate for people who can open payroll) for attendance / payroll
employeesRouter.get('/lookup', read, needs(['Employees', 'Attendance', 'Weekly Payroll', 'Dashboard', 'Financial Reports']), async (req, res) => {
  try {
    const mine = await allowedPages({ user: req.user! })
    const withRate = mine.includes('Employees') || mine.includes('Weekly Payroll')
    const { rows } = await query(`select code as id, full_name as name, initcap(status::text) as status${withRate ? ', daily_rate::float as rate' : ''} from employees where not deleted order by full_name limit 2000`)
    res.json({ items: rows })
  } catch (err) { dbError(res, err, 'employees lookup') }
})

employeesRouter.post('/', write, needs(['Employees']), async (req, res) => {
  const b = body.safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', BAD)
  const d = b.data
  try {
    const { rows } = await query(
      `insert into employees (full_name, cin, phone, position, department, hire_date, daily_rate, status, avatar_seed, avatar_image, created_by, overtime_enabled, overtime_hours, overtime_rate)
       values ($1,$2,nullif($3,''),$4,$5,$6,$7,lower($8)::record_status,$9,$10,$11,$12,$13,$14) returning ${COLUMNS}`,
      [d.name, d.cin, d.phone, d.position, d.department ?? '', d.date, d.rate, d.status, d.avatarSeed ?? null, d.avatarImage ?? null, req.user!.sub, d.hasOvertime, d.hasOvertime ? d.overtimeHours : 0, d.hasOvertime ? d.overtimeRate : 0])
    console.log(`[employees] ${req.user!.code} created ${rows[0].id}`)
    res.status(201).json({ row: rows[0] })
  } catch (err) {
    if (isDuplicate(err)) return fail(res, 409, 'CIN_TAKEN', 'Another employee already has this CIN')
    dbError(res, err, 'employees create')
  }
})

employeesRouter.patch('/:code', write, needs(['Employees']), async (req, res) => {
  const b = body.extend({ version: z.number().int().positive() }).safeParse(req.body)
  if (!b.success) return fail(res, 400, 'BAD_REQUEST', BAD)
  const d = b.data
  const code = String(req.params.code)
  try {
    const { rows } = await query(
      `update employees set full_name=$1, cin=$2, phone=nullif($3,''), position=$4, department=coalesce($5, department), hire_date=$6, daily_rate=$7, status=lower($8)::record_status,
              avatar_seed = coalesce($9, avatar_seed),
              avatar_image = case when $11::boolean then $10 else avatar_image end,
              overtime_enabled = $14, overtime_hours = $15, overtime_rate = $16,
              version = version + 1, updated_at = now()
        where code = $12 and version = $13 and not deleted returning ${COLUMNS}`,
      [d.name, d.cin, d.phone, d.position, d.department ?? null, d.date, d.rate, d.status, d.avatarSeed ?? null, d.avatarImage ?? null, d.avatarImage !== undefined, code, d.version, d.hasOvertime, d.hasOvertime ? d.overtimeHours : 0, d.hasOvertime ? d.overtimeRate : 0])
    if (rows[0]) { console.log(`[employees] ${req.user!.code} updated ${rows[0].id}`); return res.json({ row: rows[0] }) }
    const exists = (await query('select 1 from employees where code = $1 and not deleted', [code])).rows.length > 0
    return exists ? fail(res, 409, 'VERSION_CONFLICT', 'This record was changed by someone else. Reload and try again.') : fail(res, 404, 'NOT_FOUND', 'Not found')
  } catch (err) {
    if (isDuplicate(err)) return fail(res, 409, 'CIN_TAKEN', 'Another employee already has this CIN')
    dbError(res, err, 'employees update')
  }
})

// DELETE /api/employees/:code -> soft delete (deleted = true); the row stays in the database
employeesRouter.delete('/:code', write, needs(['Employees']), async (req, res) => {
  const code = String(req.params.code)
  try {
    if (!(await softDelete('employees', code, req.user!.sub))) return fail(res, 404, 'NOT_FOUND', 'Not found')
    console.log(`[employees] ${req.user!.code} deleted ${code}`)
    res.json({ ok: true })
  } catch (err) { dbError(res, err, 'employees delete') }
})
