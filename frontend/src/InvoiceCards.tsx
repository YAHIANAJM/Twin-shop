import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import InvoiceSheet, { type SheetData } from './InvoicePreview'
import { cash, pretty, type Entry } from './erpData'
import { Badge, FilterMenu, FooterPager, Icon, Pager, control, type PanelItem, type Period, type TableFilter } from './erpUI'

/** The big preview: the invoice paper on a dark box in the middle of the screen (same look as when an invoice is created). Click outside it, or press Esc, to close it. */
export function Big({ data, close }: { data: SheetData; close: () => void }) {
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key) }, [close])
  return createPortal(<div role="dialog" aria-modal="true" aria-label={`Invoice ${data.number} preview`} onClick={close} className="fixed inset-0 z-50 grid cursor-zoom-out place-items-center bg-[#141414]/40 p-4 backdrop-blur-sm">
    <div className="max-h-[92dvh] w-[min(96vw,52rem)] overflow-y-auto rounded-xl bg-[#1f1f1f] p-5 shadow-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"><InvoiceSheet live bare data={data} /></div>
  </div>, document.body)
}

function InvoiceCard({ r, sheet, open, pay }: { r: Entry; sheet?: SheetData; open: (id: string) => void; pay?: (id: string) => void }) {
  const [show, setShow] = useState(false)
  const left = Number(r.balance) || 0
  // every preview shows the same part of the paper on the grey of the card, with the same gap on the top, the left and the right; the bottom fades out
  return <article aria-label={String(r.id)} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-2xl bg-[#f2f1ef] px-5 py-5">
    <button type="button" aria-label={`Preview invoice ${r.id}`} title="Preview invoice" onClick={() => sheet && setShow(true)}
      className="relative h-60 w-full cursor-pointer overflow-hidden rounded-xl outline-offset-2 [container-type:inline-size]">
      {sheet ? <div aria-hidden="true" style={{ scale: 'calc(tan(atan2(100cqw - 3rem, 768px)))' }} className="pointer-events-none absolute start-1/2 top-6 flex h-[612px] w-[768px] origin-top -translate-x-1/2 flex-col overflow-hidden rounded-xl bg-white shadow-[0_0_0_2px_rgba(0,0,0,0.08)] rtl:translate-x-1/2"><InvoiceSheet bare data={sheet} /></div> : <span className="grid size-full place-items-center text-sm text-erp-muted">No preview</span>}
      {sheet && <span className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#f2f1ef] via-[#f2f1ef]/70 to-transparent" />}
    </button>
    {show && sheet && <Big data={sheet} close={() => setShow(false)} />}
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><h2 className="truncate text-base font-semibold tracking-[-0.02em]">{String(r.id)}</h2><p className="mt-0.5 truncate text-sm text-erp-muted">{String(r.party)}</p></div>
      <Badge value={String(r.status)} />
    </div>
    <dl className="mx-1 grid grid-cols-[repeat(3,auto)] justify-between gap-x-2 gap-y-1 rounded-xl bg-white px-3 py-3.5 text-center">
      {([['Total', cash(Number(r.total) || 0)], ['Paid', cash(Number(r.paid) || 0)], ['Remaining', cash(left)]] as const).map(([label, value]) => <div key={label}><dd className={`whitespace-nowrap text-sm font-semibold ${label === 'Remaining' && left > 0 ? 'text-[#b3261e]' : ''}`}>{label === 'Total' ? <span className="whitespace-nowrap rounded-full bg-erp-action px-2.5 py-0.5 text-erp-on-action">{value}</span> : value}</dd><dt className="text-xs text-erp-muted">{label}</dt></div>)}
    </dl>
    <p className="flex justify-between text-xs text-erp-muted"><span>Issued {pretty(String(r.date ?? ''))}</span><span>Due {pretty(String(r.due ?? ''))}</span></p>
    <div className="flex flex-wrap gap-2">
      {pay && r.type === 'Sales' && left > 0 && <button type="button" onClick={() => pay(String(r.id))} className="inline-flex min-h-9 grow items-center justify-center gap-1.5 rounded-lg bg-erp-action px-3 text-sm font-semibold text-erp-on-action hover:brightness-95"><Icon name="wallet" className="size-4" />Register payment</button>}
      <button type="button" onClick={() => open(String(r.id))} className="inline-flex min-h-9 grow items-center justify-center rounded-lg border border-erp-line bg-white px-3 text-sm font-medium hover:bg-erp-bg">View details</button>
    </div>
  </article>
}

/** Invoices as cards: each card holds a small preview of the invoice paper on a dark box; click it and the full invoice opens in the middle of the screen. */
export default function InvoiceCards({ name, rows, sheetOf, open, pay, toolbar, filters = [], period }: { name: string; rows: Entry[]; sheetOf: (id: string) => SheetData | undefined; open: (id: string) => void; pay?: (id: string) => void; toolbar?: ReactNode; filters?: TableFilter[]; period?: Period }) {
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
  return <section aria-label={name} className="@container grid gap-4">
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 grow basis-48"><Icon name="search" className="absolute top-3 start-3 size-4 text-erp-muted" /><input aria-label={`Search ${name}`} placeholder={`Search ${name.toLowerCase()}…`} className={`${control} ps-9`} value={query} onChange={(e) => { setQuery(e.target.value); setPage(1) }} /></label>
      <FilterMenu filters={panel} count={panel.filter((f) => f.value).length} period={period} clear={() => { setStatus(''); setExtra({}) }} />
      {toolbar}
    </div>
    {shown.length ? <div className="grid grid-cols-1 gap-5 @md:grid-cols-2 @2xl:grid-cols-[repeat(4,minmax(0,1fr))]">{shown.map((r) => <InvoiceCard key={r.id} r={r} sheet={sheetOf(r.id)} open={open} pay={pay} />)}</div>
      : <p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">No matching {name.toLowerCase()}.</p>}
    <FooterPager><Pager total={found.length} page={active} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1) }} /></FooterPager>
  </section>
}
