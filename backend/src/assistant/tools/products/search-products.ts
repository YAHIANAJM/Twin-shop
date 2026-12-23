import { query } from '../../../db/pool'
import type { Tool } from '../../types'
import { like, matches, str } from '../_shared/helpers'

// Category: products. Read-only. Source tables: products, categories, clients, product_materials (recipe).
export const searchProducts: Tool<{ query?: string; low_stock_only?: boolean; with_recipe?: boolean }> = {
  name: 'search_products',
  title: 'Check products',
  category: 'products',
  requiresPage: 'Products',
  description: 'Find products by name, SKU or code: stock, minimum, price, stage, client. with_recipe adds the materials per piece. For product stock questions.',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string' },
      low_stock_only: { type: 'boolean' },
      with_recipe: { type: 'boolean' },
    },
  },
  async run(args) {
    const q = str(args.query)
    const where: string[] = ['not p.deleted']
    const params: unknown[] = []
    if (q) {
      params.push(like(q))
      where.push('(p.name ilike $1 or p.sku ilike $1 or p.code ilike $1)')
    }
    if (args.low_stock_only) where.push('p.stock_qty <= p.min_stock')
    const recipe = args.with_recipe
      ? `, coalesce((select json_agg(json_build_object('material', m.name, 'qty_per_unit', pm.qty_per_unit, 'unit', m.unit, 'waste_percent', pm.waste_percent))
                       from product_materials pm join materials m on m.id = pm.material_id where pm.product_id = p.id), '[]') as recipe`
      : ''
    const { rows } = await query(
      `select p.code, p.sku, p.name, coalesce(p.category_text, c.name) as category, cl.company_name as requested_by_client, p.stage, p.unit,
              p.stock_qty::float8 as stock, p.min_stock::float8 as min_stock, p.selling_price::float8 as unit_price, p.status${recipe}
         from products p
         left join categories c on c.id = p.category_id
         left join clients cl on cl.id = p.client_id
        ${where.length ? 'where ' + where.join(' and ') : ''}
        order by p.name`,
      params,
    )
    return { data: matches(rows, 'Several products match. Ask which one (name, SKU or code).') }
  },
}
