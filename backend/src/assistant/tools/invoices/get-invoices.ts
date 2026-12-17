import { query } from '../../../db/pool'
import type { Tool } from '../../types'
import { like, matches, str } from '../_shared/helpers'

// Category: invoices (sales invoices to clients). Read-only. Source tables: invoices, clients, payments.
// Paid / partial / unpaid / overdue is computed from the payments, exactly like the app does (it is not stored).
export const getInvoices: Tool<{ client?: string; status?: string }> = {
  name: 'get_invoices',
  title: 'Check invoices',
  category: 'invoices',
  requiresPage: 'Invoices',
  description: 'Sales invoices: total, paid, left, status (paid/partial/unpaid/overdue). Filter by client or status. For who owes money.',
  parameters: {
    type: 'object',
    properties: {
      client: { type: 'string' },
      status: { type: 'string', enum: ['paid', 'partial', 'unpaid', 'overdue', 'open'], description: 'open = everything not fully paid.' },
    },
  },
  async run(args) {
    const params: unknown[] = []
    const q = str(args.client)
    if (q) params.push(like(q))
    const { rows } = await query(
      `with x as (
         select i.ref, c.company_name as client, i.invoice_date, i.due_date, i.total::float8 as total,
                coalesce(sum(p.amount), 0)::float8 as paid
           from invoices i join clients c on c.id = i.client_id left join payments p on p.invoice_id = i.id
          ${q ? 'where c.company_name ilike $1 or i.ref ilike $1' : ''}
          group by i.id, c.id)
       select ref, client, invoice_date, due_date, total, paid, (total - paid) as left_to_pay,
              case when paid >= total and total > 0 then 'paid'
                   when due_date is not null and due_date < current_date then 'overdue'
                   when paid > 0 then 'partial' else 'unpaid' end as status
         from x order by invoice_date desc, ref`,
      params,
    )
    const want = str(args.status)
    const list = (rows as { status: string }[]).filter((r) => !want || (want === 'open' ? r.status !== 'paid' : r.status === want))
    const left = (list as unknown as { left_to_pay: number; status: string }[]).filter((r) => r.status !== 'paid').reduce((n, r) => n + r.left_to_pay, 0)
    return { data: { total_left_to_pay: Math.round(left * 100) / 100, ...matches(list, 'Several invoices match. Ask which client or reference.') } }
  },
}
