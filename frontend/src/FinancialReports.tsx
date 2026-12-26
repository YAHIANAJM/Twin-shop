import { cash, day, nameOf, offset, paid, pretty, status as billStatus, type Entry, type Store } from './erpData'
import { Table, card, type Column } from './erpUI'
import KpiTiles, { type Kpi } from './KpiTiles'
import type { PurchaseLine } from './materialsApi'

/** The four reports: everything together, only what we spent, only the income, only what we paid the employees. */
export type ReportKind = 'global' | 'expenses' | 'income' | 'employees'
export const reportChoices: [ReportKind, string][] = [['global', 'Global report'], ['expenses', 'Expenses report'], ['income', 'Income report'], ['employees', 'Employees report']]

type Line = { id: string; date: string; kind: 'Income' | 'Operating expense' | 'Materials' | 'Employees'; description: string; party: string; amount: number; paid: number; status: string; week: string }

/** Every money movement in one list: invoices we issued, operating expenses, material purchases and the approved payrolls. */
function ledger(store: Store, buys: PurchaseLine[]): Line[] {
  const income = store.invoices.filter((b) => b.type === 'Sales').map((b): Line => ({ id: b.id, date: b.date, kind: 'Income', description: 'Sales invoice', party: nameOf(store, b.party), amount: b.total, paid: paid(store, b), status: billStatus(store, b), week: '' }))
  const operating = store.expenses.map((e): Line => ({ id: e.id, date: String(e.date ?? ''), kind: 'Operating expense', description: String(e.description ?? e.category ?? ''), party: String(e.category ?? ''), amount: Number(e.total) || 0, paid: e.status === 'Paid' ? Number(e.total) || 0 : 0, status: String(e.status ?? ''), week: '' }))
  const materials = buys.map((b): Line => ({ id: b.id, date: b.date, kind: 'Materials', description: `${b.material} · ${b.qty} ${b.unit}`, party: b.supplier, amount: b.total, paid: Math.min(b.paid, b.total), status: b.status, week: '' }))
  // a payroll only counts once it is approved (a draft is just a calculation); it is dated on the last day of its week
  const staff = store.payroll.filter((p) => ['Approved', 'Locked'].includes(String(p.status))).map((p): Line => ({ id: String(p.id), date: offset(6, String(p.week)), kind: 'Employees', description: `Payroll · week of ${pretty(String(p.week))}`, party: String(p.name ?? ''), amount: (Number(p.net) || 0) + (Number(p.advance) || 0), paid: (Number(p.net) || 0) + (Number(p.advance) || 0), status: String(p.status), week: String(p.week) }))
  return [...income, ...operating, ...materials, ...staff]
}

const sum = (lines: Line[]) => lines.reduce((n, l) => n + l.amount, 0)
const col = (key: string, label: string, type?: Column['type']): Column => ({ key, label, type })
const COLOURS = { income: '#C6FF33', spent: '#000000', staff: '#7D39EB', materials: '#7D39EB' }
type Series = { label: string; colour: string; has: (l: Line) => boolean }

export type Report = { title: string; lines: Line[]; rows: Entry[]; columns: Column[]; kpis: Kpi[]; series: Series[] }

export function buildReport(kind: ReportKind, store: Store, buys: PurchaseLine[], from: string, to: string): Report {
  const all = ledger(store, buys).filter((l) => l.date >= from && l.date <= to)
  const inc = all.filter((l) => l.kind === 'Income')
  const ops = all.filter((l) => l.kind === 'Operating expense')
  const mats = all.filter((l) => l.kind === 'Materials')
  const staff = all.filter((l) => l.kind === 'Employees')
  const spent = sum(ops) + sum(mats)
  const entry = (l: Line): Entry => ({ id: `${l.kind}-${l.id}`, ref: l.id, date: l.date, type: l.kind, description: l.description, party: l.party, amount: l.amount, paidAmt: l.paid, status: l.status, week: l.week })
  const newest = (lines: Line[]) => [...lines].sort((a, b) => b.date.localeCompare(a.date)).map(entry)
  if (kind === 'income') return {
    title: 'Income report', lines: inc, rows: newest(inc),
    columns: [col('date', 'Date', 'date'), col('ref', 'Invoice'), col('party', 'Client'), col('amount', 'Invoiced', 'cash'), col('paidAmt', 'Collected', 'cash'), col('status', 'Payment', 'badge')],
    kpis: [['Income', cash(sum(inc)), 'Sales invoiced', 'chart', 'green'], ['Collected', cash(inc.reduce((n, l) => n + l.paid, 0)), 'Already paid by clients', 'check', 'blue'], ['Still to collect', cash(sum(inc) - inc.reduce((n, l) => n + l.paid, 0)), 'Waiting for payment', 'clock', 'amber'], ['Invoices', inc.length, 'In this period', 'invoice', 'neutral']],
    series: [{ label: 'Income', colour: COLOURS.income, has: (l) => l.kind === 'Income' }],
  }
  if (kind === 'expenses') return {
    title: 'Expenses report', lines: [...ops, ...mats], rows: newest([...ops, ...mats]),
    columns: [col('date', 'Date', 'date'), col('type', 'Kind'), col('description', 'Description'), col('party', 'Supplier / category'), col('amount', 'Amount', 'cash'), col('status', 'Payment', 'badge')],
    kpis: [['Total expenses', cash(spent), 'Operating + materials', 'wallet', 'red'], ['Operating expenses', cash(sum(ops)), 'Rent, bills, services…', 'list', 'neutral'], ['Material purchases', cash(sum(mats)), 'Bought from suppliers', 'box', 'amber'], ['Records', ops.length + mats.length, 'In this period', 'invoice', 'blue']],
    series: [{ label: 'Operating expenses', colour: COLOURS.spent, has: (l) => l.kind === 'Operating expense' }, { label: 'Material purchases', colour: COLOURS.materials, has: (l) => l.kind === 'Materials' }],
  }
  if (kind === 'employees') {
    const weeks = new Set(staff.map((l) => l.week)).size
    return {
      title: 'Employees report', lines: staff, rows: newest(staff),
      columns: [col('date', 'Pay date', 'date'), col('party', 'Employee'), col('week', 'Week of', 'date'), col('amount', 'Net salary', 'cash'), col('status', 'Approval', 'badge')],
      kpis: [['Employees cost', cash(sum(staff)), 'Approved payrolls', 'users', 'blue'], ['Weeks paid', weeks, 'Approved or locked', 'calendar', 'neutral'], ['People paid', new Set(staff.map((l) => l.party)).size, 'Different employees', 'check', 'green'], ['Average per week', cash(weeks ? sum(staff) / weeks : 0), 'Cost of one week', 'wallet', 'amber']],
      series: [{ label: 'Employees', colour: COLOURS.staff, has: (l) => l.kind === 'Employees' }],
    }
  }
  const net = sum(inc) - spent - sum(staff)
  return {
    title: 'Global report', lines: all, rows: newest(all),
    columns: [col('date', 'Date', 'date'), col('type', 'Kind'), col('description', 'Description'), col('party', 'Client / supplier / employee'), col('amount', 'Amount', 'cash'), col('status', 'Status', 'badge')],
    kpis: [['Income', cash(sum(inc)), 'Sales invoiced', 'chart', 'green'], ['Expenses', cash(spent), 'Operating + materials', 'wallet', 'red'], ['Employees', cash(sum(staff)), 'Approved payrolls', 'users', 'blue'], [net >= 0 ? 'Profit' : 'Loss', cash(Math.abs(net)), 'Won − expenses − employees', net >= 0 ? 'check' : 'minus', net >= 0 ? 'green' : 'red']],
    series: [{ label: 'Income', colour: COLOURS.income, has: (l) => l.kind === 'Income' }, { label: 'Expenses', colour: COLOURS.spent, has: (l) => l.kind === 'Operating expense' || l.kind === 'Materials' }, { label: 'Employees', colour: COLOURS.staff, has: (l) => l.kind === 'Employees' }],
  }
}

const short = (n: number) => n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(Math.round(n))
const niceTop = (max: number) => { if (max <= 0) return 1000; const p = 10 ** Math.floor(Math.log10(max)); return (([1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].find((m) => m * p >= max) ?? 10) * p) }

/** Bars of the money by period: days when the period is short, months when it is long (the empty time before the first record is left out). */
function Chart({ lines, series }: { lines: Line[]; series: Series[] }) {
  if (!lines.length) return <p className="px-5 pb-5 text-sm text-erp-muted">No money movements in this period.</p>
  const dates = lines.map((l) => l.date).sort()
  const lo = dates[0], hi = dates[dates.length - 1] // the lines are already limited to the chosen period
  const span = Math.max(1, Math.round((Date.parse(hi) - Date.parse(lo)) / 86400000) + 1)
  type Bucket = { label: string; has: (d: string) => boolean }
  let buckets: Bucket[]
  if (span <= 45) {
    const step = Math.max(1, Math.ceil(span / 7))
    buckets = Array.from({ length: Math.ceil(span / step) }, (_, i) => { const a = offset(i * step, lo), b = offset(Math.min(span - 1, (i + 1) * step - 1), lo); return { label: pretty(a).split(',')[0], has: (d: string) => d >= a && d <= b } })
  } else {
    const months: string[] = []
    for (let m = lo.slice(0, 7); m <= hi.slice(0, 7); m = day(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1)).slice(0, 7)) months.push(m)
    buckets = months.slice(-12).map((m) => ({ label: new Date(`${m}-15T12:00:00`).toLocaleDateString(undefined, { month: 'short', year: '2-digit' }), has: (d: string) => d.slice(0, 7) === m }))
  }
  const data = buckets.map((b) => ({ label: b.label, values: series.map((s) => lines.filter((l) => s.has(l) && b.has(l.date)).reduce((n, l) => n + l.amount, 0)) }))
  const top = niceTop(Math.max(...data.flatMap((d) => d.values)))
  return <div className="px-4 pb-4 sm:px-5">
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-erp-muted">{series.map((s) => <span key={s.label} className="flex items-center gap-2"><i className="size-2.5 rounded-[3px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.2)]" style={{ background: s.colour }} />{s.label}</span>)}</div>
    <div className="relative grid grid-cols-[auto_minmax(0,1fr)] gap-2" role="img" aria-label={data.map((d) => `${d.label}: ${series.map((s, i) => `${s.label} ${cash(d.values[i])}`).join(', ')}`).join('; ')}>
      <div className="flex h-[145px] flex-col justify-between text-end text-xs tabular-nums text-erp-muted">{[4, 3, 2, 1, 0].map((n) => <span key={n}>{n ? short(top * n / 4) : '0'}</span>)}</div>
      <div className="relative min-w-0">
        <div aria-hidden="true" className="absolute inset-x-0 top-2 flex h-[130px] flex-col justify-between">{[0, 1, 2, 3, 4].map((n) => <span key={n} className="border-t border-dashed border-erp-line" />)}</div>
        <div className="relative flex h-[138px] items-end justify-around gap-1">{data.map((d) => <div key={d.label} className="flex h-[130px] flex-1 items-end justify-center gap-1">{series.map((s, i) => <span key={s.label} title={`${d.label} · ${s.label}: ${cash(d.values[i])}`} className="w-[24%] max-w-8 rounded-t-[4px]" style={{ height: `${d.values[i] / top * 100}%`, background: s.colour, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.2)' }} />)}</div>)}</div>
        <div className="mt-2 flex text-center text-xs text-erp-muted">{data.map((d) => <span key={d.label} className="flex-1">{d.label}</span>)}</div>
      </div>
    </div>
  </div>
}

/** The Financial Reports body: the numbers, the chart and the list of the chosen report. */
export default function FinancialReports({ report }: { report: Report }) {
  return <>
    <KpiTiles name={report.title} tiles={report.kpis} />
    <section className={`${card} pt-4`}><h2 className="px-5 pb-2 font-semibold">{report.title === 'Global report' ? 'Income vs expenses' : report.title}</h2><Chart lines={report.lines} series={report.series} /></section>
    <Table key={report.title} name={report.title} rows={report.rows} columns={report.columns} />
  </>
}
