import { locale } from './i18n/translate'
export type Entry = { id: string; [key: string]: string | number | undefined }
export type Line = { product: string; qty: number; price: number }
export type Delivery = { id: string; party: string; date: string; time?: string; lines: Line[]; discount: number; notes: string; confirmed: boolean; version?: number }
export type InvoiceItem = { description: string; qty: number; price: number }
export type Bill = { id: string; type: 'Sales' | 'Purchase'; party: string; date: string; due: string; total: number; links: string[]; attachment?: string; items?: InvoiceItem[]; notes?: string }
export type Payment = { id: string; invoice: string; date: string; total: number; method: string; reference: string; notes: string; delivery?: string; file?: string; fileUrl?: string }
export type Store = { clients: Entry[]; suppliers: Entry[]; products: Entry[]; deliveries: Delivery[]; invoices: Bill[]; payments: Payment[]; movements: Entry[]; expenses: Entry[]; employees: Entry[]; attendance: Entry[]; categories: Entry[]; logs: Entry[]; payroll: Entry[]; users: Entry[] }
export type Key = keyof Store | 'stock'
export const day = (value = new Date()) => value.toLocaleDateString('sv-SE')
export const offset = (n: number, from = day()) => { const date = new Date(`${from}T12:00:00`); date.setDate(date.getDate() + n); return day(date) }
export const pretty = (value: string) => value ? new Date(`${value}T12:00:00`).toLocaleDateString(locale(), { month: 'short', day: 'numeric', year: 'numeric' }) : '—'
export const cash = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n)
export const round = (n: number) => Math.round(n * 100) / 100
export const amount = (doc: Delivery) => round(doc.lines.reduce((a, l) => a + l.qty * l.price, 0) * (1 - doc.discount / 100))
export const paid = (s: Store, bill: Bill) => round(s.payments.filter((p) => p.invoice === bill.id).reduce((a, p) => a + p.total, 0))
export const remaining = (s: Store, bill: Bill) => round(bill.total - paid(s, bill))
export const status = (s: Store, bill?: Bill) => !bill ? 'Unpaid' : remaining(s, bill) <= 0 ? 'Paid' : bill.due < day() ? 'Overdue' : paid(s, bill) > 0 ? 'Partially Paid' : 'Unpaid'
export const nameOf = (s: Store, id: unknown) => [...s.clients, ...s.suppliers, ...s.products, ...s.employees, ...s.categories].find((r) => r.id === id)?.name?.toString() ?? '—'
// The stock of a product is kept by the server (it changes when a delivery is delivered or a movement is recorded).
export const stock = (s: Store, id: string) => Number(s.products.find((p) => p.id === id)?.stock ?? 0)
export const linked = (s: Store, id: string) => s.invoices.find((b) => b.links.includes(id))
export const next = (rows: {id: string}[], prefix: string) => `${prefix}-${String(Math.max(0, ...rows.map((r) => Number(r.id.match(/\d+$/)?.[0] ?? 0))) + 1).padStart(3, '0')}`
export const weekStart = () => offset(-((new Date().getDay() + 6) % 7))
export const expenseCategories = ['Rent', 'Electricity', 'Water', 'Internet & Phone', 'Maintenance', 'Transportation', 'Office Supplies', 'Salaries', 'Other Expenses']
// Only two roles. There is ONE Director / Admin and any number of Assistants; every user is identified by a unique id (USR-xxx) and name.
export const roles = ['Director / Admin', 'Assistant']

/** Starting data of the workspace: completely empty (no demo records). Real data comes from the database. */
export function seed(): Store {
  return { clients: [], suppliers: [], products: [], categories: [], deliveries: [], invoices: [], payments: [], movements: [], expenses: [], employees: [], attendance: [], logs: [], payroll: [], users: [] }
}
