import { avatarFor } from './avatar'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cash, pretty, type Entry } from './erpData'

const icons: Record<string, ReactNode> = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/></>,
  users: <><circle cx="9" cy="7.5" r="3.1"/><path d="M2.5 20v-2a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4v2m1-6a4 4 0 0 1 5 4v2M16 4.6a3.1 3.1 0 0 1 0 6"/></>,
  truck: <><path d="M2.5 5.5h12V17H8m6.5-8H18l3.5 4v4h-2m-5 0h1"/><circle cx="6" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/></>,
  box: <><path d="m12 2.5 9 5v9l-9 5-9-5v-9Zm-9 5 9 5 9-5m-9 5v9M7.5 5l9 5"/></>,
  doc: <><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/></>,
  phone: <path d="M5 3.5h3.5l1.8 4.5-2.2 1.4a11 11 0 0 0 5.5 5.5l1.4-2.2 4.5 1.8V18a2.5 2.5 0 0 1-2.5 2.5A15.5 15.5 0 0 1 2.5 6 2.5 2.5 0 0 1 5 3.5Z"/>,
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
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  shield: <><path d="m12 3 8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6Zm-3 9 2 2 4-4"/></>,
  gear: <><path d="m9 3-.5 2.4-2 1.1-2.3-.7L2.6 9l1.8 1.7v2.6L2.6 15l1.6 3.2 2.3-.7 2 1.1L9 21h5l.5-2.4 2-1.1 2.3.7 1.6-3.2-1.8-1.7v-2.6L20.4 9l-1.6-3.2-2.3.7-2-1.1L14 3Z"/><circle cx="11.5" cy="12" r="3"/></>,
  search: <><circle cx="10.5" cy="10.5" r="5.7"/><path d="m15 15 4.5 4.5"/></>,
  bell: <><path d="M4 17h16l-2-3V9a6 6 0 0 0-12 0v5Zm6 3h4"/></>,
  down: <path d="m6 9 6 6 6-6"/>, right: <path d="m9 6 6 6-6 6"/>, left: <path d="m15 6-6 6 6 6"/>,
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
  const mirror = ['left', 'right', 'arrow', 'upRight'].includes(name) ? 'rtl:-scale-x-100' : ''
  return <svg aria-hidden="true" className={`shrink-0 ${mirror} ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{icons[name] ?? icons.doc}</svg>
}
export const button = 'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-erp-line bg-white px-3.5 text-sm font-medium text-erp-text shadow-[0_1px_1px_rgba(0,0,0,.03)] transition-colors hover:bg-erp-bg sm:min-h-9'
export const primary = 'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-erp-primary px-3.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1A1A1A] sm:min-h-9'
export const control = 'min-h-10 w-full min-w-0 rounded-lg border border-erp-line bg-white px-3 py-1.5 text-sm text-erp-text transition-colors focus:border-erp-primary focus:outline-none sm:min-h-9'
export const flat = 'grid size-11 shrink-0 place-items-center rounded-lg text-erp-muted hover:bg-erp-bg'
export const card = 'rounded-2xl border border-erp-line bg-white'
export function Badge({ value }: { value: string }) {
  const color = /^(Paid|Active|Confirmed|Delivered|Approved|Present|In stock|Locked)$/.test(value) ? 'bg-[#e7f2ed] text-[#21604d]' : /Overdue|Absent|Low stock/.test(value) ? 'bg-[#fcebed] text-[#9b3545]' : /Partially|Late|Unpaid|Pending|On the way/.test(value) ? 'bg-[#fff2de] text-[#794b13]' : 'bg-[#edf0f5] text-[#45556e]'
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${color}`}><span className="size-1.5 rounded-full bg-current"/>{value}</span>
}

export type Column = { key: string; label: string; type?: 'cash' | 'date' | 'badge' }
export function Table({ name, rows, columns, action, compact = false, avatar = false }: { name: string; rows: Entry[]; columns: Column[]; compact?: boolean; avatar?: boolean; action?: (row: Entry) => void }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState<{ key: string; reverse: boolean }>()
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(8)
  const filterKey = columns.find((c) => c.type === 'badge')?.key ?? columns[1]?.key
  const choices = [...new Set(rows.map((r) => String(r[filterKey] ?? '')).filter(Boolean))]
  const matches = rows.filter((r) => (!filter || r[filterKey] === filter) && columns.some((c) => String(r[c.key] ?? '').toLowerCase().includes(query.trim().toLowerCase())))
  if (sort) matches.sort((a, b) => (typeof a[sort.key] === 'number' && typeof b[sort.key] === 'number' ? Number(a[sort.key]) - Number(b[sort.key]) : String(a[sort.key] ?? '').localeCompare(String(b[sort.key] ?? ''))) * (sort.reverse ? -1 : 1))
  const pages = Math.max(1, Math.ceil(matches.length / size))
  const active = Math.min(page, pages)
  return <section className={`min-w-0 ${compact ? '' : card}`} aria-label={name}>
    {!compact && <div className="flex flex-wrap items-center gap-2 border-b border-erp-line p-3.5">
      <label className="relative min-w-0 grow sm:max-w-64"><Icon name="search" className="absolute top-3.5 start-3 size-4 text-erp-muted"/><input aria-label={`Search ${name}`} placeholder={`Search ${name.toLowerCase()}…`} className={`${control} ps-9`} value={query} onChange={(e) => { setQuery(e.target.value); setPage(1) }}/></label>
      {choices.length > 0 && <select aria-label={`Filter ${name}`} className={`${control} w-auto max-w-full`} value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1) }}><option value="">All {columns.find((c) => c.key === filterKey)?.label.toLowerCase()}</option>{choices.map((option) => <option key={option}>{option}</option>)}</select>}
    </div>}
    <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={`${name} table`}>
      <table className="w-full text-start text-sm">
        <thead className="bg-erp-bg/60 text-erp-muted"><tr>{columns.map((c) => <th key={c.key} scope="col" aria-sort={sort?.key === c.key ? sort.reverse ? 'descending' : 'ascending' : undefined} className="whitespace-nowrap px-4 font-medium"><button type="button" className="flex min-h-11 items-center gap-1 text-start hover:text-erp-primary" onClick={() => { setSort({ key: c.key, reverse: sort?.key === c.key ? !sort.reverse : false }); setPage(1) }}>{c.label}{sort?.key === c.key && <Icon name="down" className={`size-3.5 ${sort.reverse ? '' : 'rotate-180'}`}/>}</button></th>)}{action && <th scope="col" className="px-3"><span className="sr-only">Actions</span></th>}</tr></thead>
        <tbody>{(compact ? matches : matches.slice((active - 1) * size, active * size)).map((r) => <tr key={r.id} className="border-t border-erp-line hover:bg-erp-bg/50">
          {columns.map((c, i) => <td key={c.key} className={`px-4 py-2.5 ${c.type || i === 0 ? 'whitespace-nowrap' : ''} ${i === 0 ? 'font-semibold text-erp-primary' : ''}`}>
            {avatar && c.key === 'name' ? <span className="flex items-center gap-2.5"><img src={avatarFor(String(r.contact || r.name || r.id))} alt="" className="size-8 shrink-0 rounded-full"/>{r[c.key] ?? '—'}</span> : c.type === 'badge' ? <Badge value={String(r[c.key] ?? '—')}/> : c.type === 'cash' ? cash(Number(r[c.key]) || 0) : c.type === 'date' ? pretty(String(r[c.key] ?? '')) : r[c.key] ?? '—'}
          </td>)}
          {action && <td className="px-2"><button type="button" className={flat} aria-label={`Open ${r.id}`} onClick={() => action(r)}><Icon name={compact ? 'right' : 'more'}/></button></td>}
        </tr>)}
        {!matches.length && <tr><td colSpan={columns.length + (action ? 1 : 0)} className="px-4 py-10 text-center text-erp-muted">No matching {name.toLowerCase()}.</td></tr>}</tbody>
      </table>
    </div>
    {!compact && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-erp-line px-3.5 py-2 text-sm text-erp-muted"><span>{matches.length} {matches.length === 1 ? 'record' : 'records'}</span><div className="flex items-center gap-1"><select aria-label="Rows per page" className={`${control} w-auto`} value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(1) }}>{[8, 15, 25].map((n) => <option key={n} value={n}>{n} / page</option>)}</select><button type="button" className={flat} aria-label="Previous page" disabled={active === 1} onClick={() => setPage(active - 1)}><Icon name="left"/></button><span className="whitespace-nowrap" dir="ltr">{active} / {pages}</span><button type="button" className={flat} aria-label="Next page" disabled={active === pages} onClick={() => setPage(active + 1)}><Icon name="right"/></button></div></div>}
  </section>
}

export function Modal({ title, close, children, print = false }: { title: string; close: () => void; children: ReactNode; print?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} onCancel={close} aria-labelledby="erp-modal-title" className={`m-auto max-h-[90dvh] w-[min(94vw,54rem)] overflow-y-auto rounded-xl border border-erp-line bg-white p-5 text-erp-text shadow-xl backdrop:bg-[#141414]/30 sm:p-6 ${print ? 'erp-print' : ''}`}>
    <div className="mb-4 flex items-center justify-between gap-2"><h2 id="erp-modal-title" className="text-xl font-semibold tracking-tight">{title}</h2><button type="button" onClick={close} className={`${flat} print:hidden`} aria-label="Close dialog"><Icon name="close"/></button></div>{children}
  </dialog>
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-sm font-medium">{label}{children}</label>
}
export function download(name: string, rows: Entry[], cols: Column[]) {
  const quote = (v: unknown) => { const text = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(text) && typeof v !== 'number' ? `'${text}` : text).replaceAll('"', '""')}"` }
  const blob = new Blob(['\uFEFF', [cols.map((c) => quote(c.label)).join(','), ...rows.map((r) => cols.map((c) => quote(r[c.key])).join(','))].join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a'); link.href = url; link.download = `${name}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 500)
}
