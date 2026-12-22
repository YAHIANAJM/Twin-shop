import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, button, type Column } from './erpUI'
import { exportRows, type ExportFormat } from './exporters'
import type { Entry } from './erpData'

/** The page title row (big title on the left, the same action buttons on the right) and the toolbar under it. */
export const dark = 'inline-flex min-h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-erp-action px-3.5 text-sm font-semibold text-erp-on-action shadow-sm transition-colors hover:bg-erp-action-hover'

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
    <div className="min-w-0"><h1 className="text-[32px] leading-tight font-semibold tracking-[-0.045em] sm:text-[40px]">{title}</h1>{description && <p className="mt-1 text-sm text-erp-muted">{description}</p>}</div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
}

/** The second header: filters on one side, export on the other. */
export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-2 border-b border-erp-line pb-3">{children}</div>
}

const formats: [ExportFormat, string, string][] = [['pdf', 'PDF document', 'print'], ['excel', 'Excel spreadsheet', 'chart'], ['word', 'Word document', 'doc'], ['csv', 'CSV file', 'download']]

/** Export dropdown: PDF / Excel / Word / CSV of whatever rows the page shows. */
export function ExportMenu({ name, rows, columns, disabled }: { name: string; rows: Entry[]; columns: Column[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  return <div className="relative" ref={box}>
    <button type="button" className={`${button} min-h-9`} aria-haspopup="menu" aria-expanded={open} disabled={disabled} onClick={() => setOpen(!open)}><Icon name="download" className="size-4"/>Export<Icon name="down" className="size-3.5"/></button>
    {open && <div role="menu" className="absolute end-0 top-full z-30 mt-1.5 w-52 overflow-hidden rounded-xl border border-erp-line bg-white p-1 shadow-xl">
      {formats.map(([f, label, icon]) => <button type="button" role="menuitem" key={f} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm hover:bg-erp-bg" onClick={() => { setOpen(false); exportRows(f, name, rows, columns) }}><Icon name={icon} className="size-4 text-erp-muted"/>{label}</button>)}
    </div>}
  </div>
}

/** "Create Invoice" as a dropdown: write a new one, or upload a paper invoice that already exists (scan / photo / PDF). */
export function InvoiceMenu({ onPick, className, label = 'Create Invoice', up = false }: { onPick: (scan: boolean) => void; className: string; label?: string; up?: boolean }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  const items: [boolean, string, string][] = [[false, 'New invoice', 'plus'], [true, 'Scan an old invoice', 'upload']]
  return <div className="relative" ref={box}>
    <button type="button" className={className} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="invoice" className="size-4"/>{label}<Icon name="down" className="size-3.5"/></button>
    {open && <div role="menu" className={`absolute end-0 z-30 w-56 overflow-hidden rounded-xl border border-erp-line bg-white p-1 text-erp-text shadow-xl ${up ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`}>
      {items.map(([scan, text, icon]) => <button type="button" role="menuitem" key={text} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm hover:bg-erp-bg" onClick={() => { setOpen(false); onPick(scan) }}><Icon name={icon} className="size-4 text-erp-muted"/>{text}</button>)}
    </div>}
  </div>
}

/** One button that opens the list of quick actions (add a client, open a delivery, register a payment…). */
export function QuickMenu({ items, className, label = 'Quick actions' }: { items: { label: string; icon: string; run: () => void }[]; className: string; label?: string }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  if (!items.length) return null
  return <div className="relative" ref={box}>
    <button type="button" className={className} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="plus" className="size-4"/>{label}<Icon name="down" className="size-3.5"/></button>
    {open && <div role="menu" className="absolute end-0 top-full z-30 mt-1.5 w-60 overflow-hidden rounded-xl border border-erp-line bg-white p-1 text-erp-text shadow-xl">
      {items.map((i) => <button type="button" role="menuitem" key={i.label} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm hover:bg-erp-bg" onClick={() => { setOpen(false); i.run() }}><Icon name={i.icon} className="size-4 text-erp-muted"/>{i.label}</button>)}
    </div>}
  </div>
}
