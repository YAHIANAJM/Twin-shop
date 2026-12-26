import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError } from './auth/AuthContext'
import { cash, day, pretty, round, type Entry } from './erpData'
import { UploadTile } from './erpEditor'
import { readAsDataUrl } from './materialsApi'
import { Badge, Field, FooterPager, Icon, Modal, Pager, button, control, primary, type ServerPaging } from './erpUI'
import { addPayment, createJob, listPayments, openProof, updateJob, workshopSuggestions, type Summary, type WorkPayment } from './workshopsApi'

// Workshops: the work we send to an outside workshop (finition, retouche...) and the work we receive from outside.
// Both are paid per piece: a free quantity and a free price for one piece.
export const sending = 'Sending'
export const receiving = 'Receiving'
const pcs = (n: number) => `${new Intl.NumberFormat('en-US').format(n)} pcs`

/** A picture that falls back to a drawing when the file is not there. */
function Picture({ file, className, fallback }: { file: string; className?: string; fallback: ReactNode }) {
  const [broken, setBroken] = useState(false)
  if (broken) return <>{fallback}</>
  return <img src={`${import.meta.env.BASE_URL}${file}`} alt="" draggable={false} onError={() => setBroken(true)} className={className} />
}
const FactoryDrawing = () => <svg viewBox="0 0 240 150" className="h-full w-full" fill="none" aria-hidden="true">
  <path d="M30 120 120 138 214 104 214 62 124 96 30 72Z" fill="#ECEBE8" stroke="#BDBBB6"/>
  <path d="M30 72 124 96 214 62 150 40 60 48Z" fill="#F7F7F5" stroke="#BDBBB6"/>
  <path d="M150 40 214 62 214 54 156 32Z" fill="#C6FF33" stroke="#9ACB1F"/>
  {[0, 1, 2, 3].map((i) => <path key={i} d={`M${64 + i * 22} ${54 + i * 2} l14 4 -2 6 -14 -4Z`} fill="#fff" stroke="#BDBBB6"/>)}
  {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={140 + i * 14} y={102 - i * 3} width="9" height="12" fill="#2b2b2b" opacity=".8" transform="skewY(-16)"/>)}
</svg>
const BoxDrawing = () => <svg viewBox="0 0 240 150" className="h-full w-full" fill="none" aria-hidden="true">
  <path d="M60 60 120 36 180 60 120 84Z" fill="#fff" stroke="#BDBBB6"/><path d="M60 60v50l60 24V84Z" fill="#ECEBE8" stroke="#BDBBB6"/><path d="M180 60v50l-60 24V84Z" fill="#F7F7F5" stroke="#BDBBB6"/>
  <path d="M90 48 150 72v14" stroke="#9ACB1F" strokeWidth="5"/>
</svg>

/** The box on top of the page: the factory on the left, four numbers on the right (counted by the server over all the work). */
export function WorkshopOverview({ summary }: { summary: Summary | null }) {
  const n = (v: number | undefined, f: (x: number) => string | number) => summary && v != null ? f(v) : '…'
  const tiles: [string, string | number, string, string][] = [
    ['Work in progress', n(summary?.open, (x) => x), 'Not finished yet', 'clock'],
    ['Pieces worked', n(summary?.pieces, pcs), 'Sent and received', 'box'],
    ['We still owe', n(summary?.owe, (x) => cash(round(x))), 'For work sent out', 'minus'],
    ['Still to collect', n(summary?.collect, (x) => cash(round(x))), 'For work received', 'wallet'],
  ]
  return <section aria-label="Workshops overview numbers" className="grid items-center gap-5 rounded-3xl bg-[#f2f1ef] p-5 min-[900px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
    <div className="hidden h-72 min-[900px]:block"><Picture file="workshop-factory.png" fallback={<FactoryDrawing />} className="size-full select-none object-contain" /></div>
    <dl className="grid min-w-0 grid-cols-1 gap-4 min-[560px]:grid-cols-2">{tiles.map(([label, value, caption, icon]) => <div key={label} className="min-w-0 rounded-2xl border border-erp-line bg-white p-5">
      <div className="flex items-start justify-between gap-3"><dt className="min-w-0 truncate text-base font-medium">{label}</dt><span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#f2f1ef] text-erp-text"><Icon name={icon} className="size-[18px]" /></span></div>
      <dd className="mt-3 truncate text-4xl leading-10 font-bold tracking-[-0.03em]">{value}</dd>
      <p className="mt-1 truncate text-base text-erp-muted">{caption}</p>
    </div>)}</dl>
  </section>
}

function Card({ r, open }: { r: Entry; open: () => void }) {
  const out = r.direction === sending
  return <article aria-label={String(r.work)} className="grid min-w-0 overflow-hidden rounded-2xl border border-erp-line bg-white">
    <div className="relative grid aspect-[5/4] place-items-center bg-[#f7f6f4] px-1.5 pb-2 pt-5">
      <Picture file="workshop-card.png" fallback={<BoxDrawing />} className="size-full select-none object-contain" />
      <span className="absolute start-2.5 top-2.5 inline-flex max-w-[calc(100%-3.75rem)] items-center gap-1 rounded-md border-[1.5px] border-[#2b2b2b] bg-white px-1.5 py-0.5 text-[11px] font-bold leading-4">{r.workshopNo ? <><span className="truncate">N° {String(r.workshopNo)}</span><i aria-hidden="true" className="h-3 w-px shrink-0 bg-black/25"/></> : null}<span className="inline-flex items-center gap-0.5 whitespace-nowrap"><Icon name={out ? 'upRight' : 'downLeft'} className="size-3"/>{out ? 'Sending out' : 'Taking in'}</span></span>
      <button type="button" aria-label={`View details of ${String(r.id)}`} title="View details" onClick={open} className="absolute end-2.5 top-2.5 grid size-7 place-items-center rounded-md border border-erp-line bg-white text-erp-muted hover:text-erp-text"><Icon name="eye" className="size-4" /></button>
    </div>
    <div className="flex items-start justify-between gap-2 px-4 pt-3">
      <div className="min-w-0"><h2 className="truncate text-base font-semibold tracking-[-0.02em]">{String(r.work)}</h2><p className="truncate text-sm text-erp-muted">{String(r.partner)} · {String(r.id)}</p></div>
      <Badge value={String(r.status)} />
    </div>
    <dl className="mt-3 grid grid-cols-2 border-t border-erp-line">
      <div className="px-4 py-3"><dt className="text-sm text-erp-muted">Quantity</dt><dd className="mt-0.5 text-xl font-bold tracking-tight">{new Intl.NumberFormat('en-US').format(Number(r.qty) || 0)} <span className="text-sm font-medium text-erp-muted">pcs</span></dd></div>
      <div className="border-s border-erp-line px-4 py-3"><dt className="text-sm text-erp-muted">{cash(Number(r.price) || 0)} / piece</dt><dd className="mt-0.5 text-xl font-bold tracking-tight">{cash(Number(r.total) || 0)}</dd></div>
    </dl>
    <div className="flex items-center justify-between gap-2 border-t border-erp-line px-4 py-2.5 text-sm"><span className="text-erp-muted">{out ? 'We pay' : 'They pay'}</span><Badge value={String(r.payment)} /></div>
  </article>
}

/** The registered work as cards (paged by the server, like the table): search, All / Sending Work / Receiving Work, and the page switcher. */
export function WorkshopCards({ name, rows, server, open, direction, setDirection, toolbar }: { name: string; rows: Entry[]; server: ServerPaging; open: (job: Entry) => void; direction: string; setDirection: (v: string) => void; toolbar?: ReactNode }) {
  const chip = (v: string, label: string, icon?: string) => <button key={label} type="button" aria-pressed={direction === v} onClick={() => setDirection(v)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${direction === v ? 'bg-erp-action text-erp-on-action' : 'text-erp-muted hover:bg-erp-bg'}`}>{icon && <Icon name={icon} className="size-3.5" />}{label}</button>
  return <section aria-label={name} aria-busy={server.loading} className={`grid gap-4 rounded-3xl border border-erp-line bg-white p-5 ${server.loading ? 'opacity-80' : ''}`}>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">Work register<span className="rounded-full bg-erp-bg px-2.5 py-0.5 text-xs font-semibold">{server.total} {server.total === 1 ? 'job' : 'jobs'}</span></h2>{toolbar}</div>
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 grow basis-48 sm:max-w-sm"><Icon name="search" className="absolute top-3 start-3 size-4 text-erp-muted" /><input aria-label="Search work" placeholder="Search work or workshop…" className={`${control} ps-9`} defaultValue={server.query} onChange={(e) => server.onQuery(e.target.value)} /></label>
      <div role="group" aria-label="Direction" className="flex flex-wrap items-center gap-1">{chip('', 'All')}{chip(sending, 'Sending Work', 'upRight')}{chip(receiving, 'Receiving Work', 'downLeft')}</div>
    </div>
    <div className="-mx-5 border-t border-erp-line" />
    {rows.length ? <div className="@container"><div className="grid grid-cols-1 gap-5 @md:grid-cols-2 @2xl:grid-cols-[repeat(4,minmax(0,1fr))]">{rows.map((r) => <Card key={String(r.id)} r={r} open={() => open(r)} />)}</div></div>
      : <p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">{server.loading ? 'Loading…' : 'No work registered yet.'}</p>}
    <FooterPager><Pager total={server.total} page={Math.min(server.page, Math.max(1, Math.ceil(server.total / server.size)))} size={server.size} onPage={server.onPage} onSize={server.onSize} /></FooterPager>
  </section>
}

/** Add or change one job: what the work is, who does it / gives it, how many pieces and the price of one piece. */
export function WorkshopModal({ row, close, saved, preset }: { row?: Entry; close: () => void; saved: (row: Entry, created: boolean) => void; preset?: { partner: string; workshopNo: string; address: string } }) {
  const [direction, setDirection] = useState(String(row?.direction ?? sending))
  const [qty, setQty] = useState(row ? String(row.qty) : '')
  const [price, setPrice] = useState(row ? String(row.price) : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [partner, setPartner] = useState(String(row?.partner ?? preset?.partner ?? ''))
  const [number, setNumber] = useState(String(row?.workshopNo ?? preset?.workshopNo ?? ''))
  const [address, setAddress] = useState(String(row?.address ?? preset?.address ?? ''))
  const [hints, setHints] = useState<{ works: string[]; workshops: { id: string; name: string; number: string; address: string }[] }>({ works: [], workshops: [] })
  const total = round((Number(qty) || 0) * (Number(price) || 0))
  useEffect(() => { let live = true; workshopSuggestions().then((h) => { if (live) setHints(h) }).catch(() => {}); return () => { live = false } }, [])
  // Picking a known workshop fills its number and address, so one workshop is never written twice.
  function pickPartner(name: string) {
    setPartner(name)
    const known = hints.workshops.find((w) => w.name.toLowerCase() === name.trim().toLowerCase())
    if (known && !row) { setNumber(known.number); setAddress(known.address) }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    const v = (n: string) => String(f.get(n) ?? '').trim()
    if (!v('work') || !partner.trim()) return setError('Write the work and the workshop or client.')
    if (!(Number(qty) > 0)) return setError('Enter the quantity of pieces.')
    if (!(Number(price) >= 0) || price === '') return setError('Enter the price of one piece.')
    const input = { direction: direction as 'Sending' | 'Receiving', work: v('work'), partner: partner.trim(), workshopNo: number.trim(), address: address.trim(), qty: Number(qty), price: Number(price), paid: Math.min(total, Number(v('paid')) || 0), date: v('date'), status: v('status'), note: v('note') }
    setBusy(true); setError('')
    try {
      const out = row ? await updateJob(String(row.id), { ...input, version: Number(row.version) || 1 }) : await createJob(input)
      saved(out, !row)
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not save. Check your connection and try again.'); setBusy(false) }
  }
  const out = direction === sending
  return <Modal title={row ? 'Edit work' : 'Add work'} close={close} width="w-[min(94vw,36rem)]">
    <form onSubmit={submit} className="grid gap-3.5">
      <div role="group" aria-label="Direction" className="grid grid-cols-2 gap-1 rounded-xl bg-erp-bg p-1">{([[sending, 'Sending work', 'We send it to an outside workshop', 'upRight'], [receiving, 'Receiving work', 'We receive it from outside', 'downLeft']] as const).map(([v, label, hint, icon]) => <button key={v} type="button" aria-pressed={direction === v} onClick={() => setDirection(v)} className={`grid gap-0.5 rounded-lg px-3 py-2 text-start ${direction === v ? 'bg-white shadow-sm ring-1 ring-black/[.06]' : 'text-erp-muted hover:text-erp-text'}`}><span className="flex items-center gap-1.5 text-sm font-semibold"><Icon name={icon} className="size-4" />{label}</span><span className="text-xs text-erp-muted">{hint}</span></button>)}</div>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Work (finition, retouche…)" required><input name="work" list="workshop-works" className={control} defaultValue={String(row?.work ?? '')} required maxLength={80} autoFocus/></Field>
        <Field label={out ? 'Workshop that does it' : 'Who gives us the work'} required><input name="partner" list="workshop-partners" className={control} value={partner} onChange={(e) => pickPartner(e.target.value)} required maxLength={80}/></Field>
        <Field label="Workshop number (N°)"><input name="workshopNo" className={control} value={number} onChange={(e) => setNumber(e.target.value)} maxLength={20} placeholder="Optional"/></Field>
        <Field label="Workshop address"><input name="address" className={control} value={address} onChange={(e) => setAddress(e.target.value)} maxLength={160} placeholder="Optional"/></Field>
      </div>
      <datalist id="workshop-works">{hints.works.map((w) => <option key={w} value={w}/>)}</datalist><datalist id="workshop-partners">{hints.workshops.map((w) => <option key={w.id} value={w.name}/>)}</datalist>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Quantity (pieces)" required><input className={control} type="number" min="1" step="1" required value={qty} onChange={(e) => setQty(e.target.value)}/></Field>
        <Field label="Price of one piece (DH)" required><input className={control} type="number" min="0" step=".01" required value={price} onChange={(e) => setPrice(e.target.value)}/></Field>
      </div>
      <p className="rounded-lg bg-erp-bg p-3 text-sm">Total: <strong>{cash(total)}</strong>{Number(qty) > 0 && Number(price) >= 0 && price !== '' ? <span className="text-erp-muted"> · {new Intl.NumberFormat('en-US').format(Number(qty))} × {cash(Number(price))}</span> : null}</p>
      <div className="grid gap-3.5 sm:grid-cols-3">
        <Field label="Date" required><input name="date" className={control} type="date" required defaultValue={String(row?.date ?? day())}/></Field>
        <Field label="Status"><select name="status" className={control} defaultValue={String(row?.status ?? 'In progress')}><option>In progress</option><option>Done</option></select></Field>
        {row ? <Field label={out ? 'Paid by us (DH)' : 'Paid to us (DH)'}><input className={`${control} bg-erp-bg`} value={String(row.paid ?? 0)} readOnly disabled/></Field> : <Field label="Already paid (DH)"><input name="paid" className={control} type="number" min="0" step=".01" defaultValue="0"/></Field>}
      </div>
      <Field label="Note"><input name="note" className={control} maxLength={160} placeholder="Optional" defaultValue={String(row?.note ?? '')}/></Field>
      {error && <p role="alert" className="text-sm font-medium text-[#b3261e]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={close} className={button}>Cancel</button><button type="submit" disabled={busy} className={primary}><Icon name="check"/>{busy ? 'Saving…' : 'Save work'}</button></div>
    </form>
  </Modal>
}

/** Register a payment of one job. Work we receive (the client pays us): how it is paid, one or several methods (300 cash + 1000 bank...). Work we sent out (we pay the workshop): only the amount and the proof of payment. Never more than what is still to pay. */
const payMethods = ['Bank transfer', 'Cash', 'Check', 'Card']
export function WorkshopPayModal({ row, close, saved }: { row: Entry; close: () => void; saved: (row: Entry) => void }) {
  const left = round(Number(row.balance) || 0)
  const out = row.direction === sending
  const [parts, setParts] = useState<{ method: string; amount: string; reference: string }[]>([{ method: payMethods[0], amount: String(left), reference: '' }])
  const [amount, setAmount] = useState(String(left))
  const [date, setDate] = useState(day())
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) { setPreview(''); return }
    const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url)
  }, [file])
  const value = out ? round(Number(amount) || 0) : round(parts.reduce((n, x) => n + (Number(x.amount) || 0), 0))
  const after = round(left - value)
  const setPart = (i: number, p: Partial<{ method: string; amount: string; reference: string }>) => setParts((prior) => prior.map((x, j) => j === i ? { ...x, ...p } : x))
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!date) return setError('Choose the date.')
    if (!(value > 0)) return setError(out ? 'Enter the amount paid.' : 'Enter the amount paid with at least one method.')
    if (value > left) return setError(`Only ${cash(left)} is still to pay on this work.`)
    setBusy(true); setError('')
    try {
      if (out) {
        if (!file) { setBusy(false); return setError('Upload the proof of payment (a PDF or a picture).') }
        if (!/^(application\/pdf|image\/(png|jpeg|webp))$/.test(file.type)) { setBusy(false); return setError('The proof must be a PDF, PNG, JPG or WebP file.') }
        if (file.size > 3 * 1024 * 1024) { setBusy(false); return setError('The file is too big: 3 MB at most.') }
        saved(await addPayment(String(row.id), { date, note: note.trim(), amount: value, proof: { name: file.name, data: await readAsDataUrl(file) } }))
      } else {
        const used = parts.map((x) => ({ method: x.method, amount: round(Number(x.amount) || 0), reference: x.reference.trim() })).filter((x) => x.amount > 0)
        saved(await addPayment(String(row.id), { date, note: note.trim(), parts: used }))
      }
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not save. Check your connection and try again.'); setBusy(false) }
  }
  return <Modal title={out ? 'Proof of payment' : 'Register payment'} close={close} width="w-[min(94vw,32rem)]">
    <form onSubmit={submit} className="grid gap-3.5">
      <p className="rounded-lg bg-erp-bg p-3 text-sm"><strong>{String(row.id)}</strong> · {String(row.work)} · {String(row.partner)}<br/><span className="text-erp-muted">{out ? 'We pay' : 'They pay'} · Total {cash(Number(row.total) || 0)} · Still to pay <strong className="text-erp-text">{cash(left)}</strong></span></p>
      <Field label="Payment date" required><input className={control} type="date" required value={date} onChange={(e) => setDate(e.target.value)}/></Field>
      {out ? <>
        <Field label="Amount paid (DH)" required><input className={control} type="number" min="0.01" max={left} step=".01" required value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus/></Field>
        <div className="grid gap-1.5"><span className="text-sm font-medium">Proof of payment <span className="text-[#b3261e]">*</span></span>
          <UploadTile wide file={file} onFile={setFile} preview={preview} label="Upload the proof" hint="PDF or photo (receipt, transfer slip), 3 MB at most"/></div>
      </> : <fieldset className="grid gap-2.5 rounded-xl border border-erp-line p-3"><legend className="px-2 text-sm font-semibold">How it is paid</legend>
        {parts.map((part, i) => <div key={i} className="grid grid-cols-2 gap-2 rounded-xl bg-erp-bg p-2.5">
          <Field label="Payment method"><select className={control} value={part.method} onChange={(e) => setPart(i, { method: e.target.value })}>{payMethods.map((m) => <option key={m} value={m}>{m}</option>)}</select></Field>
          <Field label="Amount"><input className={control} type="number" min="0.01" step=".01" inputMode="decimal" placeholder="0" value={part.amount} onChange={(e) => setPart(i, { amount: e.target.value })}/></Field>
          <div className="col-span-2 flex items-end gap-2"><div className="min-w-0 grow"><Field label="Reference number"><input className={control} maxLength={60} value={part.reference} onChange={(e) => setPart(i, { reference: e.target.value })}/></Field></div>
            {parts.length > 1 && <button type="button" className={`${button} shrink-0`} aria-label={`Remove ${part.method}`} onClick={() => setParts((prior) => prior.filter((_, j) => j !== i))}><Icon name="close" className="size-4"/>Remove</button>}</div>
        </div>)}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {parts.length < payMethods.length && <button type="button" className={button} onClick={() => setParts((prior) => [...prior, { method: payMethods.find((m) => !prior.some((x) => x.method === m)) ?? payMethods[0], amount: '', reference: '' }])}><Icon name="plus" className="size-4"/>Add another method</button>}
          <button type="button" className={button} onClick={() => setParts((prior) => prior.map((x, j) => j === prior.length - 1 ? { ...x, amount: String(Math.max(0, round(left - prior.slice(0, -1).reduce((n, y) => n + (Number(y.amount) || 0), 0)))) } : x))}>Fill the rest ({cash(Math.max(0, round(left - parts.slice(0, -1).reduce((n, y) => n + (Number(y.amount) || 0), 0))))})</button>
        </div>
      </fieldset>}
      <p className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${value > left ? 'bg-[#fcebed] text-[#903546]' : 'bg-erp-bg'}`}><span>Paid now <strong>{cash(value)}</strong> of {cash(left)}</span><span>{value > left ? `Over by ${cash(round(value - left))}` : after <= 0 ? 'Fully paid' : `Left after: ${cash(after)}`}</span></p>
      <Field label="Note"><input className={control} maxLength={160} placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)}/></Field>
      {error && <p role="alert" className="text-sm font-medium text-[#b3261e]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={close} className={button}>Cancel</button><button type="submit" disabled={busy || left <= 0} className={primary}><Icon name={out ? 'upload' : 'wallet'}/>{busy ? 'Saving…' : out ? 'Save proof' : 'Save payment'}</button></div>
    </form>
  </Modal>
}

/** The payments of one job: date, how it was paid, amount, and the proof file when there is one. */
export function WorkshopPaymentsModal({ row, close }: { row: Entry; close: () => void }) {
  const [items, setItems] = useState<WorkPayment[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { let live = true; listPayments(String(row.id)).then((d) => { if (live) setItems(d) }).catch((e: Error) => { if (live) setError(e.message) }); return () => { live = false } }, [row.id])
  return <Modal title={`Payments · ${String(row.id)}`} close={close} width="w-[min(94vw,36rem)]">
    <div className="grid gap-3">
      <p className="rounded-lg bg-erp-bg p-3 text-sm"><strong>{String(row.work)}</strong> · {String(row.partner)}<br/><span className="text-erp-muted">Total {cash(Number(row.total) || 0)} · Paid {cash(Number(row.paid) || 0)} · Left {cash(Number(row.balance) || 0)}</span></p>
      {error ? <p role="alert" className="text-sm text-[#b3261e]">{error}</p> : items === null ? <p className="text-sm text-erp-muted">Loading…</p> : items.length === 0 ? <p className="rounded-xl border border-dashed border-erp-line px-3 py-6 text-center text-sm text-erp-muted">No payment yet.</p>
        : <ul className="grid gap-2">{items.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-erp-line p-3">
          <div className="min-w-0 grow"><p className="text-sm font-semibold">{cash(p.amount)} <span className="font-normal text-erp-muted">· {pretty(p.date)}</span></p>
            <p className="text-xs text-erp-muted">{p.parts?.length ? p.parts.map((x) => `${x.method} ${cash(x.amount)}${x.reference ? ` (${x.reference})` : ''}`).join(' + ') : p.method || 'Payment'}{p.note ? ` · ${p.note}` : ''}</p></div>
          {p.hasProof && <button type="button" className={`${button} !min-h-9`} onClick={() => { openProof(p.id).catch((e: Error) => setError(e.message)) }}><Icon name="doc" className="size-4"/>View proof</button>}
        </li>)}</ul>}
      <div className="flex justify-end"><button type="button" className={button} onClick={close}>Close</button></div>
    </div>
  </Modal>
}
