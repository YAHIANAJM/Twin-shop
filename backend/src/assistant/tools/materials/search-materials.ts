import { query } from '../../../db/pool'
import type { Tool } from '../../types'
import { like, matches, str } from '../_shared/helpers'

// Category: materials (raw stock: fabric, zippers, thread...). Read-only. Source tables: materials, suppliers.
export const searchMaterials: Tool<{ query?: string; low_stock_only?: boolean }> = {
  name: 'search_materials',
  title: 'Check materials',
  category: 'materials',
  requiresPage: 'Stock Overview',
  description: 'Find raw materials by name or code: stock, unit, minimum, supplier. low_stock_only = materials running low.',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string' },
      low_stock_only: { type: 'boolean' },
    },
  },
  async run(args) {
    const q = str(args.query)
    const where: string[] = ['not m.deleted']
    const params: unknown[] = []
    if (q) {
      params.push(like(q))
      where.push('(m.name ilike $1 or m.code ilike $1)')
    }
    if (args.low_stock_only) where.push('m.stock_qty <= m.min_stock')
    const { rows } = await query(
      `select m.code, m.name, m.unit, m.stock_qty::float8 as stock, m.min_stock::float8 as min_stock,
              (m.stock_qty <= m.min_stock) as is_low, s.company_name as supplier, m.status
         from materials m left join suppliers s on s.id = m.supplier_id
        ${where.length ? 'where ' + where.join(' and ') : ''}
        order by m.name`,
      params,
    )
    return { data: matches(rows, 'Several materials match. Ask which one (name or code).') }
  },
}
