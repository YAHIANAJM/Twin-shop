import { useState } from 'react'
import { type Entry } from './erpData'
import { pretty } from './erpData'
import { Drawer, Icon, control } from './erpUI'

const label = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const fields = (log: Entry): [string, string][] => {
  try { return Object.entries(JSON.parse(String(log.data ?? '{}')) as Record<string, string | number>).map(([k, v]) => [label(k), String(v ?? '')]) } catch { return [] }
}

/** Side box of one person: every action he did in the platform, newest first, as a vertical timeline. "Details" shows the date, the time and every field that was written (skipped ones too). */
export default function UserActivity({ name, code, logs, close }: { name: string; code: string; logs: Entry[]; close: () => void }) {
  const [from, setFrom] = useState(''), [to, setTo] = useState(''), [timeFrom, setTimeFrom] = useState(''), [timeTo, setTimeTo] = useState('')
  const filtering = !!(from || to || timeFrom || timeTo)
  // a date / time filter shows every matching action at once (no need to keep loading)
  const mine = logs.filter((l) => String(l.by ?? '').includes(`(${code})`)).filter((l) => {
    const d = String(l.date ?? ''), t = String(l.time ?? '')
    if (from && d < from) return false
    if (to && d > to) return false
    if ((timeFrom || timeTo) && !t) return false
    if (timeFrom && t < timeFrom) return false
    if (timeTo && t > timeTo) return false
    return true
  })
  const [open, setOpen] = useState<string>('')
  const [shown, setShown] = useState(5)
  return <Drawer close={close} header={<div className="min-w-0 grow"><h2 className="truncate text-lg font-semibold">{name}</h2><p className="text-sm text-erp-muted">{code} · {mine.length} {mine.length === 1 ? 'action' : 'actions'}{filtering ? ' · filtered' : ''}</p></div>}>
    <div className="mb-5 grid gap-2 rounded-xl border border-erp-line bg-[#F7F6F4] p-3 sm:grid-cols-2">
      <label className="grid gap-1 text-xs font-medium text-black/70">From date<input type="date" className={control} value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)}/></label>
      <label className="grid gap-1 text-xs font-medium text-black/70">To date<input type="date" className={control} value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)}/></label>
      <label className="grid gap-1 text-xs font-medium text-black/70">From time<input type="time" className={control} value={timeFrom} onChange={(e) => setTimeFrom(e.target.value)}/></label>
      <label className="grid gap-1 text-xs font-medium text-black/70">To time<input type="time" className={control} value={timeTo} onChange={(e) => setTimeTo(e.target.value)}/></label>
      {filtering && <button type="button" className="justify-self-start text-sm font-medium text-black underline sm:col-span-2" onClick={() => { setFrom(''); setTo(''); setTimeFrom(''); setTimeTo(''); setShown(5) }}>Clear the filter</button>}
    </div>
    {!mine.length && <p className="rounded-xl border border-dashed border-erp-line px-3 py-8 text-center text-sm text-erp-muted">{filtering ? 'No action in this date and time.' : 'Nothing done in the platform yet.'}</p>}
    <ol className="grid">
      {mine.slice(0, filtering ? mine.length : shown).map((l, i, all) => {
        const last = i === all.length - 1, rows = fields(l), isOpen = open === l.id
        return <li key={l.id} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3">
          <div className="flex flex-col items-center"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-erp-action text-erp-on-action"><Icon name="check" className="size-4"/></span>{!last && <span className="w-px grow bg-[#c9c9c9]"/>}</div>
          <div className={`min-w-0 ${last ? '' : 'pb-6'}`}>
            <div className="flex items-baseline justify-between gap-3"><strong className="text-[15px] text-black">{l.name}</strong><span className="shrink-0 text-xs font-semibold text-black" dir="ltr">{String(l.time ?? '') || pretty(String(l.date ?? ''))}</span></div>
            {l.detail ? <p className="mt-0.5 text-sm text-black/70">{String(l.detail)}</p> : null}
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : String(l.id))} className="mt-1.5 inline-flex items-center gap-1 text-sm font-medium text-black"><span className="underline underline-offset-2">Details</span><Icon name="down" className={`size-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}/></button>
            {isOpen && <dl className="mt-2 grid gap-1.5 rounded-xl border border-erp-line bg-[#F7F6F4] p-3 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-black/60">Date</dt><dd className="font-medium text-black">{pretty(String(l.date ?? ''))}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-black/60">Time</dt><dd className="font-medium text-black" dir="ltr">{String(l.time ?? '') || 'Not saved'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-black/60">Record</dt><dd className="font-medium text-black">{String(l.id)}</dd></div>
              {rows.length > 0 && <hr className="my-1 border-erp-line"/>}
              {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="shrink-0 text-black/60">{k}</dt><dd className={`min-w-0 break-words text-end ${v === '' ? 'italic text-black/40' : 'font-medium text-black'}`}>{v === '' ? 'Skipped' : v}</dd></div>)}
              {!rows.length && <p className="text-black/50">No field details were saved for this older action.</p>}
            </dl>}
          </div>
        </li>
      })}
    </ol>
    {mine.length > 0 && !filtering && <div className="mt-5 flex items-center justify-between gap-3 border-t border-erp-line pt-3 text-sm text-black/60"><span>{Math.min(shown, mine.length)} / {mine.length}</span>{mine.length > shown && <button type="button" className="rounded-lg border border-erp-line bg-white px-3.5 py-2 font-medium text-black hover:bg-erp-bg" onClick={() => setShown((n) => n + 5)}>Load more</button>}</div>}
  </Drawer>
}
