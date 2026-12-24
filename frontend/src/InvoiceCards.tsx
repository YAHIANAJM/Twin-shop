import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import InvoiceSheet, { type SheetData } from './InvoicePreview'
import { cash, pretty, type Entry } from './erpData'
import { Badge, FilterMenu, FooterPager, Icon, Pager, control, type PanelItem, type Period, type TableFilter } from './erpUI'

/** The big preview: the invoice paper on a dark box in the middle of the screen (same look as when an invoice is created). */
function Big({ data }: { data: SheetData }) {
  return createPortal(<div role="dialog" aria-label={`Invoice ${data.number} preview`} className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-[#141414]/40 p-4 backdrop-blur-sm">
    <div className="max-h-[92dvh] w-[min(96vw,52rem)] overflow-hidden rounded-xl bg-[#1f1f1f] p-5 shadow-2xl"><InvoiceSheet live bare data={data} /></div>
  </div>, document.body)
}

function InvoiceCard({ r, sheet, open, remove }: { r: Entry; sheet?: SheetData; open: (id: string) => void; remove?: (id: string) => void }) {
  const [show, setShow] = useState(false)
  const timer = useRef<number>(undefined)
  const on = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setShow(true), 120) }
  const off = () => { window.clearTimeout(timer.current); setShow(false) }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const left = Number(r.balance) || 0
  // every preview shows the same height of paper (the same dark gap above and below); a long invoice is cut and fades out
  const paper = useRef<HTMLDivElement>(null)
  const [cut, setCut] = useState(false)
  useLayoutEffect(() => { const el = paper.current; if (el) setCut(el.scrollHeight > el.clientHeight + 2) }, [sheet])
  return <article aria-label={String(r.id)} className="grid gap-4 rounded-2xl bg-[#f2f1ef] px-5 py-5">
    <button type="button" aria-label={`Preview invoice ${r.id}`} onMouseEnter={on} onMouseLeave={off} onFocus={on} onBlur={off} onClick={() => (show ? off() : setShow(true))}
      className="relative h-60 w-full overflow-hidden rounded-xl bg-[#1f1f1f] outline-offset-2">
      {sheet ? <div ref={paper} aria-hidden="true" className="pointer-events-none absolute start-1/2 top-4 flex h-[612px] w-[768px] origin-top -translate-x-1/2 scale-[.34] flex-col overflow-hidden rounded-xl rtl:translate-x-1/2"><InvoiceSheet bare data={sheet} /></div> : <span className="grid size-full place-items-center text-sm text-white/60">No preview</span>}
      {cut && <span className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#1f1f1f] via-[#1f1f1f]/70 to-transparent" />}
    </button>
    {show && sheet && <Big data={sheet} />}
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><h2 className="truncate text-base font-semibold tracking-[-0.02em]">{String(r.id)}</h2><p className="mt-0.5 truncate text-sm text-erp-muted">{String(r.party)}</p></div>
      <Badge value={String(r.status)} />
    </div>
    <dl className="mx-1 grid grid-cols-[repeat(3,auto)] justify-between gap-x-2 gap-y-1 rounded-xl bg-white px-3 py-3.5 text-center">
      {([['Total', cash(Number(r.total) || 0)], ['Paid', cash(Number(r.paid) || 0)], ['Remaining', cash(left)]] as const).map(([label, value]) => <div key={label}><dd className={`whitespace-nowrap text-sm font-semibold ${label === 'Remaining' && left > 0 ? 'text-[#b3261e]' : ''}`}>{label === 'Total' ? <span className="whitespace-nowrap rounded-full bg-erp-action px-2.5 py-0.5 text-erp-on-action">{value}</span> : value}</dd><dt className="text-xs text-erp-muted">{label}</dt></div>)}
    </dl>
    <p className="flex justify-between text-xs text-erp-muted"><span>Issued {pretty(String(r.date ?? ''))}</span><span>Due {pretty(String(r.due ?? ''))}</span></p>
    <div className="flex gap-2">
      <button type="button" onClick={() => open(String(r.id))} className="inline-flex min-h-9 grow items-center justify-center rounded-lg border border-erp-line bg-white px-3 text-sm font-medium hover:bg-erp-bg">View details</button>
      {remove && <button type="button" onClick={() => remove(String(r.id))} aria-label={`Delete ${r.id}`} title="Delete" className="grid min-h-9 w-10 place-items-center rounded-lg border border-erp-line bg-white text-erp-muted hover:bg-[#fcebed] hover:text-[#b3261e]"><Icon name="trash" className="size-4" /></button>}
    </div>
  </article>
}

/** Invoices as cards: each card holds a small preview of the invoice paper on a dark box; hover it and the full invoice opens in the middle of the screen. */
export default function InvoiceCards({ name, rows, sheetOf, open, remove, toolbar, filters = [], period }: { name: string; rows: Entry[]; sheetOf: (id: string) => SheetData | undefined; open: (id: string) => void; remove?: (id: string) => void; toolbar?: ReactNode; filters?: TableFilter[]; period?: Period }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [extra, setExtra] = useState<Record<string, string>>({})
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(8)
  const distinct = (key: string) => [...new Set(rows.map((r) => String(r[key] ?? '')).filter(Boolean))].sort().map((o) => [o, o] as [string, string])
  const panel: PanelItem[] = [
    { label: 'Status', value: status, options: distinct('status'), set: (v: string) => { setStatus(v); setPage(1) } },
    ...filters.map((f) => ({ label: f.label, value: extra[f.key] ?? '', options: f.options ?? distinct(f.key), set: (v: string) => { setExtra((x) => ({ ...x, [f.key]: v })); setPage(1) } })),
  ].filter((f: PanelItem) => f.options.length > 0 || f.value)
  const q = query.trim().toLowerCase()
  const found = rows.filter((r) => (!status || r.status === status) && filters.every((f) => !extra[f.key] || String(r[f.key] ?? '') === extra[f.key]) && (!q || ['id', 'party', 'status', 'date', 'due', 'total'].some((k) => String(r[k] ?? '').toLowerCase().includes(q))))
  const active = Math.min(page, Math.max(1, Math.ceil(found.length / size)))
  const shown = found.slice((active - 1) * size, active * size)
  return <section aria-label={name} className="grid gap-4">
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 grow basis-48"><Icon name="search" className="absolute top-3 start-3 size-4 text-erp-muted" /><input aria-label={`Search ${name}`} placeholder={`Search ${name.toLowerCase()}…`} className={`${control} ps-9`} value={query} onChange={(e) => { setQuery(e.target.value); setPage(1) }} /></label>
      <FilterMenu filters={panel} count={panel.filter((f) => f.value).length} period={period} clear={() => { setStatus(''); setExtra({}) }} />
      {toolbar}
    </div>
    {shown.length ? <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-5">{shown.map((r) => <InvoiceCard key={r.id} r={r} sheet={sheetOf(r.id)} open={open} remove={remove} />)}</div>
      : <p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">No matching {name.toLowerCase()}.</p>}
    <FooterPager><Pager total={found.length} page={active} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1) }} /></FooterPager>
  </section>
}
