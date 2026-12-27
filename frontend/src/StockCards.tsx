import { useState, type ReactNode } from 'react'
import { useProductPictures } from './useProductPictures'
import { personPicture } from './avatar'
import { cash, pretty, type Entry } from './erpData'
import { Badge, Bone, FilterMenu, FooterPager, Icon, Pager, PagerSkeleton, control, type PanelItem, type Period, type ServerPaging, type TableFilter } from './erpUI'
import type { MaterialRow } from './materialsApi'
import { MaterialArt, kindOf } from './MaterialArt'

export type StockSide = { title: string; value: string; caption: string; facts: [string, string | number][] }

const captions: Record<string, string> = { 'Products tracked': 'Across your catalog', 'In stock': 'At least one unit', 'Out of stock': 'No available units', Materials: 'Across your catalog', Empty: 'Nothing left', Purchases: 'Recorded so far' }
/** The box on top of Stock Overview: one white box with the cartons on the left and the numbers of the chosen view (Products / Materials toggle) on the right, two beside two, each on a grey tile. */
export function StockOverview({ view, products, materials }: { view: 'products' | 'materials'; products: StockSide; materials: StockSide }) {
  const s = view === 'materials' ? materials : products
  const icons = ['wallet', 'box', 'check', 'minus'] as const
  const tiles: [string, string | number, string][] = [[s.caption, s.value, s.title], ...s.facts.map(([label, n]) => [label, n, captions[label] ?? ''] as [string, string | number, string])]
  return <section aria-label="Stock overview numbers" className="grid items-center gap-5 rounded-3xl border border-erp-line bg-white p-5 min-[900px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
    <img src={`${import.meta.env.BASE_URL}boxes-stack.jpg`} alt="" aria-hidden="true" draggable={false} className="pointer-events-none mx-auto hidden h-64 w-full select-none object-contain mix-blend-multiply min-[900px]:block" />
    <dl className="grid min-w-0 grid-cols-1 gap-4 min-[560px]:grid-cols-2">{tiles.map(([label, value, caption], i) => <div key={label} className="min-w-0 rounded-2xl bg-[#f2f1ef] p-5">
      <div className="flex items-start justify-between gap-3"><dt className="min-w-0 truncate text-base font-medium">{label}</dt><span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-erp-text"><Icon name={icons[i] ?? 'box'} className="size-5" /></span></div>
      <dd className="mt-3 truncate text-4xl leading-10 font-bold tracking-[-0.03em]">{value}</dd>
      <p className="mt-1 truncate text-base text-erp-muted">{caption}</p>
    </div>)}</dl>
  </section>
}

function StockCard({ group, open, edit, addColour }: { group: Entry[]; open: (id: string) => void; edit?: boolean; addColour?: (id: string) => void }) {
  // one card for the product: the colour dots switch the colour shown (its stock, price and picture)
  const [sel, setSel] = useState('')
  const r = group.find((x) => String(x.id) === sel) ?? group[0]
  const have = Number(r.current ?? r.stock) || 0
  const min = Number(r.minimum) || 0
  const state = have <= 0 ? 'Out of stock' : have <= min ? 'Low stock' : 'In stock'
  const colour = r.color && !String(r.color).startsWith('#') ? String(r.color) : ''
  return <article aria-label={String(r.baseName || r.name || r.id)} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3.5 rounded-2xl bg-[#f2f1ef] px-4 py-4">
    {/* just the real product: the white of its picture disappears on the white box */}
    <div className="relative aspect-square overflow-hidden rounded-xl bg-white">
      <img src={personPicture(r, 'products')} alt="" className="pointer-events-none absolute inset-1 size-[calc(100%-0.5rem)] select-none rounded-lg object-cover brightness-[1.08] mix-blend-multiply" />
    </div>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><h2 className="truncate text-base font-semibold tracking-[-0.02em]">{String(r.baseName || r.name)}</h2><p className="mt-0.5 flex min-w-0 items-center gap-2 truncate text-sm text-erp-muted"><span className="truncate">{String(r.sku ?? r.id)}</span>{colour && <span className="truncate">{colour}</span>}</p>{group.length > 1 && <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{group.map((v) => <button key={String(v.id)} type="button" title={String(v.color ?? '')} aria-label={String(v.color ?? v.id)} aria-pressed={v.id === r.id} onClick={() => setSel(String(v.id))} className={`size-4 rounded-full border border-black/15 ring-offset-1 ${v.id === r.id ? 'ring-2 ring-black' : 'hover:ring-2 hover:ring-black/30'}`} style={{ background: String(v.colorHex || '#9AA0A6') }} />)}</div>}</div>
      <Badge value={state} />
    </div>
    <dl className="mx-1 grid grid-cols-[repeat(3,auto)] justify-between gap-x-1.5 rounded-xl bg-white px-2.5 py-3 text-center">
      {([['In stock', `${have} units`], ['Minimum', `${min}`], ['Unit price', cash(Number(r.price) || 0)]] as const).map(([label, value]) => <div key={label}><dd className={`whitespace-nowrap text-sm font-semibold ${label === 'In stock' && state !== 'In stock' ? 'text-[#b3261e]' : ''}`}>{value}</dd><dt className="text-xs text-erp-muted">{label}</dt></div>)}
    </dl>
    <div className="flex items-center justify-between gap-2 text-sm"><span className="text-erp-muted">Stock value</span><span className="whitespace-nowrap rounded-full bg-erp-action px-2.5 py-0.5 font-semibold text-erp-on-action">{cash(Number(r.valuation) || have * (Number(r.price) || 0))}</span></div>
    <div className="flex gap-2">
      <button type="button" onClick={() => open(String(r.id))} className="inline-flex min-h-9 min-w-0 grow items-center justify-center gap-1.5 rounded-lg border border-erp-line bg-white px-3 text-sm font-medium hover:bg-erp-bg"><Icon name={edit ? 'edit' : 'plus'} className="size-4" />{edit ? 'Edit' : 'Refill stock'}</button>
      {addColour && <button type="button" onClick={() => addColour(String(r.id))} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-erp-line bg-white px-3 text-sm font-medium hover:bg-erp-bg"><Icon name="plus" className="size-4" />Colour</button>}
    </div>
  </article>
}

/** Stock Overview as cards: the product picture, and everything we know about its stock under it. */
export default function StockCards({ name, rows, open, edit, addColour, toolbar, filters = [], period }: { name: string; rows: Entry[]; open: (id: string) => void; edit?: boolean; addColour?: (id: string) => void; toolbar?: ReactNode; filters?: TableFilter[]; period?: Period }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(8)
  const panel: PanelItem[] = [{ label: 'Status', value: status, options: [...new Set(rows.map((r) => String(r.status ?? '')).filter(Boolean))].map((o) => [o, o] as [string, string]), set: (v: string) => { setStatus(v); setPage(1) } }].filter((f: PanelItem) => f.options.length > 0 || f.value)
  const q = query.trim().toLowerCase()
  const hit = (r: Entry) => (!status || r.status === status) && (!q || ['id', 'sku', 'name', 'baseName', 'color', 'status'].some((k) => String(r[k] ?? '').toLowerCase().includes(q)))
  // one card per product: its colours are the dots on the card (a product shows when any of its colours matches)
  const groups = [...rows.reduce((m, r) => { const k = `${r.baseName || r.name}|${r.sku ?? ''}`; m.set(k, [...(m.get(k) ?? []), r]); return m }, new Map<string, Entry[]>()).entries()].filter(([, g]) => g.some(hit))
  const active = Math.min(page, Math.max(1, Math.ceil(groups.length / size)))
  const shown = groups.slice((active - 1) * size, active * size)
  void filters
  // the stock rows come without photos: the saved photo of just the cards on screen is fetched
  const pics = useProductPictures(shown.flatMap(([, g]) => g.map((r) => String(r.id))))
  return <section aria-label={name} className="grid gap-4">
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 grow basis-48"><Icon name="search" className="absolute top-3 start-3 size-4 text-erp-muted" /><input aria-label={`Search ${name}`} placeholder={`Search ${name.toLowerCase()}…`} className={`${control} ps-9`} value={query} onChange={(e) => { setQuery(e.target.value); setPage(1) }} /></label>
      <FilterMenu filters={panel} count={panel.filter((f) => f.value).length} period={period} clear={() => setStatus('')} />
      {toolbar}
    </div>
    {shown.length ? <div className="@container"><div className="grid grid-cols-1 gap-5 @md:grid-cols-2 @2xl:grid-cols-[repeat(4,minmax(0,1fr))]">{shown.map(([k, g]) => <StockCard key={k} group={g.map((r) => pics[String(r.id)] ? { ...r, avatarImage: pics[String(r.id)] } : r)} open={open} edit={edit} addColour={addColour} />)}</div></div>
      : <p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">No matching {name.toLowerCase()}.</p>}
    <FooterPager><Pager total={groups.length} page={active} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1) }} /></FooterPager>
  </section>
}

/* ---- materials: a black-and-white drawing for each kind of material (see MaterialArt.tsx), or the picture the user uploaded ---- */
function MaterialCard({ r, open, edit }: { r: MaterialRow; open: (r: MaterialRow) => void; edit?: (r: MaterialRow) => void }) {
  const have = Number(r.stock) || 0
  return <article aria-label={r.name} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3.5 rounded-2xl bg-[#f2f1ef] px-4 py-4">
    <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-white p-4">{r.image ? <img src={String(r.image)} alt="" draggable={false} className="size-full select-none object-contain mix-blend-multiply" /> : <MaterialArt kind={kindOf(r.name)} className="size-full max-h-40" />}</div>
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
      {edit && <button type="button" onClick={() => edit(r)} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-erp-line bg-white px-3 text-sm font-medium hover:bg-erp-bg"><Icon name="edit" className="size-4" />Edit</button>}
    </div>
  </article>
}

/** The materials as cards (paged by the server, like the table). */
export function MaterialCards({ name, rows, server, open, edit, toolbar, filters = [], period }: { name: string; rows: MaterialRow[]; server: ServerPaging; open: (r: MaterialRow) => void; edit?: (r: MaterialRow) => void; toolbar?: ReactNode; filters?: TableFilter[]; period?: Period }) {
  const [query, setQuery] = useState(server.query)
  const panel: PanelItem[] = filters.map((f) => ({ label: f.label, kind: f.kind, value: f.value ?? '', options: f.options ?? [], set: (v: string) => f.onChange?.(v) })).filter((f: PanelItem) => f.kind === 'number' || f.options.length > 0 || f.value)
  return <section aria-label={name} aria-busy={server.loading} className={`grid gap-4 ${server.loading ? 'opacity-70' : ''}`}>
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 grow basis-48"><Icon name="search" className="absolute top-3 start-3 size-4 text-erp-muted" /><input aria-label={`Search ${name}`} placeholder={`Search ${name.toLowerCase()}…`} className={`${control} ps-9`} value={query} onChange={(e) => { setQuery(e.target.value); server.onQuery(e.target.value) }} /></label>
      <FilterMenu filters={panel} count={panel.filter((f) => f.value).length} period={period} clear={() => panel.forEach((f) => f.set(''))} />
      {toolbar}
    </div>
    {server.skeleton ? <div aria-hidden="true" className="@container"><div className="grid grid-cols-1 gap-5 @md:grid-cols-2 @2xl:grid-cols-[repeat(4,minmax(0,1fr))]">{Array.from({ length: 8 }, (_, i) => <div key={i} className="grid gap-3 rounded-2xl bg-[#f2f1ef] px-4 py-4"><Bone className="aspect-[4/3] w-full rounded-xl" /><Bone className="h-5 w-28" /><Bone className="h-14 w-full" /><Bone className="h-9 w-full" /></div>)}</div></div>
      : rows.length ? <div className="@container"><div className="grid grid-cols-1 gap-5 @md:grid-cols-2 @2xl:grid-cols-[repeat(4,minmax(0,1fr))]">{rows.map((r) => <MaterialCard key={r.id} r={r} open={open} edit={edit} />)}</div></div>
      : <p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">No matching {name.toLowerCase()}.</p>}
    <FooterPager>{server.skeleton ? <PagerSkeleton /> : <Pager total={server.total} page={Math.min(server.page, Math.max(1, Math.ceil(server.total / server.size)))} size={server.size} onPage={server.onPage} onSize={server.onSize} />}</FooterPager>
  </section>
}
