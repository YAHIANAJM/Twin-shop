import { useState, type ReactNode } from 'react'
import { useProductPictures } from './useProductPictures'
import { personPicture } from './avatar'
import { cash, type Entry } from './erpData'
import { Badge, FilterMenu, FooterPager, Icon, Pager, control, type PanelItem, type Period, type TableFilter } from './erpUI'

function StockCard({ r, open }: { r: Entry; open: (id: string) => void }) {
  const have = Number(r.current ?? r.stock) || 0
  const min = Number(r.minimum) || 0
  const state = have <= 0 ? 'Out of stock' : have <= min ? 'Low stock' : 'In stock'
  const colour = r.color && !String(r.color).startsWith('#') ? String(r.color) : ''
  return <article aria-label={String(r.name ?? r.id)} className="grid gap-3.5 rounded-2xl bg-[#f2f1ef] px-4 py-4">
    {/* an open cardboard box on a pallet (the white of the picture disappears on the card colour) with the real product floating above it */}
    <div className="group relative aspect-square overflow-hidden rounded-xl">
      <img src={`${import.meta.env.BASE_URL}stock-box.jpg`} alt="" aria-hidden="true" className="mix-blend-multiply pointer-events-none absolute inset-x-0 bottom-0 mx-auto h-[60%] w-auto max-w-none select-none" />
      <img src={personPicture(r, 'products')} alt="" className="pointer-events-none absolute inset-x-0 bottom-[63%] mx-auto h-[36%] w-[64%] select-none object-contain mix-blend-multiply transition-transform duration-300 group-hover:-translate-y-1.5" />
    </div>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><h2 className="truncate text-base font-semibold tracking-[-0.02em]">{String(r.baseName || r.name)}</h2><p className="mt-0.5 flex min-w-0 items-center gap-2 truncate text-sm text-erp-muted"><span className="truncate">{String(r.sku ?? r.id)}</span>{colour && <span className="inline-flex shrink-0 items-center gap-1.5"><i className="size-3 rounded-full border border-black/15" style={{ background: String(r.colorHex || '#9AA0A6') }} />{colour}</span>}</p></div>
      <Badge value={state} />
    </div>
    <dl className="mx-1 grid grid-cols-[repeat(3,auto)] justify-between gap-x-1.5 rounded-xl bg-white px-2.5 py-3 text-center">
      {([['In stock', `${have} units`], ['Minimum', `${min}`], ['Unit price', cash(Number(r.price) || 0)]] as const).map(([label, value]) => <div key={label}><dd className={`whitespace-nowrap text-sm font-semibold ${label === 'In stock' && state !== 'In stock' ? 'text-[#b3261e]' : ''}`}>{value}</dd><dt className="text-xs text-erp-muted">{label}</dt></div>)}
    </dl>
    <div className="flex items-center justify-between gap-2 text-sm"><span className="text-erp-muted">Stock value</span><span className="whitespace-nowrap rounded-full bg-erp-action px-2.5 py-0.5 font-semibold text-erp-on-action">{cash(Number(r.valuation) || have * (Number(r.price) || 0))}</span></div>
    <button type="button" onClick={() => open(String(r.id))} className="inline-flex min-h-9 items-center justify-center rounded-lg border border-erp-line bg-white px-3 text-sm font-medium hover:bg-erp-bg">View details</button>
  </article>
}

/** Stock Overview as cards: the container with the product beside it, and everything we know about its stock under them. */
export default function StockCards({ name, rows, open, toolbar, filters = [], period }: { name: string; rows: Entry[]; open: (id: string) => void; toolbar?: ReactNode; filters?: TableFilter[]; period?: Period }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(8)
  const panel: PanelItem[] = [{ label: 'Status', value: status, options: [...new Set(rows.map((r) => String(r.status ?? '')).filter(Boolean))].map((o) => [o, o] as [string, string]), set: (v: string) => { setStatus(v); setPage(1) } }].filter((f: PanelItem) => f.options.length > 0 || f.value)
  const q = query.trim().toLowerCase()
  const found = rows.filter((r) => (!status || r.status === status) && (!q || ['id', 'sku', 'name', 'color', 'status'].some((k) => String(r[k] ?? '').toLowerCase().includes(q))))
  const active = Math.min(page, Math.max(1, Math.ceil(found.length / size)))
  const shown = found.slice((active - 1) * size, active * size)
  void filters
  // the stock rows come without photos: the saved photo of just the cards on screen is fetched
  const pics = useProductPictures(shown.map((r) => String(r.id)))
  return <section aria-label={name} className="grid gap-4">
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 grow basis-48"><Icon name="search" className="absolute top-3 start-3 size-4 text-erp-muted" /><input aria-label={`Search ${name}`} placeholder={`Search ${name.toLowerCase()}…`} className={`${control} ps-9`} value={query} onChange={(e) => { setQuery(e.target.value); setPage(1) }} /></label>
      <FilterMenu filters={panel} count={panel.filter((f) => f.value).length} period={period} clear={() => setStatus('')} />
      {toolbar}
    </div>
    {shown.length ? <div className="@container"><div className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4">{shown.map((r) => <StockCard key={r.id} r={pics[String(r.id)] ? { ...r, avatarImage: pics[String(r.id)] } : r} open={open} />)}</div></div>
      : <p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">No matching {name.toLowerCase()}.</p>}
    <FooterPager><Pager total={found.length} page={active} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1) }} /></FooterPager>
  </section>
}
