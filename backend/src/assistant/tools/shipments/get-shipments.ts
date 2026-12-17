import { query } from '../../../db/pool'
import type { Tool } from '../../types'
import { matches, parseDate, str } from '../_shared/helpers'

// Category: shipments ("deliveries" in everyday language). Read-only. Source tables: shipments, orders, clients, shipment_lines, order_lines, products.
export const getShipments: Tool<{ date?: string; status?: string; client?: string }> = {
  name: 'get_shipments',
  title: 'Check deliveries',
  category: 'shipments',
  requiresPage: 'Clients',
  description: 'Deliveries (shipments) on a date (default today) with status and products. date "all" ignores the date.',
  parameters: {
    type: 'object',
    properties: {
      date: { type: 'string' },
      status: { type: 'string', enum: ['draft', 'confirmed', 'cancelled'] },
      client: { type: 'string' },
    },
  },
  async run(args) {
    const all = str(args.date).toLowerCase() === 'all'
    const date = all ? null : parseDate(args.date)
    const params: unknown[] = []
    const where: string[] = []
    if (date) { params.push(date); where.push(`s.shipment_date = $${params.length}`) }
    if (args.status) { params.push(str(args.status)); where.push(`s.status = $${params.length}::shipment_status`) }
    if (args.client) { params.push(`%${str(args.client)}%`); where.push(`c.company_name ilike $${params.length}`) }
    const { rows } = await query(
      `select s.ref, s.shipment_date, s.status, o.ref as order_ref, c.company_name as client,
              coalesce((select json_agg(json_build_object('product', p.name, 'qty', sl.qty::float8))
                          from shipment_lines sl join order_lines ol on ol.id = sl.order_line_id join products p on p.id = ol.product_id
                         where sl.shipment_id = s.id), '[]') as lines
         from shipments s join orders o on o.id = s.order_id join clients c on c.id = o.client_id
        ${where.length ? 'where ' + where.join(' and ') : ''}
        order by s.shipment_date desc, s.ref`,
      params,
    )
    return { data: { date: date ?? 'all', ...matches(rows, 'Several deliveries match. Ask the user which client or reference.') } }
  },
}
