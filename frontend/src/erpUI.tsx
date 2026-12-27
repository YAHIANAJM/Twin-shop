import { personPicture } from './avatar'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cash, none, pickVariant, pretty, variantsOf, type Entry } from './erpData'
import type { useRange } from './erpDashboard'
import { ProductPicture } from './ProductPicture'

const icons: Record<string, ReactNode> = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/></>,
  users: <><circle cx="9" cy="7.5" r="3.1"/><path d="M2.5 20v-2a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4v2m1-6a4 4 0 0 1 5 4v2M16 4.6a3.1 3.1 0 0 1 0 6"/></>,
  truck: <><path d="M2.5 5.5h12V17H8m6.5-8H18l3.5 4v4h-2m-5 0h1"/><circle cx="6" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/></>,
  minus: <path d="M5 12h14"/>,
  box: <><path d="m12 2.5 9 5v9l-9 5-9-5v-9Zm-9 5 9 5 9-5m-9 5v9M7.5 5l9 5"/></>,
  doc: <><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/></>,
  phone: <path d="M5 3.5h3.5l1.8 4.5-2.2 1.4a11 11 0 0 0 5.5 5.5l1.4-2.2 4.5 1.8V18a2.5 2.5 0 0 1-2.5 2.5A15.5 15.5 0 0 1 2.5 6 2.5 2.5 0 0 1 5 3.5Z"/>,
  eye: <><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
  trash: <><path d="M4 7h16M10 11v6m4-6v6"/><path d="M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/></>,
  edit: <><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m14.5 7.5 3 3"/></>,
  refresh: <><path d="M20 11a8 8 0 0 0-14.3-4.5L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.5L20 15.5"/><path d="M20 20v-4.5h-4.5"/></>,
  upload: <><path d="M12 15V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/></>,
  list: <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>,
  cards: <><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></>,
  invoice: <><path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6m-6 4h6m-6 4h3"/></>,
  layers: <><path d="m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5M3 16l9 5 9-5"/></>,
  arrows: <path d="M3 8h17l-4-4M21 16H4l4 4"/>,
  tag: <><path d="M3 4h8l10 10-7 7L3 10z"/><circle cx="7" cy="8" r="1"/></>,
  wallet: <><path d="M20 8V5H5a2 2 0 0 0-2 2v12h17v-4m-17-7h17"/><path d="M16 10h6v5h-6a2.5 2.5 0 0 1 0-5Z"/></>,
  chart: <path d="M3 3v18h18M8 16l4-5 3 2 5-7m-4 0h4v4"/>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-12 5h1m4 0h1m-6 3h1"/></>,
  pin: <><path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  shield: <><path d="m12 3 8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6Zm-3 9 2 2 4-4"/></>,
  gear: <><path d="m9 3-.5 2.4-2 1.1-2.3-.7L2.6 9l1.8 1.7v2.6L2.6 15l1.6 3.2 2.3-.7 2 1.1L9 21h5l.5-2.4 2-1.1 2.3.7 1.6-3.2-1.8-1.7v-2.6L20.4 9l-1.6-3.2-2.3.7-2-1.1L14 3Z"/><circle cx="11.5" cy="12" r="3"/></>,
  search: <><circle cx="10.5" cy="10.5" r="5.7"/><path d="m15 15 4.5 4.5"/></>,
  bell: <><path d="M4 17h16l-2-3V9a6 6 0 0 0-12 0v5Zm6 3h4"/></>,
  down: <path d="m6 9 6 6 6-6"/>, right: <path d="m9 6 6 6-6 6"/>, left: <path d="m15 6-6 6 6 6"/>,
  downLeft: <path d="M18 6 6 18M16 18H6V8"/>, factory: <><path d="M3 21V9l6 4V9l6 4V5h3l1 5h2v11zM7 17h2m3 0h2m3 0h2"/></>,
  plus: <path d="M12 5v14M5 12h14"/>, upRight: <path d="M6 18 18 6M8 6h10v10"/>, arrow: <path d="M4 12h15m-5-5 5 5-5 5"/>,
  panel: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></>,
  warning: <><path d="m12 3 10 18H2Zm0 6v5m0 3h.01"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>, check: <path d="m5 12 4 4 10-10"/>,
  download: <path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>, print: <><path d="M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6z"/></>,
  filter: <path d="M3 5h18l-7 8v5l-4 2v-7z"/>, more: <path strokeWidth="3" d="M5 12h.01m7 0h.01m7 0h.01"/>,
  money: <><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M5 12h.01m14 0h.01"/></>,
}
export function Icon({ name, className = 'size-[18px]' }: { name: string; className?: string }) {
  // Arrows that point left/right are mirrored when the page is right-to-left (Arabic).
  const mirror = ['left', 'right', 'arrow', 'upRight', 'downLeft'].includes(name) ? 'rtl:-scale-x-100' : ''
  return <svg aria-hidden="true" className={`shrink-0 ${mirror} ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{icons[name] ?? icons.doc}</svg>
}
export const button = 'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-erp-line bg-white px-3.5 text-sm font-medium text-erp-text shadow-[0_1px_1px_rgba(0,0,0,.03)] transition-colors hover:bg-erp-bg sm:min-h-9'
export const primary = 'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-erp-action px-3.5 text-sm font-semibold text-erp-on-action shadow-sm transition-colors hover:bg-erp-action-hover sm:min-h-9'
export const control = 'min-h-10 w-full min-w-0 rounded-lg border border-erp-line bg-white px-3 py-1.5 text-sm text-erp-text transition-colors focus:border-erp-primary focus:outline-none sm:min-h-9'
export const flat = 'grid size-11 shrink-0 place-items-center rounded-lg text-erp-muted hover:bg-erp-bg'
export const card = 'rounded-2xl border border-erp-line bg-white'
export function Badge({ value }: { value: string }) {
  const color = /^(Paid|Active|Confirmed|Delivered|Approved|Present|In stock|Locked|Done)$/.test(value) ? 'bg-[#e7f2ed] text-[#21604d]' : /Overdue|Absent|Out of stock/.test(value) ? 'bg-[#fcebed] text-[#9b3545]' : /Partially|Late|Unpaid|Pending|On the way|In progress/.test(value) ? 'bg-[#fff2de] text-[#794b13]' : 'bg-[#edf0f5] text-[#45556e]'
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${color}`}><span className="size-1.5 rounded-full bg-current"/>{value}</span>
}

/** Puts the page switcher of a list in the footer, beside the assistant orb (the slot is #footer-pager in the footer). Without a slot it stays where it is. */
export function FooterPager({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => { setSlot(document.getElementById('footer-pager')) }, [])
  return slot ? createPortal(children, slot) : null
}
/** The page switcher at the bottom right of every list: previous, 1 / 3, next. Every page holds 8 rows. The same one is used under the cards. */
export function Pager({ total, page, size, onPage }: { total: number; page: number; size: number; onPage: (n: number) => void; onSize?: (n: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size))
  const active = Math.min(page, pages)
  return <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 text-sm text-erp-muted"><span>{total} {total === 1 ? 'record' : 'records'}</span><div className="flex items-center gap-1"><button type="button" className={flat} aria-label="Previous page" disabled={active === 1} onClick={() => onPage(active - 1)}><Icon name="left"/></button><span className="whitespace-nowrap" dir="ltr">{active} / {pages}</span><button type="button" className={flat} aria-label="Next page" disabled={active === pages} onClick={() => onPage(active + 1)}><Icon name="right"/></button></div></div>
}
/** A list whose pages, search and filter are done by the server (Clients): the Table only shows what it is given. */
export type ServerPaging = { query: string; filter: string; total: number; page: number; size: number; choices: string[]; allLabel?: string; loading?: boolean; skeleton?: boolean; onPage: (n: number) => void; onSize: (n: number) => void; onQuery: (q: string) => void; onFilter: (v: string) => void }

/** The "..." button of a row: a small menu (view, edit, assign ...). It is placed with fixed coordinates so the scrolling table never clips it. */
export function RowMenu({ items, label }: { items: { label: string; icon: string; run: () => void; danger?: boolean }[]; label: string }) {
  const [at, setAt] = useState<{ top: number; side: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!at) return
    const close = () => setAt(null)
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) close() }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc); window.addEventListener('scroll', close, true); window.addEventListener('resize', close)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close) }
  }, [at])
  const rtl = document.documentElement.dir === 'rtl'
  return <div ref={box} className="inline-block">
    <button type="button" className={flat} aria-label={label} aria-haspopup="menu" aria-expanded={!!at} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(at ? null : { top: r.bottom + 4, side: rtl ? r.left : window.innerWidth - r.right }) }}><Icon name="more"/></button>
    {at && <div role="menu" style={{ top: at.top, [rtl ? 'left' : 'right']: at.side }} className="fixed z-50 w-56 overflow-hidden rounded-xl border border-erp-line bg-white p-1 shadow-xl">
      {items.map((i) => <button type="button" role="menuitem" key={i.label} className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm ${i.danger ? 'text-[#b3261e] hover:bg-[#fcebed]' : 'hover:bg-erp-bg'}`} onClick={() => { setAt(null); i.run() }}><Icon name={i.icon} className={`size-4 ${i.danger ? '' : 'text-erp-muted'}`}/>{i.label}</button>)}
    </div>}
  </div>
}
/** A grey pulsing block: stands where data will appear while it loads. */
export const Bone = ({ className = '' }: { className?: string }) => <span aria-hidden="true" className={`block animate-pulse bg-[#E9E7E3] ${className.includes('rounded') ? '' : 'rounded-md'} ${className}`}/>
export function PagerSkeleton() {
  return <div className="flex items-center gap-5"><Bone className="h-4 w-20"/><Bone className="h-7 w-28"/></div>
}
/** A client has no photo: a black circle with the first letter of the first and of the last word of the name (SKY Force -> SF). */
export const initialsOf = (name: unknown) => { const w = String(name ?? '').trim().split(/\s+/).filter(Boolean); return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() || '?' }
export const Initials = ({ name, className = '' }: { name: unknown; className?: string }) => <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-black font-semibold tracking-wide text-white ${className}`}>{initialsOf(name)}</span>
export type Column = { key: string; label: string; type?: 'cash' | 'date' | 'badge' | 'color' }
/** An extra filter of a list: a drop-down of the values the page holds (or the given options). With `value` + `onChange` it is driven from outside (a server-side filter). */
export type TableFilter = { key: string; label: string; options?: [string, string][]; value?: string; onChange?: (v: string) => void; kind?: 'number' }
/** The time filter (Today / This Week / ... / a custom range): it lives inside the Filter panel. */
export type Period = ReturnType<typeof useRange>
export const periodChoices = ['All Time', 'Today', 'This Week', 'This Month', 'Custom Range'] as const

/** The "Filter" button of a list: one panel with the status and every other way this page can be narrowed (client, product, type ...). */
export type PanelItem = { label: string; value: string; options: [string, string][]; set: (v: string) => void; kind?: 'number' }
export function FilterMenu({ filters, count, clear, period }: { filters: PanelItem[]; count: number; clear: () => void; period?: Period }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', off); return () => document.removeEventListener('mousedown', off)
  }, [open])
  const total = count + (period && period.range !== 'All Time' ? 1 : 0)
  const label = 'grid gap-1 text-xs font-medium text-erp-muted'
  return <div ref={ref} className="relative">
    <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={`${control} !flex !w-auto items-center gap-2 ${total ? 'border-erp-primary' : ''}`}><Icon name="filter" className="size-4"/>Filter{total > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-erp-action px-1.5 text-xs font-semibold text-erp-on-action">{total}</span>}</button>
    {open && <div role="dialog" aria-label="Filter" className="absolute end-0 top-full z-30 mt-2 grid max-h-[70vh] w-80 max-w-[88vw] gap-3 overflow-y-auto rounded-2xl border border-erp-line bg-white p-4 shadow-xl">
      {period && <div className="grid gap-2">
        <label className={label}>Period<select aria-label="Date range" className={`${control} !text-erp-text`} value={period.range} onChange={(e) => period.setRange(e.target.value as Period['range'])}>{periodChoices.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
        {period.range === 'Custom Range' && <div className="grid grid-cols-2 gap-2"><label className={label}>From<input aria-label="Start date" type="date" className={`${control} !text-erp-text`} value={period.start} onChange={(e) => e.target.value && period.setStart(e.target.value)}/></label><label className={label}>To<input aria-label="End date" type="date" min={period.start} className={`${control} !text-erp-text`} value={period.end} onChange={(e) => e.target.value && period.setEnd(e.target.value)}/></label></div>}
      </div>}
      {filters.map((f) => <label key={f.label} className={label}>{f.label}{f.kind === 'number' ? <input type="number" min="0" inputMode="decimal" placeholder="Any" className={`${control} !text-erp-text`} value={f.value} onChange={(e) => f.set(e.target.value)}/> : <select className={`${control} !text-erp-text`} value={f.value} onChange={(e) => f.set(e.target.value)}><option value="">All</option>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</label>)}
      <div className="flex justify-between gap-2"><button type="button" className="text-sm font-medium underline disabled:opacity-40" disabled={!total} onClick={() => { clear(); period?.setRange('All Time') }}>Clear filters</button><button type="button" className={`${button} !min-h-8`} onClick={() => setOpen(false)}>Done</button></div>
    </div>}
  </div>
}
export function Table({ name, rows, columns, action, compact = false, avatar, server, menu, toolbar, remove, filters = [], period, rowButton }: { rowButton?: (row: Entry) => ReactNode; period?: Period; filters?: TableFilter[]; remove?: (row: Entry) => void; toolbar?: ReactNode; name: string; rows: Entry[]; columns: Column[]; compact?: boolean; avatar?: 'clients' | 'suppliers' | 'employees' | 'products'; server?: ServerPaging; menu?: (row: Entry) => { label: string; icon: string; run: () => void; danger?: boolean }[]; action?: (row: Entry) => void }) {
  const [query, setQuery] = useState(server?.query ?? '')
  const [filter, setFilter] = useState(server?.filter ?? '')
  const [sort, setSort] = useState<{ key: string; reverse: boolean }>()
  const [extra, setExtra] = useState<Record<string, string>>({}) // the values of the extra filters that work on the rows of this page
  const [pick, setPick] = useState<Record<string, string>>({}) // product group -> the colour shown
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(8)
  const acts = !!(action || remove || rowButton)
  const filterKey = columns.find((c) => c.type === 'badge')?.key ?? columns[1]?.key
  const choices = server?.choices ?? [...new Set(rows.map((r) => String(r[filterKey] ?? '')).filter(Boolean))]
  const inExtra = (r: Entry) => filters.every((f) => f.onChange || !extra[f.key] || String(r[f.key] ?? '') === extra[f.key])
  const matches = server ? [...rows] : rows.filter((r) => (!filter || r[filterKey] === filter) && inExtra(r) && columns.some((c) => String(r[c.key] ?? '').toLowerCase().includes(query.trim().toLowerCase())))
  if (sort) matches.sort((a, b) => (typeof a[sort.key] === 'number' && typeof b[sort.key] === 'number' ? Number(a[sort.key]) - Number(b[sort.key]) : String(a[sort.key] ?? '').localeCompare(String(b[sort.key] ?? ''))) * (sort.reverse ? -1 : 1))
  const count = server ? server.total : matches.length
  const panel: PanelItem[] = [
    ...(choices.length ? [{ label: 'Status', value: filter, options: choices.map((o) => [o, o] as [string, string]), set: (v: string) => { setFilter(v); setPage(1); server?.onFilter(v) } }] : []),
    ...filters.map((f) => ({ label: f.label, value: f.onChange ? f.value ?? '' : extra[f.key] ?? '', kind: f.kind, options: f.options ?? [...new Set(rows.map((r) => String(r[f.key] ?? '')).filter(Boolean))].sort().map((o) => [o, o] as [string, string]), set: (v: string) => { if (f.onChange) f.onChange(v); else { setExtra((x) => ({ ...x, [f.key]: v })); setPage(1) } } })),
  ].filter((f: PanelItem) => f.kind === 'number' || f.options.length > 0 || f.value)
  const activeFilters = panel.filter((f) => f.value).length
  const pageSize = server ? server.size : size
  const pages = Math.max(1, Math.ceil(count / pageSize))
  const active = Math.min(server ? server.page : page, pages)
  return <section className={`min-w-0 ${compact ? '' : card} ${server?.loading ? 'opacity-70' : ''}`} aria-label={name} aria-busy={server?.loading}>
    {!compact && <div className="flex flex-wrap items-center gap-2 border-b border-erp-line p-3.5">
      <label className="relative min-w-0 grow basis-48"><Icon name="search" className="absolute top-3.5 start-3 size-4 text-erp-muted"/><input aria-label={`Search ${name}`} placeholder={`Search ${name.toLowerCase()}…`} className={`${control} ps-9`} value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); server?.onQuery(e.target.value) }}/></label>
      {(panel.length > 0 || period) && <FilterMenu filters={panel} count={activeFilters} period={period} clear={() => { panel.forEach((f) => f.set('')); setExtra({}) }}/>}
      {toolbar}
    </div>}
    <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={`${name} table`}>
      <table className="w-full text-start text-sm">
        <thead className="bg-erp-bg/60 text-erp-muted"><tr>{columns.map((c) => <th key={c.key} scope="col" aria-sort={sort?.key === c.key ? sort.reverse ? 'descending' : 'ascending' : undefined} className="whitespace-nowrap px-4 font-medium"><button type="button" className="flex min-h-11 items-center gap-1 text-start hover:text-erp-primary" onClick={() => { setSort({ key: c.key, reverse: sort?.key === c.key ? !sort.reverse : false }); setPage(1) }}>{c.label}{sort?.key === c.key && <Icon name="down" className={`size-3.5 ${sort.reverse ? '' : 'rotate-180'}`}/>}</button></th>)}{acts && <th scope="col" className="px-3"><span className="sr-only">Actions</span></th>}</tr></thead>
        <tbody>{server?.skeleton ? Array.from({ length: 8 }, (_, i) => <tr key={i} className="border-t border-erp-line" aria-hidden="true">{columns.map((c, j) => <td key={c.key} className="px-4 py-3.5">{avatar && c.key === 'name' ? <span className="flex items-center gap-2.5"><Bone className="size-8 shrink-0 rounded-full"/><Bone className="h-4 w-28"/></span> : <Bone className={`h-4 ${j === 0 ? 'w-16' : c.type === 'badge' ? 'w-16 rounded-full' : j % 3 === 0 ? 'w-24' : 'w-32'}`}/>}</td>)}{acts && <td className="px-2"><Bone className="mx-auto size-6"/></td>}</tr>) : (compact || server ? matches : matches.slice((active - 1) * pageSize, active * pageSize)).map((base) => { const r = pickVariant(base, pick[base.id]); return <tr key={base.id} className="border-t border-erp-line hover:bg-erp-bg/50">
          {columns.map((c, i) => <td key={c.key} className={`px-4 py-2.5 ${c.type || i === 0 ? 'whitespace-nowrap' : ''} ${i === 0 ? 'font-semibold text-erp-primary' : ''}`}>
            {avatar && c.key === 'name' ? <span className="flex items-center gap-2.5">{avatar === 'clients' ? <Initials name={r.name} className="size-8 text-xs"/> : (avatar === 'products' ? <ProductPicture src={personPicture(r, avatar)} className="size-8 !rounded-lg"/> : <img src={personPicture(r, avatar)} alt="" className="size-8 shrink-0 rounded-full object-cover"/>)}{none(r[c.key])}</span> : c.type === 'color' && variantsOf(r).length > 1 ? <span className="inline-flex items-center gap-2"><span role="group" aria-label="Colours" className="inline-flex items-center gap-1.5">{variantsOf(r).map((v) => <button key={v.id} type="button" title={v.color} aria-label={`Colour ${v.color}`} aria-pressed={v.id === r.id} onClick={() => setPick((x) => ({ ...x, [base.id]: v.id }))} className={`size-4 rounded-full border border-black/15 ${v.id === r.id ? 'ring-2 ring-erp-primary ring-offset-2' : 'hover:scale-110'}`} style={{ background: v.colorHex || '#9AA0A6' }}/>)}</span>{String(r.color).startsWith('#') ? null : String(r.color)}</span> : c.type === 'color' ? (r.color ? <span className="inline-flex items-center gap-2"><i className="size-4 shrink-0 rounded-full border border-black/15" style={{ background: String(r.colorHex || '#9AA0A6') }}/>{String(r.color).startsWith('#') ? null : String(r.color)}</span> : <span className="text-erp-muted">No colour</span>) : c.type === 'badge' ? <Badge value={String(none(r[c.key]))}/> : c.type === 'cash' ? cash(Number(r[c.key]) || 0) : c.type === 'date' ? pretty(String(r[c.key] ?? '')) : none(r[c.key])}
          </td>)}
          {acts && <td className="whitespace-nowrap px-2">{rowButton?.(r)}{remove && <button type="button" className={`${flat} hover:!text-[#b3261e]`} aria-label={`Delete ${r.id}`} title="Delete" onClick={() => remove(r)}><Icon name="trash"/></button>}{action && (menu && !compact ? <RowMenu items={menu(r)} label={`Actions for ${r.id}`}/> : <button type="button" className={flat} aria-label={`Open ${r.id}`} onClick={() => action(r)}><Icon name={compact ? 'right' : 'more'}/></button>)}</td>}
        </tr> })}
        {!matches.length && !server?.skeleton && <tr><td colSpan={columns.length + (acts ? 1 : 0)} className="px-4 py-10 text-center text-erp-muted">No matching {name.toLowerCase()}.</td></tr>}</tbody>
      </table>
    </div>
    {!compact && <FooterPager>{server?.skeleton ? <PagerSkeleton/> : <Pager total={count} page={active} size={pageSize} onPage={(n) => (server ? server.onPage(n) : setPage(n))} onSize={(n) => { if (server) server.onSize(n); else { setSize(n); setPage(1) } }}/>}</FooterPager>}
  </section>
}

export function Modal({ title, close, children, print = false, wide = false, width, aside, extra }: { title: string; close: () => void; children: ReactNode; print?: boolean; wide?: boolean; width?: string; aside?: ReactNode; extra?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  // with an aside: two separate boxes on the blurred page: the form in a white modal and, free-standing beside it, the live preview on a dark box
  if (aside) return <dialog ref={ref} onCancel={close} aria-labelledby="erp-modal-title" className="erp-print m-auto max-h-[94dvh] w-[min(96vw,80rem)] overflow-y-auto border-0 bg-transparent p-0 text-erp-text shadow-none outline-none backdrop:bg-[#141414]/40 backdrop:backdrop-blur-sm lg:overflow-visible">
    <div className="grid gap-4 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] print:block">
      <div className="rounded-xl border border-erp-line bg-white p-5 shadow-xl sm:p-6 lg:max-h-[90dvh] lg:overflow-y-auto print:hidden">
        <div className="mb-6 flex items-center justify-between gap-2 border-b border-erp-line pb-4"><h2 id="erp-modal-title" className="text-xl font-semibold tracking-tight">{title}</h2><button type="button" onClick={close} className={flat} aria-label="Close dialog"><Icon name="close"/></button></div>{children}
      </div>
      <div className="flex min-w-0 flex-col rounded-xl bg-[#1f1f1f] p-5 shadow-xl lg:max-h-[90dvh] lg:overflow-y-auto print:max-h-none print:bg-transparent print:p-0 print:shadow-none">{aside}</div>
    </div>
  </dialog>
  return <dialog ref={ref} onCancel={close} aria-labelledby="erp-modal-title" className={`m-auto max-h-[90dvh] transition-[width] duration-500 ease-in-out ${width ?? (wide ? 'w-[min(96vw,84rem)]' : 'w-[min(94vw,54rem)]')} overflow-y-auto rounded-xl border border-erp-line bg-white p-5 text-erp-text shadow-xl backdrop:bg-[#141414]/30 sm:p-6 ${print ? 'erp-print' : ''}`}>
    <div className={`mb-8 flex items-center justify-between gap-2 border-b border-erp-line pb-4 ${wide ? 'print:hidden' : ''}`}><h2 id="erp-modal-title" className="text-xl font-semibold tracking-tight">{title}</h2><span className="ms-auto flex items-center gap-2">{extra}<button type="button" onClick={close} className={`${flat} print:hidden`} aria-label="Close dialog"><Icon name="close"/></button></span></div>{children}
  </dialog>
}
/** A record's details: a panel that slides in from the side (the page behind stays visible, softly blurred). */
export function Drawer({ close, header, footer, aside, children }: { close: () => void; header: ReactNode; footer?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal(); ref.current?.focus() }, [])
  return <dialog ref={ref} onCancel={close} onClick={(e) => { if (e.target === ref.current) close() }} aria-label="Details" tabIndex={-1} className="erp-drawer outline-none fixed inset-y-0 start-auto end-0 m-0 h-dvh max-h-none w-[min(100vw,48rem)] max-w-none overflow-visible border-0 bg-transparent p-0 text-erp-text sm:my-3 sm:me-3 sm:h-[calc(100dvh-1.5rem)]">
    {aside && <div className="absolute end-full top-0 me-3 hidden xl:block">{aside}</div>}
    <div className="flex h-full flex-col overflow-hidden bg-white shadow-2xl sm:rounded-2xl">
      <div className="flex items-center gap-3 border-b border-erp-line p-5">{header}<button type="button" onClick={close} className="grid size-8 shrink-0 place-items-center rounded-full bg-[#2B2B2B] text-white transition-colors hover:bg-[#1A1A1A]" aria-label="Close details"><Icon name="close" className="size-4"/></button></div>
      <div className="erp-drawer-body min-h-0 grow overflow-y-auto px-6 py-4">{children}</div>
      {footer && <div className="flex flex-wrap items-center gap-2 border-t border-erp-line p-4">{footer}</div>}
    </div>
  </dialog>
}
export function Field({ label, children, required = false }: { label: string; children: ReactNode; required?: boolean }) {
  return <label className="grid min-w-0 gap-1.5 text-sm font-medium"><span>{label}{required && <span className="ms-0.5 text-[#d92d20]" aria-hidden="true">*</span>}</span>{children}</label>
}
export function download(name: string, rows: Entry[], cols: Column[]) {
  const quote = (v: unknown) => { const text = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(text) && typeof v !== 'number' ? `'${text}` : text).replaceAll('"', '""')}"` }
  const blob = new Blob(['\uFEFF', [cols.map((c) => quote(c.label)).join(','), ...rows.map((r) => cols.map((c) => quote(r[c.key])).join(','))].join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a'); link.href = url; link.download = `${name}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 500)
}
