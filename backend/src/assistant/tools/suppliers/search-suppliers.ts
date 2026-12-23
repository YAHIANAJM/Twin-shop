import { query } from '../../../db/pool'
import type { Tool } from '../../types'
import { like, matches, str } from '../_shared/helpers'

// Category: suppliers (they supply MATERIALS only). Read-only. Source tables: suppliers, materials.
export const searchSuppliers: Tool<{ query?: string }> = {
  name: 'search_suppliers',
  title: 'Search suppliers',
  category: 'suppliers',
  requiresPage: 'Suppliers',
  description: 'Find suppliers by name, contact, phone or code, with the materials they supply. No query = all.',
  parameters: { type: 'object', properties: { query: { type: 'string' } } },
  async run(args) {
    const q = str(args.query)
    const { rows } = await query(
      `select s.code, s.company_name, s.contact_person, s.phone, s.email, s.status,
              coalesce((select array_agg(m.name order by m.name) from materials m where m.supplier_id = s.id and not m.deleted), '{}') as materials
         from suppliers s
        where not s.deleted ${q ? 'and (s.company_name ilike $1 or s.contact_person ilike $1 or s.phone ilike $1 or s.code ilike $1)' : ''}
        order by s.company_name`,
      q ? [like(q)] : [],
    )
    const { rows: total } = await query<{ n: number }>('select count(*)::int as n from suppliers where not deleted')
    return { data: { total_suppliers: total[0].n, ...matches(rows, 'Several suppliers match. Ask which one (name, phone or code).') } }
  },
}
