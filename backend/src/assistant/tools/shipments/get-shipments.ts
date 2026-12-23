import { query } from '../../../db/pool'
import type { Tool } from '../../types'
import { matches, parseDate, str } from '../_shared/helpers'

// Category: shipments ("deliveries" in everyday language). Read-only. Source tables: deliveries, delivery_lines, clients, products.
export const getShipments: Tool<{ date?: string; status?: string; client?: string }> = {
  name: 'get_shipments',
  title: 'Check deliveries',
  category: 'shipments',
  requiresPage: 'Deliveries',
  description: 'Deliveries on a date (default today) with time, status, products, quantities and totals. date "all" ignores the date. status: on_the_way or delivered.',
  parameters: {
    type: 'object',
    properties: {
      date: { type: 'string' },
      status: { type: 'string', enum: ['on_the_way', 'delivered'] },
      client: { type: 'string' },
    },
  },
  async run(args) {
    const all = str(args.date).toLowerCase() === 'all'
    const date = all ? null : parseDate(args.date)
    const params: unknown[] = []
    const where: string[] = ['not d.deleted']
    if (date) { params.push(date); where.push(`d.delivery_date = $${params.length}`) }
    if (args.status) { params.push(str(args.status)); where.push(`d.status = $${params.length}`) }
    if (args.client) { params.push(`%${str(args.client)}%`); where.push(`c.company_name ilike $${params.length}`) }
    const { rows } = await query(
      `select d.code as ref, d.delivery_date, to_char(d.delivery_time, 'HH24:MI') as time, d.status, c.company_name as client,
              round((select coalesce(sum(l.qty * l.unit_price), 0) from delivery_lines l where l.delivery_id = d.id) * (1 - d.discount_percent / 100), 2)::float8 as total,
              coalesce((select json_agg(json_build_object('product', p.name, 'qty', l.qty::float8, 'unit_price', l.unit_price::float8) order by l.position)
                          from delivery_lines l join products p on p.id = l.product_id where l.delivery_id = d.id), '[]') as lines
         from deliveries d join clients c on c.id = d.client_id
        ${where.length ? 'where ' + where.join(' and ') : ''}
        order by d.delivery_date desc, d.code desc`,
      params,
    )
    return { data: { date: date ?? 'all', ...matches(rows, 'Several deliveries match. Ask the user which client or reference.') } }
  },
}
