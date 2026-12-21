import { amount, linked, nameOf, paid, remaining, status, stock, type Entry, type Key, type Store } from './erpData'
import type { Column } from './erpUI'
const c = (key: string, label: string, type?: Column['type']): Column => ({ key, label, type })
// Pages hidden from the UI for now (sidebar, dashboard links and in-profile shortcuts). Data and logic are kept so they can be re-enabled by emptying this list.
export const hiddenPages = ['Stock Movements', 'Categories', 'Activity Logs']
const allNavigation = [
  { label: 'Overview', items: [['Dashboard', 'grid']] },
  { label: 'Business Management', items: [['Clients', 'users', 'clients'], ['Suppliers', 'truck', 'suppliers'], ['Products', 'box', 'products'], ['Deliveries', 'arrows', 'deliveries'], ['Invoices', 'invoice', 'invoices']] },
  { label: 'Inventory', items: [['Stock Overview', 'layers', 'stock'], ['Stock Movements', 'arrows', 'movements'], ['Categories', 'tag', 'categories']] },
  { label: 'Financial Management', items: [['Expenses', 'wallet', 'expenses'], ['Payments', 'money', 'payments'], ['Financial Reports', 'chart']] },
  { label: 'Workforce', items: [['Employees', 'users', 'employees'], ['Attendance', 'calendar', 'attendance'], ['Weekly Payroll', 'clock', 'payroll']] },
  { label: 'System', items: [['Users & Permissions', 'shield', 'users'], ['Settings', 'gear'], ['Activity Logs', 'clock', 'logs']] },
]
export const navigation = allNavigation.map((g) => ({ ...g, items: g.items.filter(([name]) => !hiddenPages.includes(name)) })).filter((g) => g.items.length)
export const modules: Record<Key, { title: string; description: string; add?: string; columns: Column[] }> = {
  clients: {title:'Clients', description:'Manage client relationships, delivery history, and balances.',add:'Add Client',columns:[c('id','Client ID'),c('name','Company Name'),c('contact','Contact Person'),c('phone','Phone'),c('email','Email'),c('count','Deliveries'),c('balance','Outstanding','cash'),c('status','Status','badge')]},
  suppliers: {title:'Suppliers',description:'Manage suppliers, purchase history, and outstanding accounts.', add:'Add Supplier',columns:[c('id','Supplier ID'),c('name','Company Name'),c('contact','Contact Person'),c('phone','Phone'),c('email','Email'),c('purchases','Purchases','cash'),c('balance','Outstanding','cash'),c('status','Status','badge')]},
  products: {title:'Products',description:'Manage your garment catalog, categories, and pricing.',add:'Add Product',columns:[c('id','Product ID'),c('sku','SKU'),c('name','Product'),c('category','Category'),c('suppliers','Suppliers'),c('price','Unit Price','cash'),c('unit','Unit'),c('status','Status','badge')]},
  deliveries: {title:'Deliveries',description:'Open a delivery for a client today, load the products, mark it delivered, then invoice and collect the payment.',add:'Open Delivery',columns:[c('id','Delivery no.'),c('client','Client'),c('date','Delivery Date','date'),c('time','Time'),c('products','Products'),c('qty','Quantity'),c('total','Amount','cash'),c('invoice','Related Invoice'),c('status','Payment Status','badge'),c('dispatch','Delivery Status','badge')]},
  invoices: {title:'Invoices',description:'Manage sales and purchase invoices and track outstanding balances.',add:'Create Invoice',columns:[c('id','Invoice ID'),c('type','Type'),c('party','Client / Supplier'),c('date','Date','date'),c('due','Due Date','date'),c('total','Total','cash'),c('paid','Paid','cash'),c('balance','Remaining','cash'),c('status','Status','badge')]},
  payments: {title:'Payments',description:'Allocate client and supplier payments to their invoices.',add:'Register Payment',columns:[c('id','Payment Reference'),c('party','Client / Supplier'),c('invoice','Invoice'),c('delivery','Delivery'),c('date','Payment Date','date'),c('total','Amount','cash'),c('method','Method'),c('reference','Bank Reference')]},
  stock: {title:'Stock Overview',description:'Track current, reserved, and available inventory.',add:'Record Stock Movement',columns:[c('sku','SKU'),c('name','Product'),c('category','Category'),c('current','Current Stock'),c('reserved','Reserved'),c('available','Available'),c('minimum','Minimum'),c('valuation','Stock Value','cash'),c('status','Stock Status','badge')]},
  movements: {title:'Stock Movements',description:'Review confirmed receipts, stock-outs, and adjustments.',add:'Record Stock Movement',columns:[c('id','Movement ID'),c('date','Date','date'),c('product','Product'),c('type','Movement Type'),c('qty','Quantity'),c('party','Client / Supplier'),c('reference','Source Document')]},
  categories: {title:'Categories',description:'Organize the product catalog into categories.',add:'Add Category',columns:[c('id','Category ID'),c('name','Category'),c('description','Description'),c('count','Products')]},
  expenses: {title:'Expenses',description:'Record operating costs and monitor paid and unpaid expenses.',add:'Add Expense',columns:[c('id','Expense Reference'),c('category','Category'),c('description','Description'),c('total','Amount','cash'),c('date','Date','date'),c('method','Payment Method'),c('status','Status','badge'),c('file','Receipt')]},
  employees: {title:'Employees',description:'Manage staff profiles, departments, and salary rates.',add:'Add Employee',columns:[c('id','Employee ID'),c('name','Employee'),c('cin','CIN'),c('phone','Phone'),c('position','Position'),c('department','Department'),c('date','Employment Date','date'),c('rate','Salary per Day','cash'),c('weekly','Salary per Week','cash'),c('status','Status','badge')]},
  attendance: {title:'Attendance',description:'Register, correct, and approve daily attendance.',add:'Register Attendance',columns:[c('id','Record ID'),c('name','Employee'),c('date','Date','date'),c('status','Status','badge'),c('overtime','Overtime (hours)'),c('rate','Salary per Day','cash'),c('weekly','Salary per Week','cash'),c('approval','Approval','badge')]},
  payroll: {title:'Weekly Payroll',description:'Calculate payroll from approved attendance and review before locking.',columns:[c('name','Employee'),c('base','Base Salary','cash'),c('days','Paid Days'),c('overtime','Overtime','cash'),c('bonus','Bonuses','cash'),c('deduction','Deductions','cash'),c('net','Net Salary','cash'),c('status','Approval','badge')]},
  users: {title:'Users & Permissions',description:'Manage the Director and Assistant accounts. Each user has a unique ID and name.',add:'Add User',columns:[c('id','User ID'),c('name','Name'),c('email','Email'),c('role','Role'),c('status','Status','badge')]},
  logs: {title:'Activity Logs',description:'Review every change and who made it.',columns:[c('id','Event ID'),c('name','Event'),c('detail','Details'),c('by','Done by'),c('date','Date','date')]},
}

export function rowsFor(s: Store, key: Key): Entry[] {
  switch (key) {
    case 'clients': case 'suppliers': return s[key].map((p) => ({ ...p, count: s.deliveries.filter((d) => d.party === p.id).length, purchases: s.invoices.filter((b) => b.party === p.id).reduce((n, b) => n + b.total, 0), balance: s.invoices.filter((b) => b.party === p.id).reduce((n, b) => n + remaining(s, b), 0) }))
    case 'products': return s.products
    case 'categories': return s.categories.map((p) => ({ ...p, count: s.products.filter((r) => r.category === p.id).length }))
    case 'stock': return s.products.map((p) => { const current = stock(s, p.id), available = current - Number(p.reserved); return { ...p, current, available, valuation: current * Number(p.price), status: available < Number(p.minimum) ? 'Low stock' : 'In stock' } })
    case 'deliveries': return s.deliveries.map((d) => ({ id: d.id, client: nameOf(s, d.party), date: d.date, time: d.time || '—', products: d.lines.map((l) => nameOf(s, l.product)).join(', '), qty: d.lines.reduce((n, l) => n + l.qty, 0), total: amount(d), invoice: linked(s, d.id)?.id, status: status(s, linked(s, d.id)), dispatch: d.confirmed ? 'Delivered' : 'On the way' }))
    case 'invoices': return s.invoices.map((b) => ({ id: b.id, type: b.type, party: nameOf(s, b.party), date: b.date, due: b.due, total: b.total, paid: paid(s, b), balance: remaining(s, b), status: status(s, b) }))
    case 'payments': return s.payments.map((p) => { const b = s.invoices.find((x) => x.id === p.invoice); return { ...p, party: nameOf(s, b?.party), type: b?.type } })
    case 'movements': return s.movements.map((p) => ({ ...p, product: nameOf(s, p.product), party: nameOf(s, p.party) }))
    case 'employees': return s.employees.map((p) => ({ ...p, weekly: Number(p.rate) * 5 }))
    case 'attendance': return s.attendance.map((p) => { const rate = Number(s.employees.find((e) => e.id === p.employee)?.rate ?? 0); return { ...p, name: nameOf(s, p.employee), rate, weekly: rate * 5 } })
    default: return s[key]
  }
}

// Every page has its own address (/clients, /employees ...), so the URL changes when a section is opened and a refresh or a shared link lands on the same page.
export const pagePaths: Record<string, string> = {
  Dashboard: '/dashboard', Clients: '/clients', Suppliers: '/suppliers', Products: '/products', Deliveries: '/deliveries', Invoices: '/invoices',
  'Stock Overview': '/stock', 'Stock Movements': '/stock-movements', Categories: '/categories', Expenses: '/expenses', Payments: '/payments',
  'Financial Reports': '/reports', Employees: '/employees', Attendance: '/attendance', 'Weekly Payroll': '/payroll', 'Users & Permissions': '/users', Settings: '/settings', 'Activity Logs': '/logs',
}
export const pageForPath = (pathname: string): string | undefined => {
  const first = '/' + (pathname.toLowerCase().split('/')[1] ?? '')
  return Object.entries(pagePaths).find(([, path]) => path === first)?.[0]
}
