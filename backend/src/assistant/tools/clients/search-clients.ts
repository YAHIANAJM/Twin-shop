import { query } from '../../../db/pool'
import type { Tool } from '../../types'
import { like, matches, str } from '../_shared/helpers'

// Category: clients. Read-only. Source tables: clients, products (designs they asked for), orders.
export const searchClients: Tool<{ query?: string }> = {
  name: 'search_clients',
  title: 'Search clients',
  category: 'clients',
  requiresPage: 'Clients',
  description: 'Find clients by name, contact, phone or code; no query = list all. Returns details, their products and open orders.',
  parameters: { type: 'object', properties: { query: { type: 'string' } } },
  async run(args) {
    const q = str(args.query)
    const params = q ? [like(q)] : []
    const { rows } = await query(
      `select c.code, c.company_name, c.contact_person, c.phone, c.email, c.address, c.status,
              coalesce((select array_agg(p.name order by p.name) from products p where p.client_id = c.id and not p.deleted), '{}') as products,
              (select count(*) from orders o where o.client_id = c.id and o.status = 'open')::int as open_orders
         from clients c
        where not c.deleted ${q ? `and (c.company_name ilike $1 or c.contact_person ilike $1 or c.phone ilike $1 or c.code ilike $1)` : ''}
        order by c.company_name`,
      params,
    )
    const { rows: total } = await query<{ n: number }>('select count(*)::int as n from clients where not deleted')
    return { data: { total_clients: total[0].n, ...matches(rows, 'Several clients match. Ask the user for the product name or the client number (code or phone).') } }
  },
}
