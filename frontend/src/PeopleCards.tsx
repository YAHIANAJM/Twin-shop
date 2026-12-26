import { useMemo, useState, type ReactNode } from 'react'
import { personPicture } from './avatar'
import { Badge, Bone, FilterMenu, FooterPager, Icon, Initials, Pager, PagerSkeleton, control, type PanelItem, type Period, type ServerPaging, type TableFilter } from './erpUI'
import { cash, pickVariant, variantsOf, type Entry } from './erpData'

// Cards for Clients, Suppliers and Employees (the list is the normal Table). The picture is drawn on the device by the
// DiceBear library from the person's name, so nobody has to upload one and the same person always gets the same face.
export type PeopleKind = 'clients' | 'suppliers' | 'employees' | 'products'

const stats = (kind: PeopleKind, r: Entry): [string, string][] => kind === 'products'
  ? [['In stock', String(r.stock ?? 0)], ['Unit Price', cash(Number(r.price) || 0)], ['Status', String(r.status ?? 'None')]]
  : kind === 'clients'
  ? [['Deliveries', String(r.count ?? 0)], ['Outstanding', cash(Number(r.balance) || 0)], ['Status', String(r.status ?? 'None')]]
  : kind === 'suppliers'
    ? [['Purchases', cash(Number(r.purchases) || 0)], ['Outstanding', cash(Number(r.balance) || 0)], ['Status', String(r.status ?? 'None')]]
    : [['Per day', cash(Number(r.rate) || 0)], ['Per week', cash(Number(r.weekly) || 0)], ['Status', String(r.status ?? 'None')]]

const subtitle = (kind: PeopleKind, r: Entry) => kind === 'products'
  ? String(r.sku ?? '')
  : kind === 'employees'
  ? [r.position, r.department].filter(Boolean).join(' · ') + (r.cin ? `\nCIN ${r.cin}` : '')
  : [r.contact, r.phone].filter(Boolean).join(' · ')

function ProductCard({ r: group, open, addColour }: { r: Entry; open: (id: string) => void; addColour?: (id: string) => void }) {
  // one card per product: the colour dots switch the code, stock, price and status shown
  const [sel, setSel] = useState<string>()
  const variants = variantsOf(group)
  const r = pickVariant(group, sel)
  const name = String(r.baseName || r.name || r.id)
  const stock = Number(r.stock) || 0
  const row = 'flex items-center justify-between gap-3 text-sm'
  return <article aria-label={String(r.name ?? r.id)} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3.5 rounded-2xl bg-[#f2f1ef] px-5 py-5">
    {/* the same white picture box as the stock cards: the picture's own light background melts into the white */}
    <div className="relative mb-2 aspect-square overflow-hidden rounded-xl bg-white">
      <img src={personPicture(r, 'products')} alt="" draggable={false} className="pointer-events-none absolute inset-1 size-[calc(100%-0.5rem)] select-none rounded-lg object-cover brightness-[1.08] mix-blend-multiply"/>
      <span className={`absolute top-2.5 end-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold ${stock > 0 ? 'text-[#0f6b3c]' : 'text-[#b3261e]'}`}><i className={`size-1.5 rounded-full ${stock > 0 ? 'bg-[#1fa463]' : 'bg-[#d93a3a]'}`}/>{stock > 0 ? 'In stock' : 'Out of stock'}</span>
    </div>
    <div className="min-w-0"><h2 className="truncate text-base font-semibold tracking-[-0.02em]">{name}</h2><p className="mt-0.5 truncate text-sm text-erp-muted">{String(r.sku ?? '')}</p><div className="mt-2 flex min-h-6 flex-wrap items-center gap-1.5" role="group" aria-label="Colours">{variants.length === 0 && <span className="text-sm text-erp-muted">No colour</span>}{variants.length > 0 && <span className="me-1 text-sm text-erp-muted">{String(r.color).startsWith('#') ? '' : String(r.color)}</span>}{variants.map((v) => <button key={v.id} type="button" title={v.color} aria-label={`Colour ${v.color}`} aria-pressed={v.id === r.id} onClick={() => setSel(v.id)} className={`size-4 rounded-full border border-black/15 ${v.id === r.id ? 'ring-2 ring-erp-primary ring-offset-2' : 'hover:scale-110'}`} style={{ background: String(v.colorHex || '#9AA0A6') }}/>)}{addColour && variants.length > 0 && <button type="button" title="Add a colour" aria-label="Add a colour" onClick={() => addColour(group.id)} className="grid size-4 place-items-center rounded-full border border-dashed border-erp-muted bg-black/[.06] text-erp-muted hover:scale-110 hover:bg-black/10 hover:text-erp-text"><Icon name="plus" className="size-2.5"/></button>}</div></div>
    <dl className="grid gap-2 border-t border-black/10 pt-3">
      <div className={row}><dt className="text-erp-muted">Available stock</dt><dd className="font-medium">{stock} units</dd></div>
      <div className={row}><dt className="text-erp-muted">Unit price</dt><dd className="font-medium">{cash(Number(r.price) || 0)}</dd></div>
    </dl>
    <div className="flex gap-2"><button type="button" onClick={() => open(r.id)} className="inline-flex min-h-9 grow items-center justify-center rounded-lg border border-erp-line bg-white px-3 text-sm font-medium hover:bg-erp-bg">View details</button></div>
  </article>
}

function Card({ kind, r, open }: { kind: PeopleKind; r: Entry; open: (id: string) => void }) {
  const name = String(r.name ?? r.id)
  const line = subtitle(kind, r)
  const act = 'grid min-h-11 flex-1 place-items-center text-erp-muted transition-colors hover:bg-white hover:text-erp-text focus-visible:outline-offset-[-4px]'
  return <article aria-label={name} className="relative isolate grid w-full min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[124px_auto_auto_44px] overflow-hidden rounded-[28px] border border-white/70 bg-[#fafafa] shadow-[0_30px_38px_-17px_#00000020,0_8px_16px_-10px_#00000014] ring-1 ring-black/[.04]">
    <div className="mx-[5px] mt-[5px] overflow-hidden rounded-[23px] bg-[radial-gradient(ellipse_at_47%_40%,#f7f8f7_0%,#dcdcdc_45%,#b9b9b9_95%)]">
      <img src={`${import.meta.env.BASE_URL}cloud-cover.webp`} alt="" className="size-full object-cover grayscale" width="407" height="209" onError={(e) => { e.currentTarget.hidden = true }}/>
    </div>
    <div className="relative z-10 -mt-11 flex flex-col items-center px-4 text-center">
      {kind === 'clients' ? <Initials name={name} className="size-[88px] border-[3px] border-[#fcfcfc] text-[28px] shadow-sm"/> : <img src={personPicture(r, kind)} alt="" width="88" height="88" className={`size-[88px] ${kind === 'products' ? 'rounded-2xl' : 'rounded-full'} border-[3px] border-[#fcfcfc] bg-[#e3e3e3] object-cover shadow-sm`}/>}
      <h2 className="mt-2.5 max-w-full truncate text-[19px] leading-6 font-semibold tracking-[-0.04em]">{name}</h2>
      <p className="mt-1 min-h-9 max-w-[220px] whitespace-pre-line text-sm leading-[18px] tracking-[-0.02em] text-erp-muted">{line}</p>
    </div>
    <dl className="mx-[5px] mt-3 mb-3 grid grid-cols-3 rounded-[16px] border border-[#e7e7e7] bg-[#f4f4f4] px-2 py-2.5 shadow-[inset_0_1px_0_#fff,0_2px_4px_#00000012]">
      {stats(kind, r).map(([label, value]) => <div key={label} className="flex min-w-0 flex-col items-center justify-center gap-0.5 text-center">
        <dt className="order-last text-[13px] leading-4 text-erp-muted">{label}</dt>
        <dd className="max-w-full truncate text-[15px] leading-5 font-semibold tracking-[-0.025em]">{label === 'Status' ? <Badge value={value}/> : value}</dd>
      </div>)}
    </dl>
    <div className="flex items-stretch divide-x divide-[#e9e9e9] border-t border-[#eee] bg-[#f4f4f4]" role="group" aria-label="Actions">
      {r.phone ? <a className={act} href={`tel:${r.phone}`} aria-label={`Call ${name}`} title="Call"><Icon name="phone" className="size-4"/></a> : null}
      <button type="button" className={act} onClick={() => open(r.id)} aria-label={`Open ${r.id}`} title="Open"><Icon name="right" className="size-4"/></button>
    </div>
  </article>
}

export default function PeopleCards({ kind, name, rows, open, addColour, server, toolbar, filters = [], period }: { addColour?: (id: string) => void; period?: Period; filters?: TableFilter[]; toolbar?: ReactNode; kind: PeopleKind; name: string; rows: Entry[]; open: (id: string) => void; server?: ServerPaging }) {
  const [query, setQuery] = useState(server?.query ?? '')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(8)
  // server: the rows are already the right page (search, status and paging happen on the server); otherwise everything is done here.
  const found = useMemo(() => { const q = query.trim().toLowerCase(); return q && !server ? rows.filter((r) => Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q))) : rows }, [rows, query, server])
  const total = server ? server.total : found.length
  const pageSize = server ? server.size : size
  const active = Math.min(server ? server.page : page, Math.max(1, Math.ceil(total / pageSize)))
  const shown = server ? found : found.slice((active - 1) * pageSize, active * pageSize)
  return <section aria-label={name} aria-busy={server?.loading} className={`@container grid gap-4 ${server?.loading ? 'opacity-70' : ''}`}>
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 grow basis-48"><Icon name="search" className="absolute top-3 start-3 size-4 text-erp-muted"/><input aria-label={`Search ${name}`} placeholder={`Search ${name.toLowerCase()}…`} className={`${control} ps-9`} value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); server?.onQuery(e.target.value) }}/></label>
      {server && (() => {
        const panel: PanelItem[] = [
          ...(server.choices.length ? [{ label: server.allLabel?.replace(/^All /, '').replace(/^./, (c) => c.toUpperCase()) ?? 'Status', value: server.filter, options: server.choices.map((o) => [o, o] as [string, string]), set: server.onFilter }] : []),
          ...filters.map((f) => ({ label: f.label, kind: f.kind, value: f.value ?? '', options: f.options ?? [], set: (v: string) => f.onChange?.(v) })),
        ].filter((f: PanelItem) => f.kind === 'number' || f.options.length > 0 || f.value)
        return <FilterMenu filters={panel} count={panel.filter((f) => f.value).length} period={period} clear={() => panel.forEach((f) => f.set(''))}/>
      })()}
      {toolbar}
    </div>
    {server?.skeleton ? <div aria-hidden="true" className="grid grid-cols-1 gap-5 @md:grid-cols-2 @2xl:grid-cols-[repeat(4,minmax(0,1fr))]">{Array.from({ length: 8 }, (_, i) => <div key={i} className="overflow-hidden rounded-2xl border border-erp-line bg-white p-1.5"><Bone className="h-[124px] w-full rounded-xl"/><div className="-mt-12 grid justify-items-center gap-2 px-3 pb-3"><Bone className="size-24 rounded-full border-4 border-white"/><Bone className="h-5 w-36"/><Bone className="h-4 w-28"/><Bone className="mt-3 h-14 w-full rounded-xl"/></div><Bone className="mt-1 h-10 w-full rounded-lg"/></div>)}</div>
      : shown.length ? <div className="grid grid-cols-1 gap-5 @md:grid-cols-2 @2xl:grid-cols-[repeat(4,minmax(0,1fr))]">{shown.map((r) => kind === 'products' ? <ProductCard key={r.id} r={r} open={open} addColour={addColour}/> : <Card key={r.id} kind={kind} r={r} open={open}/>)}</div>
      : <p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">No matching {name.toLowerCase()}.</p>}
    <FooterPager>{server?.skeleton ? <PagerSkeleton/> : <Pager total={total} page={active} size={pageSize} onPage={(n) => (server ? server.onPage(n) : setPage(n))} onSize={(n) => { if (server) server.onSize(n); else { setSize(n); setPage(1) } }}/>}</FooterPager>
  </section>
}
