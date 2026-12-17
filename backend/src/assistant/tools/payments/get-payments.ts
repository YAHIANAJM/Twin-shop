import { query } from '../../../db/pool'
import type { Tool } from '../../types'
import { matches } from '../_shared/helpers'

// Category: payments. Read-only. Source tables: payments, invoices, clients, purchases, suppliers.
// Money IN = against a client invoice. Money OUT = against a supplier purchase.
export const getPayments: Tool<{ days?: number; direction?: string }> = {
  name: 'get_payments',
  title: 'Check payments',
  category: 'payments',
  requiresPage: 'Payments',
  description: 'Payments of the last N days (default 7): money in from clients, out to suppliers, with totals.',
  parameters: {
    type: 'object',
    properties: {
      days: { type: 'integer' },
      direction: { type: 'string', enum: ['in', 'out'] },
    },
  },
  async run(args) {
    const days = Math.min(Math.max(Math.trunc(Number(args.days)) || 7, 1), 365)
    const { rows } = await query(
      `select p.ref, p.payment_date, p.amount::float8 as amount, p.method,
              case when p.invoice_id is not null then 'in' else 'out' end as direction,
              coalesce(c.company_name, s.company_name) as party
         from payments p
         left join invoices i on i.id = p.invoice_id left join clients c on c.id = i.client_id
         left join purchases pu on pu.id = p.purchase_id left join suppliers s on s.id = pu.supplier_id
        where p.payment_date >= current_date - $1::int
        order by p.payment_date desc, p.ref`,
      [days],
    )
    const list = (rows as { direction: string; amount: number }[]).filter((r) => !args.direction || r.direction === args.direction)
    const sum = (d: string) => Math.round(list.filter((r) => r.direction === d).reduce((n, r) => n + r.amount, 0) * 100) / 100
    return { data: { days, total_in: sum('in'), total_out: sum('out'), ...matches(list, '') } }
  },
}
