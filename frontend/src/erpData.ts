import { locale } from './i18n/translate'
/** One colour of a product: its own code, stock, price and minimum. */
export type Variant = { id: string; color: string; colorHex?: string; stock: number; price: number; minimum: number; status: string }
export type Entry = { id: string; [key: string]: string | number | undefined }
/** The colours of a product row (the server sends them; they travel inside the row as JSON text). */
export const variantsOf = (r: Entry): Variant[] => { try { return r.variantList ? JSON.parse(String(r.variantList)) as Variant[] : [] } catch { return [] } }
export const pickVariant = (r: Entry, id?: string): Entry => {
  const list = variantsOf(r)
  if (!list.length) return r
  const v = list.find((x) => x.id === id) ?? list.find((x) => x.id === r.id) ?? list[0]
  return { ...r, ...v, name: r.baseName ?? r.name, groupId: r.groupId ?? r.id }
}
export type Line = { product: string; qty: number; price: number }
export type Delivery = { id: string; party: string; date: string; time?: string; lines: Line[]; discount: number; notes: string; confirmed: boolean; version?: number }
export type InvoiceItem = { description: string; qty: number; price: number }
export type Bill = { id: string; type: 'Sales' | 'Purchase'; party: string; date: string; due: string; total: number; links: string[]; attachment?: string; items?: InvoiceItem[]; notes?: string }
export type Payment = { id: string; invoice: string; date: string; total: number; method: string; reference: string; notes: string; parts?: { method: string; amount: number; reference: string }[]; delivery?: string; file?: string; fileUrl?: string }
export type Store = { clients: Entry[]; suppliers: Entry[]; products: Entry[]; deliveries: Delivery[]; invoices: Bill[]; payments: Payment[]; movements: Entry[]; expenses: Entry[]; employees: Entry[]; attendance: Entry[]; categories: Entry[]; logs: Entry[]; payroll: Entry[]; advances: Entry[]; users: Entry[] }
export type Key = keyof Store | 'stock' | 'workshops'
/** What is shown when a field has no data: the word "None" for text (a number that is empty is shown as 0). */
export const none = (v: unknown): any => v === 0 ? 0 : v == null || v === '' || v === false || v === '—' ? 'None' : v
export const day = (value = new Date()) => value.toLocaleDateString('sv-SE')
export const offset = (n: number, from = day()) => { const date = new Date(`${from}T12:00:00`); date.setDate(date.getDate() + n); return day(date) }
export const pretty = (value: string) => value ? new Date(`${value}T12:00:00`).toLocaleDateString(locale(), { month: 'short', day: 'numeric', year: 'numeric' }) : 'None'
export const cash = (n: number) => `${new Intl.NumberFormat('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n)} DH`
export const round = (n: number) => Math.round(n * 100) / 100
export const amount = (doc: Delivery) => round(doc.lines.reduce((a, l) => a + l.qty * l.price, 0) * (1 - doc.discount / 100))
// A payment is made to an invoice, or straight to one delivery note (BL) that has no invoice: then `invoice` is empty and `delivery` holds the BL.
// When BLs are later grouped into an invoice, what was already paid on them counts toward that invoice.
export const paid = (s: Store, bill: Bill) => round(s.payments.filter((p) => p.invoice === bill.id || (!p.invoice && !!p.delivery && bill.links.includes(p.delivery))).reduce((a, p) => a + p.total, 0))
export const remaining = (s: Store, bill: Bill) => round(bill.total - paid(s, bill))
export const status = (s: Store, bill?: Bill) => !bill ? 'Unpaid' : remaining(s, bill) <= 0 ? 'Paid' : bill.due < day() ? 'Overdue' : paid(s, bill) > 0 ? 'Partially Paid' : 'Unpaid'
export const nameOf = (s: Store, id: unknown) => [...s.clients, ...s.suppliers, ...s.products, ...s.employees, ...s.categories].find((r) => r.id === id)?.name?.toString() ?? 'None'
// The stock of a product is kept by the server (it changes when a delivery is delivered or a movement is recorded).
export const stock = (s: Store, id: string) => Number(s.products.find((p) => p.id === id)?.stock ?? 0)
export const linked = (s: Store, id: string) => s.invoices.find((b) => b.links.includes(id))
/** What is still to pay on a delivery note that has no invoice. */
export const noteLeft = (s: Store, d: Delivery) => round(amount(d) - s.payments.filter((p) => !p.invoice && p.delivery === d.id).reduce((a, p) => a + p.total, 0))
export const noteStatus = (s: Store, d: Delivery) => noteLeft(s, d) <= 0 ? 'Paid' : noteLeft(s, d) < amount(d) ? 'Partially Paid' : 'Unpaid'
/** What one delivery note inside an invoice has received: the payments of the invoice go to its notes, the oldest first, so every note has its own status. */
export function noteShare(s: Store, d: Delivery) {
  const bill = linked(s, d.id)
  if (!bill) return undefined
  let left = paid(s, bill)
  const notes = bill.links.map((id) => s.deliveries.find((x) => x.id === id)).filter((x): x is Delivery => !!x)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.time ?? '').localeCompare(String(b.time ?? '')) || a.id.localeCompare(b.id))
  for (const n of notes) {
    const total = amount(n), got = round(Math.min(total, Math.max(0, left)))
    left = round(left - got)
    if (n.id === d.id) return { bill, total, paid: got, left: round(total - got) }
  }
  return undefined
}
/** The payment status of a delivery note: its own share of its invoice, or its own payments when it is in no invoice. */
export function noteState(s: Store, d: Delivery) {
  const sh = noteShare(s, d)
  if (!sh) return noteStatus(s, d)
  return sh.left <= 0 ? 'Paid' : sh.bill.due < day() ? 'Overdue' : sh.paid > 0 ? 'Partially Paid' : 'Unpaid'
}
/** The delivery notes of a client (or of everyone) that are in no invoice and still have something to pay. */
export const openNotes = (s: Store, party = '') => s.deliveries.filter((d) => (!party || d.party === party) && !linked(s, d.id) && noteLeft(s, d) > 0)
export const looseBalance = (s: Store, party = '') => round(openNotes(s, party).reduce((n, d) => n + noteLeft(s, d), 0))
/** The client a payment belongs to: the one of its invoice, or of its delivery note. */
export const payerOf = (s: Store, p: Payment) => s.invoices.find((b) => b.id === p.invoice)?.party ?? s.deliveries.find((d) => d.id === p.delivery)?.party
export const next = (rows: {id: string}[], prefix: string) => `${prefix}-${String(Math.max(0, ...rows.map((r) => Number(r.id.match(/\d+$/)?.[0] ?? 0))) + 1).padStart(3, '0')}`
export const weekStart = () => offset(-((new Date().getDay() + 6) % 7))
export const expenseCategories = ['Rent', 'Electricity', 'Water', 'Internet & Phone', 'Maintenance', 'Transportation', 'Office Supplies', 'Salaries', 'Other Expenses']
// Only two roles. There is ONE Director / Admin and any number of Assistants; every user is identified by a unique id (USR-xxx) and name.
export const roles = ['Director / Admin', 'Assistant']

/** Starting data of the workspace: completely empty (no demo records). Real data comes from the database. */
export function seed(): Store {
  return { clients: [], suppliers: [], products: [], categories: [], deliveries: [], invoices: [], payments: [], movements: [], expenses: [], employees: [], attendance: [], logs: [], payroll: [], advances: [], users: [] }
}
