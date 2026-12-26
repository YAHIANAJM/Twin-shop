import { amount, linked, looseBalance, nameOf, noteState, paid, payerOf, remaining, status, stock, type Entry, type Key, type Store } from './erpData'
import type { Column } from './erpUI'
const c = (key: string, label: string, type?: Column['type']): Column => ({ key, label, type })
// Pages hidden from the UI for now (sidebar, dashboard links and in-profile shortcuts). Data and logic are kept so they can be re-enabled by emptying this list.
export const hiddenPages = ['Stock Movements', 'Categories', 'Activity Logs']
const allNavigation = [
  { label: 'Overview', items: [['Dashboard', 'grid']] },
  { label: 'Business Management', items: [['Clients', 'users', 'clients'], ['Suppliers', 'truck', 'suppliers'], ['Products', 'box', 'products'], ['Deliveries', 'arrows', 'deliveries'], ['Invoices', 'invoice', 'invoices'], ['Workshops', 'factory', 'workshops']] },
  { label: 'Inventory', items: [['Stock Overview', 'layers', 'stock'], ['Stock Movements', 'arrows', 'movements'], ['Categories', 'tag', 'categories']] },
  { label: 'Financial Management', items: [['Expenses', 'wallet', 'expenses'], ['Payments', 'money', 'payments'], ['Financial Reports', 'chart']] },
  { label: 'Workforce', items: [['Employees', 'users', 'employees'], ['Attendance', 'calendar', 'attendance'], ['Weekly Payroll', 'clock', 'payroll']] },
  { label: 'System', items: [['Users & Permissions', 'shield', 'users'], /* ['Settings', 'gear'], (Settings page switched off) */ ['Activity Logs', 'clock', 'logs']] },
]
export const navigation = allNavigation.map((g) => ({ ...g, items: g.items.filter(([name]) => !hiddenPages.includes(name)) })).filter((g) => g.items.length)
/** The materials table of the Stock Overview page (its second view): what we bought from suppliers. */
export const materialColumns: Column[] = [c('id','Material ID'),c('name','Material'),c('unit','Unit'),c('stock','In stock'),c('unitCost','Price for one unit','cash'),c('value','Stock value','cash'),c('supplier','Supplier'),c('lastPurchase','Last purchase','date')]
export const modules: Record<Key, { title: string; description: string; add?: string; columns: Column[] }> = {
  clients: {title:'Clients', description:'Manage client relationships, delivery history, and balances.',add:'Add Client',columns:[c('id','Client ID'),c('name','Company Name'),c('contact','Contact Person'),c('phone','Phone'),c('count','Deliveries'),c('balance','Outstanding','cash'),c('status','Status','badge')]},
  suppliers: {title:'Suppliers',description:'Manage suppliers, purchase history, and outstanding accounts.', add:'Add Supplier',columns:[c('id','Supplier ID'),c('name','Company Name'),c('contact','Contact Person'),c('phone','Phone'),c('purchases','Purchases','cash'),c('balance','Outstanding','cash'),c('status','Status','badge')]},
  products: {title:'Products',description:'Manage your garment catalog and pricing.',add:'Add Product',columns:[c('id','Product ID'),c('sku','REF'),c('name','Product'),c('color','Colour','color'),c('stock','In stock'),c('price','Unit Price','cash'),c('status','Status','badge')]},
  deliveries: {title:'Deliveries',description:'Open a delivery for a client today, load the products, mark it delivered, then invoice and collect the payment.',add:'Open Delivery',columns:[c('id','Delivery no.'),c('client','Client'),c('date','Delivery Date','date'),c('time','Time'),c('products','Products'),c('qty','Quantity'),c('total','Amount','cash'),c('invoice','Related Invoice'),c('status','Payment Status','badge'),c('dispatch','Delivery Status','badge')]},
  invoices: {title:'Invoices',description:'Manage sales invoices and track outstanding balances.',add:'Create Invoice',columns:[c('id','Invoice ID'),c('party','Client'),c('date','Date','date'),c('due','Due Date','date'),c('total','Total','cash'),c('paid','Paid','cash'),c('balance','Remaining','cash'),c('status','Status','badge')]},
  payments: {title:'Payments',description:'Register what a client pays: on one delivery note (BL), or on an invoice that groups several.',add:'Register Payment',columns:[c('id','Payment Reference'),c('party','Client / Supplier'),c('invoice','Invoice'),c('delivery','Delivery'),c('date','Payment Date','date'),c('total','Amount','cash'),c('method','Method'),c('reference','Bank Reference')]},
  stock: {title:'Stock Overview',description:'Track how many pieces you have of each product and what they are worth.',add:'Record Stock Movement',columns:[c('sku','REF'),c('name','Product'),c('color','Colour','color'),c('current','Current Stock'),c('price','Unit Price','cash'),c('valuation','Stock Value','cash'),c('status','Stock Status','badge')]},
  movements: {title:'Stock Movements',description:'Review confirmed receipts, stock-outs, and adjustments.',add:'Record Stock Movement',columns:[c('id','Movement ID'),c('date','Date','date'),c('product','Product'),c('type','Movement Type'),c('qty','Quantity'),c('party','Client / Supplier'),c('reference','Source Document')]},
  categories: {title:'Categories',description:'Organize the product catalog into categories.',add:'Add Category',columns:[c('id','Category ID'),c('name','Category'),c('count','Products')]},
  expenses: {title:'Expenses',description:'Record operating costs and monitor paid and unpaid expenses.',add:'Add Expense',columns:[c('id','Expense Reference'),c('category','Category'),c('description','Description'),c('total','Amount','cash'),c('date','Date','date'),c('method','Payment Method'),c('status','Status','badge'),c('file','Receipt')]},
  employees: {title:'Employees',description:'Manage staff profiles and salary rates.',add:'Add Employee',columns:[c('id','Employee ID'),c('name','Employee'),c('cin','CIN'),c('phone','Phone'),c('position','Position'),c('date','Employment Date','date'),c('rate','Salary per Day','cash'),c('weekly','Salary per Week','cash'),c('status','Status','badge')]},
  attendance: {title:'Attendance',description:'Register and correct daily attendance.',add:'Register Attendance',columns:[c('id','Record ID'),c('name','Employee'),c('date','Date','date'),c('status','Status','badge'),c('late','Late (hours)'),c('overtime','Overtime (hours)'),c('advance','Advance payment','cash'),c('rate','Salary per Day','cash'),c('weekly','Salary per Week','cash')]},
  payroll: {title:'Weekly Payroll',description:'Calculate payroll from approved attendance and review before locking.',columns:[c('name','Employee'),c('base','Base Salary','cash'),c('days','Paid Days'),c('late','Late (hours)'),c('lateCut','Late deduction','cash'),c('advance','Advance payment','cash'),c('overtime','Overtime','cash'),c('bonus','Bonuses','cash'),c('deduction','Deductions','cash'),c('net','Net Salary','cash'),c('status','Approval','badge')]},
  users: {title:'Users & Permissions',description:'Manage the Director and Assistant accounts. Each user has a unique ID and name.',add:'Add User',columns:[c('id','User ID'),c('name','Name'),c('email','Email'),c('role','Role'),c('status','Status','badge')]},
  workshops: {title:'Workshops',description:'Work we send to outside workshops and work we receive from outside, paid per piece.',add:'Add Work',columns:[c('id','Work ID'),c('date','Date','date'),c('direction','Direction'),c('work','Work'),c('workshopNo','Workshop N°'),c('partner','Workshop / client'),c('qty','Pieces'),c('price','Price per piece','cash'),c('total','Total','cash'),c('paid','Paid','cash'),c('payment','Payment','badge'),c('status','Status','badge')]},
  advances: {title:'Advance payment',description:'Money given to an employee before payday.',columns:[c('id','Advance ID'),c('name','Employee'),c('date','Date','date'),c('amount','Amount','cash'),c('note','Note')]},
  logs: {title:'Activity Logs',description:'Review every change and who made it.',columns:[c('id','Event ID'),c('name','Event'),c('detail','Details'),c('by','Done by'),c('date','Date','date')]},
}

export function rowsFor(s: Store, key: Key): Entry[] {
  switch (key) {
    case 'clients': case 'suppliers': return s[key].map((p) => ({ ...p, count: s.deliveries.filter((d) => d.party === p.id).length, purchases: Number(p.materialsTotal ?? 0) + s.invoices.filter((b) => b.party === p.id).reduce((n, b) => n + b.total, 0), balance: s.invoices.filter((b) => b.party === p.id).reduce((n, b) => n + remaining(s, b), 0) + (key === 'clients' ? looseBalance(s, p.id) : Math.max(0, Number(p.materialsTotal ?? 0) - Number(p.materialsPaid ?? 0))) }))
    case 'products': return s.products
    case 'categories': return s.categories.map((p) => ({ ...p, count: s.products.filter((r) => r.category === p.id).length }))
    case 'stock': return s.products.map((p) => { const current = stock(s, p.id); return { ...p, current, valuation: current * Number(p.price), status: current <= 0 ? 'Out of stock' : 'In stock' } })
    case 'deliveries': return s.deliveries.map((d) => ({ id: d.id, client: nameOf(s, d.party), date: d.date, time: d.time || 'None', products: d.lines.map((l) => nameOf(s, l.product)).join(', '), qty: d.lines.reduce((n, l) => n + l.qty, 0), total: amount(d), invoice: linked(s, d.id)?.id, status: noteState(s, d), dispatch: d.confirmed ? 'Delivered' : 'On the way' }))
    case 'invoices': return s.invoices.map((b) => ({ id: b.id, type: b.type, party: nameOf(s, b.party), date: b.date, due: b.due, total: b.total, paid: paid(s, b), balance: remaining(s, b), status: status(s, b) }))
    case 'payments': return s.payments.map((p) => { const b = s.invoices.find((x) => x.id === p.invoice); const { parts: _parts, ...row } = p; return { ...row, invoice: p.invoice || undefined, party: nameOf(s, payerOf(s, p)), type: b?.type ?? 'Sales' } })
    case 'movements': return s.movements.map((p) => ({ ...p, product: nameOf(s, p.product), party: nameOf(s, p.party) }))
    case 'employees': return s.employees.map((p) => ({ ...p, weekly: Number(p.rate) * 5 }))
    case 'attendance': return s.attendance.map((p) => { const rate = Number(s.employees.find((e) => e.id === p.employee)?.rate ?? 0); const advance = s.advances.filter((a) => a.employee === p.employee && a.date === p.date).reduce((n, a) => n + Number(a.amount || 0), 0); return { ...p, name: nameOf(s, p.employee), rate, weekly: rate * 5, advance } })
    case 'workshops': return [] // the work comes from the server, one page at a time (workshopsApi)
    default: return s[key]
  }
}

// Every page has its own address (/clients, /employees ...), so the URL changes when a section is opened and a refresh or a shared link lands on the same page.
export const pagePaths: Record<string, string> = {
  Dashboard: '/dashboard', Clients: '/clients', Suppliers: '/suppliers', Products: '/products', Deliveries: '/deliveries', Invoices: '/invoices', Workshops: '/workshops',
  'Stock Overview': '/stock', 'Stock Movements': '/stock-movements', Categories: '/categories', Expenses: '/expenses', Payments: '/payments',
  'Financial Reports': '/reports', Employees: '/employees', Attendance: '/attendance', 'Weekly Payroll': '/payroll', 'Users & Permissions': '/users', /* Settings: '/settings', */ 'Activity Logs': '/logs',
}
export const pageForPath = (pathname: string): string | undefined => {
  const first = '/' + (pathname.toLowerCase().split('/')[1] ?? '')
  return Object.entries(pagePaths).find(([, path]) => path === first)?.[0]
}
