import { query } from '../../../db/pool'
import type { Tool } from '../../types'

// Category: summary (the Dashboard / Financial Reports numbers). Read-only. Source tables: clients, suppliers, products, materials, invoices, payments, expenses, purchases.
export const getBusinessSummary: Tool<{ period?: string }> = {
  name: 'get_business_summary',
  title: 'Business summary',
  category: 'summary',
  requiresPage: 'Financial Reports',
  description: 'Totals: clients, suppliers, products, stock value, revenue and expenses for the period, what clients owe and what we owe suppliers.',
  parameters: { type: 'object', properties: { period: { type: 'string', enum: ['month', 'all'], description: 'month = this calendar month (default), all = since the beginning.' } } },
  async run(args) {
    const all = args.period === 'all'
    const from = all ? '1900-01-01' : new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString().slice(0, 10)
    const { rows } = await query(
      `select
         (select count(*) from clients where not deleted)::int as clients,
         (select count(*) from suppliers where not deleted)::int as suppliers,
         (select count(*) from products where not deleted)::int as products,
         coalesce((select sum(stock_qty * unit_cost) from products where not deleted), 0)::float8 as products_stock_value,
         coalesce((select sum(stock_qty * unit_cost) from materials where not deleted), 0)::float8 as materials_stock_value,
         coalesce((select sum(total) from invoices where invoice_date >= $1), 0)::float8 as revenue,
         coalesce((select sum(amount) from expenses where expense_date >= $1), 0)::float8 as expenses,
         coalesce((select sum(total) from invoices), 0)::float8 - coalesce((select sum(amount) from payments where invoice_id is not null), 0)::float8 as clients_owe_us,
         coalesce((select sum(total) from purchases where status <> 'cancelled'), 0)::float8 - coalesce((select sum(amount) from payments where purchase_id is not null), 0)::float8 as we_owe_suppliers`,
      [from],
    )
    const r = rows[0] as Record<string, number>
    const round = (n: number) => Math.round(n * 100) / 100
    return { data: { period: all ? 'all time' : 'this month', ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' && /value|revenue|expenses|owe/.test(k) ? round(v) : v])) } }
  },
}
