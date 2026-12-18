import { useMemo, useState } from 'react'
import { createAvatar } from '@dicebear/core'
import * as notionists from '@dicebear/notionists'
import { Badge, Icon, control } from './erpUI'
import { cash, type Entry } from './erpData'

// Cards for Clients, Suppliers and Employees (the list is the normal Table). The picture is drawn on the device by the
// DiceBear library from the person's name, so nobody has to upload one and the same person always gets the same face.
export type PeopleKind = 'clients' | 'suppliers' | 'employees'

const faces = new Map<string, string>()
export function avatarFor(seed: string) {
  let uri = faces.get(seed)
  if (!uri) { uri = createAvatar(notionists, { seed, backgroundColor: ['e8e8e8', 'e3e3e3', 'd9d9d9'], radius: 50 }).toDataUri(); faces.set(seed, uri) }
  return uri
}

const stats = (kind: PeopleKind, r: Entry): [string, string][] => kind === 'clients'
  ? [['Deliveries', String(r.count ?? 0)], ['Outstanding', cash(Number(r.balance) || 0)], ['Status', String(r.status ?? '—')]]
  : kind === 'suppliers'
    ? [['Purchases', cash(Number(r.purchases) || 0)], ['Outstanding', cash(Number(r.balance) || 0)], ['Status', String(r.status ?? '—')]]
    : [['Per day', cash(Number(r.rate) || 0)], ['Per week', cash(Number(r.weekly) || 0)], ['Status', String(r.status ?? '—')]]

const subtitle = (kind: PeopleKind, r: Entry) => kind === 'employees'
  ? [r.position, r.department].filter(Boolean).join(' · ') + (r.cin ? `\nCIN ${r.cin}` : '')
  : [r.contact, r.phone].filter(Boolean).join(' · ')

function Card({ kind, r, open }: { kind: PeopleKind; r: Entry; open: (id: string) => void }) {
  const name = String(r.name ?? r.id)
  const line = subtitle(kind, r)
  const act = 'grid min-h-11 flex-1 place-items-center text-erp-muted transition-colors hover:bg-white hover:text-erp-text focus-visible:outline-offset-[-4px]'
  return <article aria-label={name} className="relative isolate grid w-full grid-rows-[96px_auto_auto_44px] overflow-hidden rounded-[28px] border border-white/70 bg-[#fafafa] shadow-[0_30px_38px_-17px_#00000020,0_8px_16px_-10px_#00000014] ring-1 ring-black/[.04]">
    <div className="mx-[5px] mt-[5px] overflow-hidden rounded-[23px] bg-[radial-gradient(ellipse_at_47%_40%,#f7f8f7_0%,#dcdcdc_45%,#b9b9b9_95%)]">
      <img src={`${import.meta.env.BASE_URL}cloud-cover.webp`} alt="" className="size-full object-cover grayscale" width="407" height="209" onError={(e) => { e.currentTarget.hidden = true }}/>
    </div>
    <div className="relative z-10 -mt-11 flex flex-col items-center px-4 text-center">
      <img src={avatarFor(String(r.contact || name))} alt="" width="88" height="88" className="size-[88px] rounded-full border-[3px] border-[#fcfcfc] bg-[#e3e3e3] object-cover shadow-sm"/>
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
      {r.email ? <a className={act} href={`mailto:${r.email}`} aria-label={`Email ${name}`} title="Email"><Icon name="mail" className="size-4"/></a> : null}
      <button type="button" className={act} onClick={() => open(r.id)} aria-label={`Open ${r.id}`} title="Open"><Icon name="right" className="size-4"/></button>
    </div>
  </article>
}

export default function PeopleCards({ kind, name, rows, open }: { kind: PeopleKind; name: string; rows: Entry[]; open: (id: string) => void }) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => { const q = query.trim().toLowerCase(); return q ? rows.filter((r) => Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q))) : rows }, [rows, query])
  return <section aria-label={name} className="grid gap-4">
    <label className="relative max-w-64"><Icon name="search" className="absolute top-3 start-3 size-4 text-erp-muted"/><input aria-label={`Search ${name}`} placeholder={`Search ${name.toLowerCase()}…`} className={`${control} ps-9`} value={query} onChange={(e) => setQuery(e.target.value)}/></label>
    {shown.length ? <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-x-5 gap-y-6">{shown.map((r) => <Card key={r.id} kind={kind} r={r} open={open}/>)}</div>
      : <p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">No matching {name.toLowerCase()}.</p>}
  </section>
}
