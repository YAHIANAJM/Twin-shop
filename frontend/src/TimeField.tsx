import { useEffect, useRef, useState } from 'react'
import { Icon, control } from './erpUI'

const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const pad = (n: number) => String(n).padStart(2, '0')

/** A time picked in our own panel (hours on the left, minutes on the right) instead of the browser's drop-down.
 *  The value is "HH:MM" (or "" when empty) and travels in a hidden input named `name`, so a form reads it like any field. */
export default function TimeField({ name, value, onChange, label, placeholder = '--:--', startHour = '08' }: { name?: string; value: string; onChange: (v: string) => void; label: string; placeholder?: string; startHour?: string }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const [h, m] = value ? value.split(':') : ['', '']
  const minutes = Array.from({ length: 12 }, (_, i) => pad(i * 5))
  if (m && !minutes.includes(m)) { minutes.push(m); minutes.sort() }

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setOpen(false) } }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc, true)
    // each list scrolls to the chosen value (or, while nothing is chosen, to the start of the work day), without moving the page behind
    box.current?.querySelectorAll<HTMLElement>('[role="group"]').forEach((list) => {
      const target = list.querySelector<HTMLElement>('[aria-pressed="true"]') ?? (list.getAttribute('aria-label') === 'Hour' ? [...list.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === startHour) : undefined)
      if (target) list.scrollTop = target.offsetTop - list.clientHeight / 2 + target.clientHeight / 2
    })
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc, true) }
  }, [open])

  const column = (items: string[], current: string, pick: (v: string) => void, title: string) => <div role="group" aria-label={title} className="relative grid max-h-48 content-start gap-1 overflow-y-auto p-1.5 [scrollbar-width:thin]">
    {items.map((v) => <button key={v} type="button" aria-pressed={v === current} onClick={() => pick(v)} className={`min-h-8 rounded-lg px-3 text-sm font-medium tabular-nums transition-colors ${v === current ? 'bg-erp-action text-erp-on-action' : 'text-erp-text hover:bg-erp-bg'}`}>{v}</button>)}
  </div>

  return <div ref={box} className="relative">
    {name && <input type="hidden" name={name} value={value} />}
    <button type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={`${control} flex items-center justify-between gap-2 text-start ${open ? '!border-black' : ''}`}>
      <span className={`tabular-nums ${value ? '' : 'text-erp-muted'}`}>{value || placeholder}</span>
      <Icon name="clock" className="size-4 shrink-0 text-erp-muted" />
    </button>
    {open && <div role="dialog" aria-label={label} className="absolute start-0 top-full z-30 mt-1.5 w-full min-w-44 rounded-xl border border-black bg-white p-1.5 shadow-xl">
      <div className="grid grid-cols-2 divide-x divide-erp-line">
        {column(hours, h, (v) => onChange(`${v}:${m || '00'}`), 'Hour')}
        {column(minutes, m, (v) => { onChange(`${h || '08'}:${v}`); setOpen(false) }, 'Minutes')}
      </div>
      <div className="mt-1.5 flex justify-between gap-2 border-t border-erp-line px-1 pt-1.5">
        <button type="button" onClick={() => { onChange(''); setOpen(false) }} className="min-h-8 rounded-lg px-2.5 text-sm font-medium text-erp-muted hover:bg-erp-bg">Clear</button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-8 rounded-lg bg-[#2B2B2B] px-3 text-sm font-medium text-white">Done</button>
      </div>
    </div>}
  </div>
}
