import { query } from '../../../db/pool'
import type { Tool } from '../../types'
import { like, matches, parseDate, str } from '../_shared/helpers'

// Category: attendance. Read-only. Source tables: employees, attendance.
// A day with no attendance row means "not recorded yet" - that is NOT the same as absent, and the model is told so.
export const getAttendance: Tool<{ date?: string; employee?: string }> = {
  name: 'get_attendance',
  title: 'Check attendance',
  category: 'attendance',
  requiresPage: 'Attendance',
  description: 'Who came to work on a day (default today); pass employee for one person. No record = not_recorded, not absent.',
  parameters: {
    type: 'object',
    properties: {
      date: { type: 'string' },
      employee: { type: 'string' },
    },
  },
  async run(args) {
    const date = parseDate(args.date)
    const e = str(args.employee)
    const { rows } = await query(
      `select e.code, e.full_name, coalesce(a.status::text, 'not_recorded') as status, coalesce(a.overtime_hours, 0)::float8 as overtime_hours
         from employees e
         left join attendance a on a.employee_id = e.id and a.work_date = $1
        where e.status = 'active' and not e.deleted ${e ? 'and (e.full_name ilike $2 or e.code ilike $2)' : ''}
        order by e.full_name`,
      e ? [date, like(e)] : [date],
    )
    const counts: Record<string, number> = {}
    for (const r of rows as { status: string }[]) counts[r.status] = (counts[r.status] ?? 0) + 1
    return { data: { date, summary: counts, ...matches(rows, 'Several employees match. Ask the user for the last name.') } }
  },
}
