import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError } from './auth/AuthContext'
import { cash, pretty, round, type Entry } from './erpData'
import { Badge, Field, FooterPager, Icon, Modal, Pager, button, control, primary } from './erpUI'
import { usePaged } from './peopleApi'
import { receiving, sending } from './Workshops'
import { fetchWorkshop, listJobs, updateWorkshop, type WorkshopInfo, type WorkshopStats } from './workshopsApi'

const pcs = (n: number) => `${new Intl.NumberFormat('en-US').format(n)} pcs`

/** The numbers of one page, side by side. */
export function StatStrip({ stats }: { stats: [string, ReactNode, string][] }) {
  return <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">{stats.map(([label, value, icon]) => <div key={label} className="flex min-w-0 items-center gap-3 rounded-2xl border border-erp-line bg-white px-4 py-3.5">
    <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#f2f1ef] text-erp-text"><Icon name={icon} className="size-5" /></span>
    <div className="min-w-0"><dt className="truncate text-sm text-erp-muted">{label}</dt><dd className="truncate text-xl font-bold tracking-tight">{value}</dd></div>
  </div>)}</dl>
}

/** Change what we know about a workshop: its name, its number and its address (the number and the address are optional). */
function InfoModal({ info, close, saved }: { info: WorkshopInfo; close: () => void; saved: (w: WorkshopInfo) => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    const v = (n: string) => String(f.get(n) ?? '').trim()
    if (!v('name')) return setError('Write the name of the workshop.')
    setBusy(true); setError('')
    try { saved(await updateWorkshop(info.code, { name: v('name'), number: v('number'), address: v('address'), version: info.version })) }
    catch (e) { setError(e instanceof ApiError ? e.message : 'Could not save. Check your connection and try again.'); setBusy(false) }
  }
  return <Modal title="Edit workshop" close={close} width="w-[min(94vw,30rem)]">
    <form onSubmit={submit} className="grid gap-3.5">
      <Field label="Workshop name" required><input name="name" className={control} defaultValue={info.name} required maxLength={80} autoFocus/></Field>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Workshop number (N°)"><input name="number" className={control} defaultValue={info.number} maxLength={20} placeholder="Optional"/></Field>
        <Field label="Address"><input name="address" className={control} defaultValue={info.address} maxLength={160} placeholder="Optional"/></Field>
      </div>
      {error && <p role="alert" className="text-sm font-medium text-[#b3261e]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={close} className={button}>Cancel</button><button type="submit" disabled={busy} className={primary}><Icon name="check"/>{busy ? 'Saving…' : 'Save workshop'}</button></div>
    </form>
  </Modal>
}

/** One workshop as a page of its own: its picture and details on top, its numbers, then its work, one page at a time (everything comes from the database). `tick` changes when work was added or changed elsewhere. */
export default function WorkshopPage({ code, tick, back, assign, editWork, removeWork, markDone, pay, history, changed, canEdit }: { code: string; tick: number; back: () => void; assign: (info: { partner: string; workshopNo: string; address: string }) => void; editWork: (row: Entry) => void; removeWork: (row: Entry) => void; markDone: (row: Entry) => void; pay: (row: Entry) => void; history: (row: Entry) => void; changed: (info: WorkshopInfo) => void; canEdit: boolean }) {
  const [tab, setTab] = useState('')
  const [editing, setEditing] = useState(false)
  const [data, setData] = useState<{ workshop: WorkshopInfo; stats: WorkshopStats } | null>(null)
  const [failed, setFailed] = useState('')
  useEffect(() => {
    let live = true
    fetchWorkshop(code).then((d) => { if (live) { setData(d); setFailed('') } }).catch((e: Error) => { if (live) setFailed(e.message) })
    return () => { live = false }
  }, [code, tick])
  const jobs = usePaged<Entry>((p) => listJobs({ ...p, workshop: code, type: tab }), true, () => {}, `${code}|${tab}|${tick}`)
  const backLink = <button type="button" onClick={back} className="inline-flex w-fit items-center gap-2 rounded-lg px-1 py-1 text-sm font-semibold text-erp-text hover:underline"><Icon name="left" className="size-4"/>Back to workshops</button>
  if (failed) return <div className="grid gap-4">{backLink}<p role="alert" className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">{failed}</p></div>
  if (!data) return <div className="grid gap-4">{backLink}<p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">Loading…</p></div>
  const { workshop: w, stats: st } = data
  const info = { partner: w.name, workshopNo: w.number, address: w.address }
  const kinds = [st.sending > 0 && 'Sending out', st.receiving > 0 && 'Taking in'].filter(Boolean).join(' & ')
  const tabs: [string, string][] = [['', `All work (${st.jobs})`], [sending, `Sending out (${st.sending})`], [receiving, `Taking in (${st.receiving})`]]
  return <div className="grid gap-4">
    {backLink}
    <section className="grid gap-5 rounded-2xl border border-erp-line bg-white p-4 sm:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-[#f7f6f4] p-2 sm:aspect-auto sm:min-h-52">
        <img src={`${import.meta.env.BASE_URL}workshop-card.png`} alt="" draggable={false} className="size-full select-none object-contain" onError={(e) => { e.currentTarget.hidden = true }}/>
        {w.number && <span className="absolute start-2.5 top-2.5 rounded-md border-[1.5px] border-[#2b2b2b] bg-white px-1.5 py-0.5 text-[11px] font-bold leading-4">N° {w.number}</span>}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">{w.number && <span className="rounded-md bg-[#f2f1ef] px-2.5 py-1 text-sm font-semibold">N° {w.number}</span>}<span className="rounded-md bg-[#f2f1ef] px-2.5 py-1 text-sm font-semibold text-erp-muted">{w.code}</span><Badge value={st.open ? 'In progress' : 'Done'} /></div>
        <h1 className="truncate text-3xl font-bold tracking-[-0.03em]">{w.name}</h1>
        <p className="text-sm text-erp-muted">{[st.works.slice(0, 4).join(', ') + (st.works.length > 4 ? '…' : ''), kinds].filter((x) => x.trim()).join(' · ')}</p>
        {w.address && <p className="flex items-center gap-2 text-sm"><Icon name="pin" className="size-4 text-erp-muted"/>{w.address}</p>}
        {canEdit && <div className="mt-auto flex flex-wrap gap-2 pt-3"><button type="button" className={button} onClick={() => setEditing(true)}><Icon name="edit" className="size-4"/>Edit Workshop</button><button type="button" className={primary} onClick={() => assign(info)}><Icon name="plus" className="size-4"/>Assign New Work</button></div>}
      </div>
    </section>
    <StatStrip stats={[['Total work', st.jobs, 'list'], ['In progress', st.open, 'clock'], ['Completed', st.done, 'check'], ['Pending pieces', pcs(st.pendingPieces), 'box'], ['Total value', cash(round(st.totalValue)), 'wallet']]} />
    <div role="tablist" aria-label="Work" className="flex flex-wrap gap-1 border-b border-erp-line">{tabs.map(([v, label]) => <button key={label} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)} className={`-mb-px min-h-11 border-b-2 px-3 text-sm font-semibold ${tab === v ? 'border-erp-action text-erp-text' : 'border-transparent text-erp-muted hover:text-erp-text'}`}>{label}</button>)}</div>
    <section className="rounded-xl bg-[#f7f7f6] px-4 py-3.5"><h2 className="text-base font-semibold">Workshop information</h2><p className="mt-1 text-sm text-erp-muted">{[`We still owe ${cash(round(st.owe))}`, `Still to collect ${cash(round(st.collect))}`, w.address ? '' : 'No address saved'].filter(Boolean).join(' · ')}</p></section>
    <h2 className="text-xl font-bold tracking-tight">Work</h2>
    <div aria-busy={jobs.loading} className={`overflow-x-auto rounded-2xl border border-erp-line bg-white ${jobs.loading ? 'opacity-80' : ''}`}>
      <table className="w-full min-w-[64rem] border-collapse text-sm">
        <thead><tr className="bg-[#fafafa] text-start text-erp-muted">{['Work ID', 'Work', 'Direction', 'Pieces', 'Price / piece', 'Total', 'Date', 'Status', 'Payment', ''].map((h, i) => <th key={i} scope="col" className="px-4 py-3 text-start font-medium">{h}</th>)}</tr></thead>
        <tbody>{jobs.items.map((j) => <tr key={String(j.id)} className="border-t border-erp-line">
          <td className="px-4 py-3 font-semibold text-erp-primary">{String(j.id)}</td>
          <td className="px-4 py-3">{String(j.work)}</td>
          <td className="px-4 py-3 whitespace-nowrap">{j.direction === sending ? 'Sending out' : 'Taking in'}</td>
          <td className="px-4 py-3">{new Intl.NumberFormat('en-US').format(Number(j.qty) || 0)}</td>
          <td className="px-4 py-3 whitespace-nowrap">{cash(Number(j.price) || 0)}</td>
          <td className="px-4 py-3 whitespace-nowrap font-medium">{cash(Number(j.total) || 0)}</td>
          <td className="px-4 py-3 whitespace-nowrap">{pretty(String(j.date ?? ''))}</td>
          <td className="px-4 py-3"><Badge value={String(j.status)} /></td>
          <td className="px-4 py-3"><button type="button" className="rounded-full outline-offset-2 hover:opacity-80" title="Payments" aria-label={`Payments of ${String(j.id)}`} onClick={() => history(j)}><Badge value={String(j.payment)} /></button></td>
          <td className="px-4 py-3 text-end">{canEdit && <span className="inline-flex items-center gap-1.5">
            {j.status !== 'Done' && <button type="button" className={`${button} !min-h-9`} onClick={() => markDone(j)}><Icon name="check" className="size-3.5"/>Done</button>}
            {Number(j.balance) > 0 && <button type="button" className={`${button} !min-h-9`} onClick={() => pay(j)}><Icon name="wallet" className="size-3.5"/>Register payment</button>}
            <button type="button" className={`${button} !min-h-9 !px-2.5`} aria-label={`Edit ${String(j.id)}`} title="Edit" onClick={() => editWork(j)}><Icon name="edit" className="size-3.5"/></button>
            </span>}</td>
        </tr>)}</tbody>
      </table>
      {!jobs.items.length && <p className="px-4 py-8 text-center text-sm text-erp-muted">{jobs.loading ? 'Loading…' : 'No work here.'}</p>}
    </div>
    <FooterPager><Pager total={jobs.total} page={jobs.page} size={jobs.size} onPage={jobs.onPage} onSize={jobs.onSize} /></FooterPager>
    {editing && <InfoModal info={w} close={() => setEditing(false)} saved={(v) => { setEditing(false); setData({ workshop: v, stats: st }); changed(v) }} />}
  </div>
}
