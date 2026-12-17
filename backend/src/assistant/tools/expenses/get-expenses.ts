import { query } from '../../../db/pool'
import type { Tool } from '../../types'
import { matches, str } from '../_shared/helpers'

// Category: expenses (rent, electricity...). Read-only. Source table: expenses.
export const getExpenses: Tool<{ days?: number; category?: string }> = {
  name: 'get_expenses',
  title: 'Check expenses',
  category: 'expenses',
  requiresPage: 'Expenses',
  description: 'Expenses of the last N days (default 30): total, by category, latest items.',
  parameters: {
    type: 'object',
    properties: {
      days: { type: 'integer' },
      category: { type: 'string', enum: ['rent', 'electricity', 'water', 'internet_phone', 'maintenance', 'transportation', 'office_supplies', 'salaries', 'other'] },
    },
  },
  async run(args) {
    const days = Math.min(Math.max(Math.trunc(Number(args.days)) || 30, 1), 365)
    const cat = str(args.category)
    const params: unknown[] = [days]
    if (cat) params.push(cat)
    const { rows } = await query(
      `select ref, expense_date, category, description, amount::float8 as amount, status
         from expenses where expense_date >= current_date - $1::int ${cat ? 'and category = $2::expense_category' : ''}
        order by expense_date desc, ref`,
      params,
    )
    const byCategory: Record<string, number> = {}
    for (const r of rows as { category: string; amount: number }[]) byCategory[r.category] = Math.round(((byCategory[r.category] ?? 0) + r.amount) * 100) / 100
    const total = Math.round(Object.values(byCategory).reduce((n, v) => n + v, 0) * 100) / 100
    return { data: { days, total, by_category: byCategory, ...matches(rows, '') } }
  },
}
