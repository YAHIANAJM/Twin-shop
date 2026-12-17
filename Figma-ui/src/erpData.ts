export type Entry = { id: string; [key: string]: string | number | undefined }
export type Line = { product: string; qty: number; price: number }
export type Delivery = { id: string; party: string; date: string; lines: Line[]; discount: number; notes: string; confirmed: boolean }
export type Bill = { id: string; type: 'Sales' | 'Purchase'; party: string; date: string; due: string; total: number; links: string[]; attachment?: string }
export type Payment = { id: string; invoice: string; date: string; total: number; method: string; reference: string; notes: string; delivery?: string }
export type Store = { clients: Entry[]; suppliers: Entry[]; products: Entry[]; deliveries: Delivery[]; invoices: Bill[]; payments: Payment[]; movements: Entry[]; expenses: Entry[]; employees: Entry[]; attendance: Entry[]; categories: Entry[]; logs: Entry[]; payroll: Entry[]; users: Entry[] }
export type Key = keyof Store | 'stock'
export const day = (value = new Date()) => value.toLocaleDateString('sv-SE')
export const offset = (n: number, from = day()) => { const date = new Date(`${from}T12:00:00`); date.setDate(date.getDate() + n); return day(date) }
export const pretty = (value: string) => value ? new Date(`${value}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'
export const cash = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n)
export const round = (n: number) => Math.round(n * 100) / 100
export const amount = (doc: Delivery) => round(doc.lines.reduce((a, l) => a + l.qty * l.price, 0) * (1 - doc.discount / 100))
export const paid = (s: Store, bill: Bill) => round(s.payments.filter((p) => p.invoice === bill.id).reduce((a, p) => a + p.total, 0))
export const remaining = (s: Store, bill: Bill) => round(bill.total - paid(s, bill))
export const status = (s: Store, bill?: Bill) => !bill ? 'Unpaid' : remaining(s, bill) <= 0 ? 'Paid' : bill.due < day() ? 'Overdue' : paid(s, bill) > 0 ? 'Partially Paid' : 'Unpaid'
export const nameOf = (s: Store, id: unknown) => [...s.clients, ...s.suppliers, ...s.products, ...s.employees, ...s.categories].find((r) => r.id === id)?.name?.toString() ?? '—'
export const stock = (s: Store, id: string) => s.movements.filter((m) => m.product === id).reduce((n, m) => n + Number(m.qty), 0)
export const linked = (s: Store, id: string) => s.invoices.find((b) => b.links.includes(id))
export const next = (rows: {id: string}[], prefix: string) => `${prefix}-${String(Math.max(0, ...rows.map((r) => Number(r.id.match(/\d+$/)?.[0] ?? 0))) + 1).padStart(3, '0')}`
export const weekStart = () => offset(-((new Date().getDay() + 6) % 7))
export const expenseCategories = ['Rent', 'Electricity', 'Water', 'Internet & Phone', 'Maintenance', 'Transportation', 'Office Supplies', 'Salaries', 'Other Expenses']
export const roles = ['Director / Admin', 'Accountant', 'HR Manager', 'Stock Manager', 'General Manager / Operations']

export function seed(): Store {
  const clients = ['Atlas Apparel', 'Maison Textile', 'Nova Uniforms', 'Cedar & Co.', 'Threadline Studio', 'Northstar Retail', 'Loom & Label', 'Forma Workwear'].map((name, i) => ({ id: `CL-00${i + 1}`, name, contact: ['Sarah Mitchell', 'Karim Benali', 'Emily Chen', 'James Wilson'][i % 4], phone: `+1 555 014 ${240 + i}`, email: `office@${name.toLowerCase().replace(/[^a-z]/g, '')}.com`, address: `${24 + i} Artisan Avenue`, status: i === 7 ? 'Inactive' : 'Active' }))
  const suppliers = ['Meridian Fabrics', 'CottonWorks Supply', 'Precision Trims', 'Vertex Packaging'].map((name, i) => ({ id: `SUP-00${i + 1}`, name, contact: ['Amir Bennett', 'Nina Patel', 'Lena Ford', 'Theo Grant'][i], email: `sales@supplier${i + 1}.com`, phone: `+1 555 018 ${200 + i}`, address: `${30 + i} Mill Street`, status: 'Active' }))
  const categories = ['Finished garments', 'Fabrics', 'Trims & accessories', 'Packaging'].map((name, i) => ({ id: `CAT-00${i + 1}`, name, description: ['Ready-to-ship garment inventory', 'Fabric rolls and yardage', 'Sewing and garment components', 'Cartons, bags, and labels'][i] }))
  const products = [
    ['CT-240', 'Classic Cotton Tee', 0, 8, 22, 680, 80], ['PL-180', 'Piqué Polo Shirt', 0, 14, 34, 425, 60], ['HD-320', 'Fleece Hoodie', 0, 22, 58, 290, 50],
    ['WL-110', 'Workwear Jacket', 0, 35, 76, 245, 40], ['FB-200', 'Cotton Twill', 1, 9, 18, 22, 50], ['TR-040', 'Metal Zipper', 2, 2, 5, 14, 40],
    ['FB-140', 'Rib Knit Fabric', 1, 7, 14, 18, 40], ['PK-025', 'Shipping Carton', 3, 3, 6, 90, 30],
  ].map(([sku, name, cat, cost, price, opening, minimum], i) => ({ id: `PR-00${i + 1}`, sku: String(sku), name: String(name), category: categories[Number(cat)].id, cost: Number(cost), price: Number(price), opening: Number(opening), minimum: Number(minimum), reserved: i < 4 ? 15 : 0, unit: i === 4 || i === 6 ? 'Meter' : 'Piece', supplier: suppliers[i % 4].id, status: 'Active', description: '' }))
  const deliveries: Delivery[] = [0, 1, 2, 3, 4].map((i) => ({ id: `BL-10${24 - i}`, party: clients[i].id, date: offset(-i), lines: [{ product: products[i % 4].id, price: Number(products[i % 4].price), qty: [180, 140, 85, 70, 120][i] }], discount: 0, notes: '', confirmed: i < 4 }))
  const invoices: Bill[] = deliveries.slice(0, 4).map((d, i) => ({ id: `INV-20${10 + i}`, party: d.party, type: 'Sales', total: amount(d), date: d.date, due: offset(i === 3 ? -2 : 12), links: [d.id] }))
  invoices.push(...suppliers.slice(0, 3).map((p, i): Bill => ({ id: `INV-202${i}`, party: p.id, type: 'Purchase', total: [4200, 2900, 1850][i], date: offset(-i - 1), due: offset(14), links: [] })))
  const payments: Payment[] = [0, 1, 4, 5].map((x, i) => ({ id: `PAY-00${i + 1}`, invoice: invoices[x].id, total: [invoices[0].total, 2200, 2500, 1200][i], date: offset(-i), method: 'Bank transfer', reference: `TR-${4201 + i}`, notes: '' }))
  const expenses = ['Industrial unit rent', 'Electricity bill', 'Local freight', 'Sewing machine service', 'Office stationery'].map((description, i) => ({ id: `EXP-00${i + 1}`, description, category: expenseCategories[[0, 1, 5, 4, 6][i]], total: [2950, 640, 320, 480, 125][i], date: offset(-i), method: 'Bank transfer', status: i === 3 ? 'Unpaid' : 'Paid' }))
  const employees = ['Jerome Bell', 'Liam Carter', 'Maya Ross', 'Ethan Cole', 'Ava Brooks', 'Noah Reed'].map((name, i) => ({ id: `EMP-00${i + 1}`, name, email: `${name.split(' ')[0].toLowerCase()}@garmentos.com`, phone: `+1 555 011 ${120 + i}`, department: ['Operations', 'Warehouse', 'Finance'][i % 3], position: ['Coordinator', 'Stock associate', 'Accountant'][i % 3], date: offset(-240 + i * 10), rate: 155 + i * 10, method: 'Bank transfer', status: 'Active' }))
  const attendance = employees.flatMap((p, i) => Array.from({length: Math.min(5, Number(new Date().getDay() || 7))}, (_, j) => ({ id: `ATT-${100 + i * 5 + j}`, employee: p.id, date: offset(j, weekStart()), status: i === 1 && j === 0 ? 'Late' : i === 3 && j === 0 ? 'Absent' : 'Present', approval: 'Approved', overtime: 0 })))
  const movements: Entry[] = products.map((p, i) => ({ id: `STK-00${i + 1}`, product: p.id, qty: p.opening, date: offset(-15), type: 'Opening stock', reference: '', party: '' }))
  deliveries.filter((d) => d.confirmed).forEach((d) => d.lines.forEach((l) => movements.push({ id: next(movements, 'STK'), product: l.product, qty: -l.qty, date: d.date, type: 'Confirmed delivery', reference: d.id, party: d.party })))
  return { clients, suppliers, products, categories, deliveries, invoices, payments, movements, expenses, employees, attendance, payroll: [], users: [{ id: 'USR-001', name: 'Alex Morgan', email: 'alex@garmentos.com', role: roles[0], status: 'Active' }], logs: [{ id: 'LOG-003', name: 'Payment registered', detail: `${payments[0].id} · ${clients[0].name}`, date: day() }, { id: 'LOG-002', name: 'Delivery confirmed', detail: `${deliveries[1].id} · ${clients[1].name}`, date: offset(-1) }, { id: 'LOG-001', name: 'Expense recorded', detail: expenses[0].description, date: offset(-2) }] }
}
