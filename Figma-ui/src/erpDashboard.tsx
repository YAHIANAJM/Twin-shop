import { useState, type ReactNode } from 'react'
import { cash, day, linked, nameOf, offset, pretty, remaining, status, stock, amount, weekStart, type Store } from './erpData'
import { Badge, Icon, Table, button, card, control, primary } from './erpUI'

export const ranges = ['Today', 'This Week', 'This Month', 'Custom Range'] as const
export type Range = typeof ranges[number]
export function useRange() {
  const [range, setRange] = useState<Range>('This Month')
  const [start, setStart] = useState(`${day().slice(0, 7)}-01`)
  const [end, setEnd] = useState(day())
  const from = range === 'Today' ? day() : range === 'This Week' ? weekStart() : range === 'This Month' ? `${day().slice(0, 7)}-01` : start
  const to = range === 'Custom Range' ? end : day()
  return { range, setRange, start, setStart, end, setEnd, from, to, includes: (d: unknown) => typeof d === 'string' && d >= from && d <= to }
}
export function RangePicker({ state }: { state: ReturnType<typeof useRange> }) {
  return <div className="flex flex-wrap items-center gap-2">
    {state.range === 'Custom Range' && <><input aria-label="Start date" type="date" className={`${control} w-auto`} value={state.start} onChange={(e) => setStateDate(e.target.value, state.setStart)}/><input aria-label="End date" type="date" min={state.start} className={`${control} w-auto`} value={state.end} onChange={(e) => setStateDate(e.target.value, state.setEnd)}/></>}
    <label className={`${button} gap-1.5`}><Icon name="calendar"/><select aria-label="Date range" value={state.range} onChange={(e) => state.setRange(e.target.value as Range)} className="bg-transparent">{ranges.map((range) => <option key={range}>{range}</option>)}</select></label>
  </div>
}
function setStateDate(value: string, set: (next: string) => void) { if (value) set(value) }

function Panel({ title, description, children, action }: { title: string; description?: string; children: ReactNode; action?: () => void }) {
  return <section className={`${card} min-w-0 overflow-hidden`}>
    <div className="flex flex-wrap items-center justify-between gap-x-2 px-4 py-3.5 sm:px-5"><div><h2 className="text-base font-semibold tracking-tight">{title}</h2>{description && <p className="mt-0.5 text-sm text-erp-muted">{description}</p>}</div>{action && <button type="button" onClick={action} className="flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-erp-navy hover:bg-erp-bg">View all <Icon name="arrow" className="size-4"/></button>}</div>
    {children}
  </section>
}

export function FinancialChart({ store, from, to }: { store: Store; from: string; to: string }) {
  const totalDays = Math.max(1, Math.min(10000, Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1))
  const step = Math.max(1, Math.ceil(totalDays / 6))
  const buckets = Array.from({ length: Math.ceil(totalDays / step) }, (_, i) => {
    const low = offset(i * step, from), high = offset(Math.min(totalDays - 1, (i + 1) * step - 1), from)
    const within = (date: string) => date >= low && date <= high && date <= to
    return { label: pretty(low).split(',')[0], revenue: store.invoices.filter((b) => b.type === 'Sales' && within(b.date)).reduce((n, b) => n + b.total, 0), expenses: store.expenses.filter((e) => within(String(e.date))).reduce((n, e) => n + Number(e.total), 0) }
  })
  const top = Math.max(2000, Math.ceil(Math.max(...buckets.flatMap((b) => [b.revenue, b.expenses])) / 2000) * 2000)
  return <div className="px-4 pb-4 sm:px-5">
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-erp-muted"><span className="flex items-center gap-2"><i className="size-2.5 rounded-[3px] bg-erp-navy"/>Revenue</span><span className="flex items-center gap-2"><i className="size-2.5 rounded-[3px] bg-[#66a68e]"/>Expenses</span></div>
    <div className="relative grid grid-cols-[auto_minmax(0,1fr)] gap-2" role="img" aria-label={buckets.map((b) => `${b.label}: Revenue ${cash(b.revenue)}, expenses ${cash(b.expenses)}`).join('; ')}>
      <div className="flex h-[145px] flex-col justify-between text-right text-xs tabular-nums text-erp-muted">{[4, 3, 2, 1, 0].map((n) => <span key={n}>{n ? `$${Number((top * n / 4 / 1000).toFixed(1))}k` : '$0'}</span>)}</div>
      <div className="relative min-w-0">
        <div aria-hidden="true" className="absolute inset-x-0 top-2 flex h-[130px] flex-col justify-between">{[0, 1, 2, 3, 4].map((n) => <span key={n} className="border-t border-dashed border-erp-line"/>)}</div>
        <div className="relative flex h-[138px] items-end justify-around gap-1">{buckets.map((b) => <div key={b.label} className="flex h-[130px] flex-1 items-end justify-center gap-1.5"><span title={`${b.label} revenue: ${cash(b.revenue)}`} className="w-[27%] max-w-8 rounded-t-[4px] bg-erp-navy" style={{ height: `${b.revenue / top * 100}%` }}/><span title={`${b.label} expenses: ${cash(b.expenses)}`} className="w-[27%] max-w-8 rounded-t-[4px] bg-[#66a68e]" style={{ height: `${b.expenses / top * 100}%` }}/></div>)}</div>
        <div className="mt-2 flex text-center text-xs text-erp-muted">{buckets.map((b) => <span key={b.label} className="flex-1">{b.label}</span>)}</div>
      </div>
    </div>
  </div>
}

export function Dashboard({ store, go, create, open }: { store: Store; go: (page: string) => void; create: (key: 'deliveries' | 'payments') => void; open: (key: 'deliveries' | 'expenses', id: string) => void }) {
  const state = useRange()
  const sales = store.invoices.filter((b) => b.type === 'Sales')
  const purchases = store.invoices.filter((b) => b.type === 'Purchase')
  const expenses = store.expenses.filter((e) => state.includes(e.date))
  const low = store.products.filter((p) => stock(store, p.id) - Number(p.reserved ?? 0) < Number(p.minimum))
  const balance = (list: typeof sales) => list.reduce((n, b) => n + remaining(store, b), 0)
  const metrics = [
    ['Total Clients', store.clients.length, 'users', 'Clients', 'Client directory', 'bg-[#ecf0f8] text-erp-navy'],
    ['Total Suppliers', store.suppliers.length, 'truck', 'Suppliers', 'Supplier directory', 'bg-[#e8f3ef] text-erp-green'],
    ['Total Products', store.products.length, 'box', 'Products', 'Product catalog', 'bg-[#fff2e3] text-[#83511b]'],
    ['Total Stock Value', cash(store.products.reduce((n, p) => n + stock(store, p.id) * Number(p.cost), 0)), 'layers', 'Stock Overview', 'At purchase cost', 'bg-[#ecf0f8] text-erp-navy'],
    ['Total Revenue', cash(sales.filter((b) => state.includes(b.date)).reduce((n, b) => n + b.total, 0)), 'chart', 'Invoices', 'Sales invoices in range', 'bg-[#e8f3ef] text-erp-green'],
    ['Total Expenses', cash(expenses.reduce((n, e) => n + Number(e.total), 0)), 'wallet', 'Expenses', 'Operating expenses in range', 'bg-[#fff2e3] text-[#83511b]'],
    ['Outstanding Client Balances', cash(balance(sales)), 'invoice', 'Payments', 'Across open sales invoices', 'bg-[#ecf0f8] text-erp-navy'],
    ['Outstanding Supplier Balances', cash(balance(purchases)), 'money', 'Payments', 'Across open purchase invoices', 'bg-[#e8f3ef] text-erp-green'],
  ] as const
  const paymentStates = ['Paid', 'Partially Paid', 'Unpaid', 'Overdue']
  return <div className="grid gap-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-[30px] leading-tight font-semibold tracking-[-0.055em] sm:text-[34px]">Business overview</h1><p className="mt-1.5 text-sm text-erp-muted">Monitor sales, stock, and expenses in one place.</p></div><RangePicker state={state}/></div>

    <section className="relative isolate overflow-hidden rounded-xl bg-erp-navy px-5 py-5 text-white sm:px-6">
      <svg aria-hidden="true" viewBox="0 0 540 180" className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden h-full w-auto text-[#7794bb] md:block">
        <defs><pattern id="erp-weave" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M0 11 11 0m0 44 33-33M0 33 33 0m0 44 11-11M0 11l33 33M11 0l33 33M0 33l11 11M33 0l11 11" fill="none" stroke="currentColor" strokeOpacity=".37"/><circle cx="22" cy="22" r="1.5" fill="currentColor" fillOpacity=".6"/></pattern></defs>
        <path d="M231 0h309v180H52Z" fill="url(#erp-weave)"/><path d="M312 0 132 180M435 0 255 180M538 14 372 180" fill="none" stroke="currentColor" strokeOpacity=".55"/><path d="m420 70 10 10-10 10-10-10Z" fill="#f0a44b"/><path d="m318 113 8 8-8 8-8-8Z" fill="#6caa94"/><path d="m497 124 6 6-6 6-6-6Z" fill="#a3b9d3"/>
      </svg>
      <p className="flex items-center gap-2 text-sm font-medium text-[#dae4f1]"><span className="size-2 rounded-full bg-erp-amber"/>{pretty(day())}</p>
      <h2 className="mt-1.5 text-[25px] leading-tight font-semibold tracking-[-0.035em] sm:text-[28px]">Welcome back, Alex.</h2>
      <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => create('deliveries')} className={`${button} border-white`}><Icon name="plus"/>New Delivery Note</button><button type="button" className={`${primary} border border-[#6e81a0] hover:bg-white/10`} onClick={() => create('payments')}><Icon name="wallet"/>Register Payment</button></div>
    </section>

    <div className="grid grid-cols-1 gap-3 min-[440px]:grid-cols-2 xl:grid-cols-4">
      {metrics.map(([label, value, icon, route, note, color]) => <button type="button" onClick={() => go(route)} key={label} className={`${card} group flex min-w-0 flex-col p-3.5 text-left hover:border-[#b8c9da] sm:p-4`}>
        <span className="flex w-full items-center justify-between gap-2"><span className={`grid size-9 place-items-center rounded-lg ${color}`}><Icon name={icon}/></span><Icon name="upRight" className="size-4 text-erp-muted group-hover:text-erp-navy"/></span>
        <span className="mt-2.5 text-sm font-medium text-erp-muted">{label}</span><span className="mt-0.5 text-[24px] leading-7 font-semibold tracking-[-0.045em] tabular-nums">{value}</span><span className="mt-1 text-sm text-erp-muted">{note}</span>
      </button>)}
    </div>

    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <Panel title="Revenue vs Expenses" description="Invoiced revenue and operating expenses" action={() => go('Financial Reports')}><FinancialChart store={store} from={state.from} to={state.to}/></Panel>
      <Panel title="Client Payment Status" description="Sales invoices in the selected period" action={() => go('Payments')}>
        <div className="grid gap-2.5 px-4 pb-4 sm:px-5">{paymentStates.map((label) => {
          const current = sales.filter((b) => state.includes(b.date) && status(store, b) === label)
          return <div key={label} className="flex min-h-8 items-center justify-between gap-2 border-b border-erp-line pb-1.5 last:border-0"><Badge value={label}/><span className="text-sm text-erp-muted">{current.length} <span className="sr-only">invoices</span></span><span className="min-w-16 text-right text-sm font-semibold">{cash(current.reduce((n, b) => n + b.total, 0))}</span></div>
        })}</div>
      </Panel>
      <Panel title="Recent Delivery Notes" description="Latest client dispatches" action={() => go('Delivery Notes')}>
        <Table compact name="Recent delivery notes" columns={[{ key: 'id', label: 'BL reference' }, { key: 'client', label: 'Client' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'total', label: 'Amount', type: 'cash' }, { key: 'status', label: 'Payment', type: 'badge' }]} rows={[...store.deliveries].filter((d) => state.includes(d.date)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map((d) => ({ id: d.id, client: nameOf(store, d.party), date: d.date, total: amount(d), status: status(store, linked(store, d.id)) }))} action={(r) => open('deliveries', r.id)}/>
      </Panel>
      <Panel title="Low Stock Alerts" description={`${low.length} products below their minimum`} action={() => go('Stock Overview')}>
        <div className="px-4 pb-4 sm:px-5">{low.map((p) => <div key={p.id} className="flex min-h-[52px] items-center gap-3 border-b border-erp-line last:border-0"><span className="grid size-8 place-items-center rounded-lg bg-[#fff2df] text-[#815018]"><Icon name="warning" className="size-4"/></span><div className="min-w-0 grow"><p className="text-sm font-medium">{p.name}</p><p className="text-sm text-erp-muted">{p.sku}</p></div><span className="text-sm font-medium">{stock(store, p.id) - Number(p.reserved ?? 0)} left</span></div>)}{!low.length && <p className="text-sm text-erp-muted">All stock levels are healthy.</p>}</div>
      </Panel>
      <Panel title="Recent Expenses" action={() => go('Expenses')}><Table compact name="Recent expenses" rows={[...expenses].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5)} columns={[{key:'description',label:'Expense'},{key:'category',label:'Category'},{key:'total',label:'Amount',type:'cash'},{key:'status',label:'Status',type:'badge'}]} action={(r) => open('expenses', r.id)}/></Panel>
      <Panel title="Supplier Payment Overview" action={() => go('Suppliers')}><div className="px-4 pb-4 sm:px-5">{store.suppliers.map((p) => <div className="flex min-h-11 items-center justify-between gap-2 border-b border-erp-line text-sm last:border-0" key={p.id}><span>{p.name}</span><span className="font-semibold">{cash(balance(purchases.filter((b) => b.party === p.id)))}</span></div>)}</div></Panel>
      <Panel title="Recent Activity" action={() => go('Activity Logs')}><div className="px-4 pb-4 sm:px-5">{store.logs.slice(0, 4).map((log) => <div className="flex min-h-12 items-center gap-2 border-b border-erp-line text-sm last:border-0" key={log.id}><Icon name="clock" className="size-4 text-erp-muted"/><span className="font-medium">{log.name}</span><span className="text-erp-muted">{log.detail}</span></div>)}</div></Panel>
    </div>
  </div>
}
