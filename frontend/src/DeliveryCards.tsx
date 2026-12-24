import { useState, type ReactNode } from 'react'
import { BoxArt, TruckArt } from './DeliveryArt'
import { cash, pretty, type Entry } from './erpData'
import { Badge, Bone, FilterMenu, FooterPager, Icon, Pager, PagerSkeleton, control, type PanelItem, type Period, type ServerPaging, type TableFilter } from './erpUI'

const STEPS = ['Opened', 'On the way', 'Delivered']

/** Where the delivery is: the truck stands on the step it has reached; the line behind it is filled. */
function Tracker({ delivered }: { delivered: boolean }) {
  const at: number = delivered ? 2 : 1
  return <div role="img" aria-label={`Delivery step: ${STEPS[at]}`} className="grid gap-1.5">
    <div className="relative mx-2.5 h-14"><TruckArt className="absolute bottom-0 h-14 w-[110px] -translate-x-1/2 transition-all duration-500 rtl:translate-x-1/2" style={{ insetInlineStart: `${[12, 50, 84][at]}%` }} /></div>
    <div className="relative mx-2.5 h-1 rounded-full bg-black/10"><i className="absolute inset-y-0 start-0 rounded-full bg-erp-action" style={{ width: `${at * 50}%` }} />
      {STEPS.map((s, i) => <b key={s} className={`absolute top-1/2 size-3.5 -translate-y-1/2 rounded-full border-2 ${i <= at ? 'border-erp-action bg-erp-action' : 'border-black/15 bg-white'}`} style={{ insetInlineStart: `calc(${i * 50}% - 7px)` }} />)}
    </div>
    <div className="flex justify-between text-xs text-erp-muted">{STEPS.map((s, i) => <span key={s} className={i === at ? 'font-semibold text-erp-text' : ''}>{s}</span>)}</div>
  </div>
}

function DeliveryCard({ r, open, remove, deliver }: { r: Entry; open: (id: string) => void; remove?: (id: string) => void; deliver?: (id: string) => void }) {
  const delivered = r.dispatch === 'Delivered'
  return <article aria-label={String(r.id)} className="grid gap-4 rounded-2xl bg-[#f2f1ef] px-5 py-5">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><h2 className="truncate text-base font-semibold tracking-[-0.02em]">{String(r.id)}</h2><p className="mt-0.5 text-sm text-erp-muted">{pretty(String(r.date ?? ''))}{r.time && r.time !== 'None' ? ` · ${r.time}` : ''}</p></div>
      <Badge value={String(r.dispatch)} />
    </div>
    <Tracker delivered={delivered} />
    <div className="mx-1 flex items-center gap-3 rounded-xl bg-white p-3">
      <BoxArt className="size-10 shrink-0" />
      <div className="min-w-0"><p className="truncate text-sm font-semibold">{String(r.client)}</p><p className="truncate text-sm text-erp-muted" title={String(r.products)}>{String(r.products) || 'No products'}</p></div>
    </div>
    <dl className="grid grid-cols-[repeat(3,auto)] justify-between gap-x-2 border-t border-black/10 pt-4 text-center">
      {([['Quantity', String(r.qty)], ['Amount', cash(Number(r.total) || 0)], ['Payment', '']] as const).map(([label, value]) => <div key={label}><dd className="flex min-h-6 items-center justify-center whitespace-nowrap text-sm font-semibold">{label === 'Payment' ? <Badge value={String(r.status)} /> : label === 'Amount' ? <span className="whitespace-nowrap rounded-full bg-erp-action px-2.5 py-0.5 text-erp-on-action">{value}</span> : value}</dd><dt className="text-xs text-erp-muted">{label}</dt></div>)}
    </dl>
    <div className="flex gap-2">
      <button type="button" onClick={() => open(String(r.id))} className="inline-flex min-h-9 grow items-center justify-center rounded-lg border border-erp-line bg-white px-3 text-sm font-medium hover:bg-erp-bg">View details</button>
      {!delivered && deliver && <button type="button" onClick={() => deliver(String(r.id))} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-[#2B2B2B] px-3 text-sm font-semibold text-white"><Icon name="check" className="size-4" />Delivered</button>}
      {remove && <button type="button" onClick={() => remove(String(r.id))} aria-label={`Delete ${r.id}`} title="Delete" className="grid min-h-9 w-10 place-items-center rounded-lg border border-erp-line bg-white text-erp-muted hover:bg-[#fcebed] hover:text-[#b3261e]"><Icon name="trash" className="size-4" /></button>}
    </div>
  </article>
}

/** Deliveries as cards: each one shows its truck on the way, the package and the steps (Opened, On the way, Delivered). */
export default function DeliveryCards({ name, rows, open, remove, deliver, server, toolbar, filters = [], period }: { name: string; rows: Entry[]; open: (id: string) => void; remove?: (id: string) => void; deliver?: (id: string) => void; server: ServerPaging; toolbar?: ReactNode; filters?: TableFilter[]; period?: Period }) {
  const [query, setQuery] = useState(server.query)
  const panel: PanelItem[] = [
    ...(server.choices.length ? [{ label: 'Delivery status', value: server.filter, options: server.choices.map((o) => [o, o] as [string, string]), set: server.onFilter }] : []),
    ...filters.map((f) => ({ label: f.label, kind: f.kind, value: f.value ?? '', options: f.options ?? [], set: (v: string) => f.onChange?.(v) })),
  ].filter((f: PanelItem) => f.kind === 'number' || f.options.length > 0 || f.value)
  return <section aria-label={name} aria-busy={server.loading} className={`grid gap-4 ${server.loading ? 'opacity-70' : ''}`}>
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 grow basis-48"><Icon name="search" className="absolute top-3 start-3 size-4 text-erp-muted" /><input aria-label={`Search ${name}`} placeholder={`Search ${name.toLowerCase()}…`} className={`${control} ps-9`} value={query} onChange={(e) => { setQuery(e.target.value); server.onQuery(e.target.value) }} /></label>
      <FilterMenu filters={panel} count={panel.filter((f) => f.value).length} period={period} clear={() => panel.forEach((f) => f.set(''))} />
      {toolbar}
    </div>
    {server.skeleton ? <div aria-hidden="true" className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-5">{Array.from({ length: 8 }, (_, i) => <div key={i} className="grid gap-3 rounded-2xl bg-[#f2f1ef] px-5 py-5"><Bone className="h-5 w-28" /><Bone className="h-16 w-full" /><Bone className="h-14 w-full" /><Bone className="h-9 w-full" /></div>)}</div>
      : rows.length ? <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-5">{rows.map((r) => <DeliveryCard key={r.id} r={r} open={open} remove={remove} deliver={deliver} />)}</div>
      : <p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">No matching {name.toLowerCase()}.</p>}
    <FooterPager>{server.skeleton ? <PagerSkeleton /> : <Pager total={server.total} page={Math.min(server.page, Math.max(1, Math.ceil(server.total / server.size)))} size={server.size} onPage={server.onPage} onSize={server.onSize} />}</FooterPager>
  </section>
}
