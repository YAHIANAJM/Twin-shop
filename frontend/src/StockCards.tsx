import { useState, type ReactNode } from 'react'
import { useProductPictures } from './useProductPictures'
import { personPicture } from './avatar'
import { cash, pretty, type Entry } from './erpData'
import { Badge, Bone, FilterMenu, FooterPager, Icon, Pager, PagerSkeleton, control, type PanelItem, type Period, type ServerPaging, type TableFilter } from './erpUI'
import type { MaterialRow } from './materialsApi'

export type StockSide = { title: string; value: string; caption: string; facts: [string, string | number][] }

/** The big neon box on top of Stock Overview: the container and all the numbers (each in a white box) of the view chosen with the Products / Materials toggle. */
export function StockOverview({ view, products, materials }: { view: 'products' | 'materials'; products: StockSide; materials?: StockSide }) {
  const s = view === 'materials' && materials ? materials : products
  // four white boxes of the same design, two beside two: the title with the main value, then the other numbers (label on the left, number on the right)
  const boxes: [string, string, string | number][] = [[s.title, s.caption, s.value], ...s.facts.map(([label, n]) => [label, '', n] as [string, string, string | number])]
  return <section aria-label="Stock overview numbers" className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-3xl bg-erp-action p-5 text-erp-on-action">
    {/* the container with open doors on the left (a picture with a transparent background), the numbers on the right */}
    <img src={`${import.meta.env.BASE_URL}container-doors-open.png`} alt="" aria-hidden="true" draggable={false} className="pointer-events-none h-60 min-w-0 flex-[1_1_300px] select-none object-contain" />
    <dl className="grid min-w-0 flex-[2_1_380px] grid-cols-1 gap-3 min-[560px]:grid-cols-2">{boxes.map(([label, caption, value]) => <div key={label} className="flex min-w-0 items-center justify-between gap-3 rounded-2xl bg-white px-5 py-5">
      <dt className="min-w-0"><span className="block truncate text-lg font-semibold">{label}</span>{caption && <span className="block truncate text-sm text-erp-muted">{caption}</span>}</dt>
      <dd className="whitespace-nowrap text-3xl leading-9 font-bold tracking-[-0.02em]">{value}</dd>
    </div>)}</dl>
  </section>
}

function StockCard({ r, open }: { r: Entry; open: (id: string) => void }) {
  const have = Number(r.current ?? r.stock) || 0
  const min = Number(r.minimum) || 0
  const state = have <= 0 ? 'Out of stock' : have <= min ? 'Low stock' : 'In stock'
  const colour = r.color && !String(r.color).startsWith('#') ? String(r.color) : ''
  return <article aria-label={String(r.name ?? r.id)} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3.5 rounded-2xl bg-[#f2f1ef] px-4 py-4">
    {/* just the real product: the white of its picture disappears on the white box */}
    <div className="relative aspect-square overflow-hidden rounded-xl bg-white">
      <img src={personPicture(r, 'products')} alt="" className="pointer-events-none absolute inset-1 size-[calc(100%-0.5rem)] select-none rounded-lg object-cover brightness-[1.08] mix-blend-multiply" />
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

/** Stock Overview as cards: the product picture, and everything we know about its stock under it. */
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
    {shown.length ? <div className="@container"><div className="grid grid-cols-1 gap-5 @md:grid-cols-2 @2xl:grid-cols-[repeat(4,minmax(0,1fr))]">{shown.map((r) => <StockCard key={r.id} r={pics[String(r.id)] ? { ...r, avatarImage: pics[String(r.id)] } : r} open={open} />)}</div></div>
      : <p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">No matching {name.toLowerCase()}.</p>}
    <FooterPager><Pager total={found.length} page={active} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1) }} /></FooterPager>
  </section>
}

/* ---- materials: a black-and-white drawing for each kind of material ---- */
type Kind = 'roll' | 'spool' | 'button' | 'zipper' | 'tag' | 'ribbon' | 'box'
const kinds: [Kind, RegExp][] = [
  ['spool', /thread|yarn|\bfil\b|fils|spool|bobine/i],
  ['button', /button|bouton/i],
  ['zipper', /zip|fermeture|glissi/i],
  ['tag', /label|tag|etiquet|étiquet/i],
  ['ribbon', /elastic|élastique|ribbon|ruban|band|lace|dentelle|cord/i],
  ['roll', /fabric|cloth|cotton|denim|linen|silk|wool|satin|velvet|polyester|leather|jean|tissu|coton|lin\b|soie|laine|cuir|tulle|jersey|viscose|nylon|lycra/i],
]
export const kindOf = (name: string): Kind => kinds.find(([, re]) => re.test(name))?.[0] ?? 'box'

/** Simple line drawings (black outline, light grey fill): one per kind of material. */
function MaterialArt({ kind, className = '' }: { kind: Kind; className?: string }) {
  const line = { stroke: '#1c1c1a', strokeWidth: 2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
  return <svg viewBox="0 0 96 96" fill="none" aria-hidden="true" className={className} {...line}>
    {kind === 'roll' && <><path d="M26 24h46v50H26z" fill="#e4e3df" /><ellipse cx="26" cy="49" rx="13" ry="25" fill="#f7f6f3" /><ellipse cx="26" cy="49" rx="4.5" ry="9" fill="#bdbbb5" /><path d="M72 24v50l10 8V32z" fill="#cfcec9" /><path d="M36 36h24M36 49h24M36 62h24" strokeWidth="1.4" opacity=".5" /></>}
    {kind === 'spool' && <><rect x="22" y="14" width="52" height="10" rx="3" fill="#f7f6f3" /><rect x="22" y="72" width="52" height="10" rx="3" fill="#f7f6f3" /><path d="M30 24h36v48H30z" fill="#d9d8d3" /><path d="M30 33h36M30 42h36M30 51h36M30 60h36" strokeWidth="1.4" opacity=".55" /><path d="M66 56c10 2 14 8 14 16" /></>}
    {kind === 'button' && <><circle cx="48" cy="48" r="30" fill="#f7f6f3" /><circle cx="48" cy="48" r="20" fill="#e4e3df" /><circle cx="40" cy="41" r="3.2" fill="#1c1c1a" /><circle cx="56" cy="41" r="3.2" fill="#1c1c1a" /><circle cx="40" cy="55" r="3.2" fill="#1c1c1a" /><circle cx="56" cy="55" r="3.2" fill="#1c1c1a" /></>}
    {kind === 'zipper' && <><path d="M30 10h36v14H30z" fill="#e4e3df" /><path d="M48 24v62" /><path d="M36 34h24M36 44h24M36 54h24M36 64h24M36 74h24" strokeWidth="2.6" /><rect x="39" y="22" width="18" height="22" rx="5" fill="#f7f6f3" /><circle cx="48" cy="38" r="3" fill="#1c1c1a" /></>}
    {kind === 'tag' && <><path d="M18 40 44 14h34v34L52 74 18 40z" fill="#f7f6f3" transform="translate(0 4)" /><circle cx="62" cy="30" r="5" fill="#e4e3df" /><path d="M32 52l18 18M40 44l18 18" strokeWidth="1.4" opacity=".5" /></>}
    {kind === 'ribbon' && <><path d="M12 36c14-10 22 10 36 0s22 10 36 0v22c-14 10-22-10-36 0s-22-10-36 0z" fill="#e4e3df" /><path d="M12 47c14-10 22 10 36 0s22 10 36 0" strokeWidth="1.4" opacity=".5" /></>}
    {kind === 'box' && <><path d="M14 34 48 20l34 14v36L48 84 14 70z" fill="#e4e3df" /><path d="M14 34l34 14 34-14M48 48v36" /><path d="M31 27l34 14v11" strokeWidth="1.4" opacity=".6" /></>}
  </svg>
}

function MaterialCard({ r, open }: { r: MaterialRow; open: (r: MaterialRow) => void }) {
  const have = Number(r.stock) || 0
  return <article aria-label={r.name} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3.5 rounded-2xl bg-[#f2f1ef] px-4 py-4">
    <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-white p-4"><MaterialArt kind={kindOf(r.name)} className="size-full max-h-40" /></div>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><h2 className="truncate text-base font-semibold tracking-[-0.02em]">{r.name}</h2><p className="mt-0.5 truncate text-sm text-erp-muted">{r.id} · {r.supplier || 'No supplier'}</p></div>
      <Badge value={have <= 0 ? 'Out of stock' : 'In stock'} />
    </div>
    <dl className="mx-1 grid grid-cols-[repeat(3,auto)] justify-between gap-x-1.5 rounded-xl bg-white px-2.5 py-3 text-center">
      {([['In stock', `${have} ${r.unit}`], [`Price per ${r.unit}`, cash(Number(r.unitCost) || 0)], ['Last purchase', pretty(r.lastPurchase)]] as const).map(([label, value]) => <div key={label}><dd className={`whitespace-nowrap text-sm font-semibold ${label === 'In stock' && have <= 0 ? 'text-[#b3261e]' : ''}`}>{value}</dd><dt className="text-xs text-erp-muted">{label}</dt></div>)}
    </dl>
    <div className="flex items-center justify-between gap-2 text-sm"><span className="text-erp-muted">Stock value</span><span className="whitespace-nowrap rounded-full bg-erp-action px-2.5 py-0.5 font-semibold text-erp-on-action">{cash(Number(r.value) || 0)}</span></div>
    <div className="flex gap-2">
      <button type="button" onClick={() => open(r)} className="inline-flex min-h-9 min-w-0 grow items-center justify-center rounded-lg border border-erp-line bg-white px-3 text-sm font-medium hover:bg-erp-bg">View purchases</button>
    </div>
  </article>
}

/** The materials as cards (paged by the server, like the table). */
export function MaterialCards({ name, rows, server, open, toolbar, filters = [], period }: { name: string; rows: MaterialRow[]; server: ServerPaging; open: (r: MaterialRow) => void; toolbar?: ReactNode; filters?: TableFilter[]; period?: Period }) {
  const [query, setQuery] = useState(server.query)
  const panel: PanelItem[] = filters.map((f) => ({ label: f.label, kind: f.kind, value: f.value ?? '', options: f.options ?? [], set: (v: string) => f.onChange?.(v) })).filter((f: PanelItem) => f.kind === 'number' || f.options.length > 0 || f.value)
  return <section aria-label={name} aria-busy={server.loading} className={`grid gap-4 ${server.loading ? 'opacity-70' : ''}`}>
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 grow basis-48"><Icon name="search" className="absolute top-3 start-3 size-4 text-erp-muted" /><input aria-label={`Search ${name}`} placeholder={`Search ${name.toLowerCase()}…`} className={`${control} ps-9`} value={query} onChange={(e) => { setQuery(e.target.value); server.onQuery(e.target.value) }} /></label>
      <FilterMenu filters={panel} count={panel.filter((f) => f.value).length} period={period} clear={() => panel.forEach((f) => f.set(''))} />
      {toolbar}
    </div>
    {server.skeleton ? <div aria-hidden="true" className="@container"><div className="grid grid-cols-1 gap-5 @md:grid-cols-2 @2xl:grid-cols-[repeat(4,minmax(0,1fr))]">{Array.from({ length: 8 }, (_, i) => <div key={i} className="grid gap-3 rounded-2xl bg-[#f2f1ef] px-4 py-4"><Bone className="aspect-[4/3] w-full rounded-xl" /><Bone className="h-5 w-28" /><Bone className="h-14 w-full" /><Bone className="h-9 w-full" /></div>)}</div></div>
      : rows.length ? <div className="@container"><div className="grid grid-cols-1 gap-5 @md:grid-cols-2 @2xl:grid-cols-[repeat(4,minmax(0,1fr))]">{rows.map((r) => <MaterialCard key={r.id} r={r} open={open} />)}</div></div>
      : <p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">No matching {name.toLowerCase()}.</p>}
    <FooterPager>{server.skeleton ? <PagerSkeleton /> : <Pager total={server.total} page={Math.min(server.page, Math.max(1, Math.ceil(server.total / server.size)))} size={server.size} onPage={server.onPage} onSize={server.onSize} />}</FooterPager>
  </section>
}
