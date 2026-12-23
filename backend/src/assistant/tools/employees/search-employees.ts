import { query } from '../../../db/pool'
import type { Tool } from '../../types'
import { like, matches, str } from '../_shared/helpers'

// Category: employees. Read-only. Source table: employees. Pay details (daily_rate) are NOT returned: the assistant does not need them.
export const searchEmployees: Tool<{ query?: string }> = {
  name: 'search_employees',
  title: 'Search employees',
  category: 'employees',
  requiresPage: 'Employees',
  description: 'Find employees by name or code; no query = all. If several share a name, ask for the last name.',
  parameters: { type: 'object', properties: { query: { type: 'string' } } },
  async run(args) {
    const q = str(args.query)
    const { rows } = await query(
      `select code, full_name, department, position, phone, email, hire_date, status
         from employees where not deleted ${q ? 'and (full_name ilike $1 or code ilike $1)' : ''} order by full_name`,
      q ? [like(q)] : [],
    )
    const { rows: total } = await query<{ n: number }>("select count(*)::int as n from employees where status = 'active' and not deleted")
    return { data: { active_employees: total[0].n, ...matches(rows, 'Several employees match. Ask the user for the last name.') } }
  },
}
