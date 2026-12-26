import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import DeliveryDeparture, { type Phase } from './DeliveryDeparture'
import { TruckArt } from './DeliveryArt'
import { personPicture } from './avatar'
import { createDelivery } from './deliveriesApi'
import { amount, cash, day, next, offset, remaining, round, stock as stockOf, type Bill, type Delivery, type Entry, type Line, type Store } from './erpData'
import type { EditState } from './erpEditor'
import { toast } from './erpToast'
import { Badge, Icon, Initials, Modal, button, control, primary } from './erpUI'
import { useProductPictures } from './useProductPictures'
import { ProductPicture } from './ProductPicture'

// "Open a Delivery" in three steps, one thing at a time: 1 the client, 2 the products, 3 a preview to confirm.
// The date and the time are the ones of now: nobody has to type them.
const STEPS = ['Client', 'Products', 'Preview & confirm'] as const
const nowTime = () => new Date().toTimeString().slice(0, 5)
const PAGE = 12
const TRUCK = 72 // the width of the little truck on the steps line
const card = 'rounded-2xl bg-[#f2f1ef] p-3.5 text-start transition-shadow'

/** The round "tick" of a selectable card: a dot for one choice (client), a box for many (products). */
const Mark = ({ on, box = false }: { on: boolean; box?: boolean }) => <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center border-2 transition-colors ${box ? 'rounded-md' : 'rounded-full'} ${on ? 'border-[#2B2B2B] bg-[#2B2B2B] text-white' : 'border-black/25 bg-white'}`}>{on && (box ? <Icon name="check" className="size-3.5"/> : <i className="size-2 rounded-full bg-erp-action"/>)}</span>

export default function DeliveryWizard({ store, edit, close, commit }: { store: Store; edit: EditState; close: () => void; commit: (store: Store, name: string, detail: string) => void }) {
  const [step, setStep] = useState(edit.party ? 1 : 0)
  const [party, setParty] = useState(edit.party ?? '')
  const [date, setDate] = useState(day())
  const [time, setTime] = useState(nowTime())
  const [changeWhen, setChangeWhen] = useState(false)
  const [lines, setLines] = useState<Line[]>(() => { const p = edit.product ? store.products.find((x) => x.id === edit.product) : undefined; return p ? [{ product: p.id, qty: 1, price: Number(p.price) || 0 }] : [] })
  const [discount, setDiscount] = useState(0)
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [saving, setSaving] = useState(false)
  // after "Confirm delivery": a short film (see DeliveryDeparture) while the delivery is saved; the modal closes when it ends
  const [phase, setPhase] = useState<Phase>('idle')
  const body = useRef<HTMLDivElement>(null)
  const stageHeight = useRef(380)
  const job = useRef<Promise<Delivery> | null>(null)
  const saved = useRef<Delivery | null>(null)
  const [fromPreview, setFromPreview] = useState(false) // changing the client or adding a product from the preview: "Done" brings us straight back to it
  // the little truck drives along the line of the steps: it waits after the step we are on, and has arrived before the last one
  const rail = useRef<HTMLOListElement>(null)
  const gaps = useRef<(HTMLSpanElement | null)[]>([])
  const [truckAt, setTruckAt] = useState<number | null>(null)

  const client = store.clients.find((c) => c.id === party)
  const total = amount({ id: '', date: '', party, lines, discount, notes: '', confirmed: false })
  const q = query.trim().toLowerCase()
  const match = (r: Entry, keys: string[]) => !q || keys.some((k) => String(r[k] ?? '').toLowerCase().includes(q))
  const clients = store.clients.filter((c) => (c.status === 'Active' || c.id === party) && match(c, ['id', 'name', 'contact', 'phone']))
  const products = store.products.filter((p) => (p.status === 'Active' || lines.some((l) => l.product === p.id)) && match(p, ['id', 'sku', 'name', 'color']))
  const visible = (step === 0 ? clients : products).slice(0, shown)
  const pics = useProductPictures(step === 0 ? [] : step === 1 ? visible.map((p) => p.id) : lines.map((l) => l.product))
  const productOf = (id: string) => store.products.find((p) => p.id === id)

  const lineOf = (id: string) => lines.find((l) => l.product === id)
  const patch = (id: string, change: Partial<Line>) => setLines((prior) => prior.map((l) => l.product === id ? { ...l, ...change } : l))
  const toggle = (p: Entry) => setLines((prior) => prior.some((l) => l.product === p.id) ? prior.filter((l) => l.product !== p.id) : [...prior, { product: p.id, qty: 1, price: Number(p.price) || 0 }])
  const problem = (l: Line) => {
    const have = stockOf(store, l.product), name = String(productOf(l.product)?.name ?? l.product)
    if (!(l.qty >= 1)) return 'Enter a quantity.'
    if (l.qty > have) return have <= 0 ? `${name} is out of stock.` : `Not enough stock of ${name}: only ${have} in stock.`
    return ''
  }
  const lowAfter = (l: Line) => { const p = productOf(l.product), min = Number(p?.minimum ?? 0), left = stockOf(store, l.product) - l.qty; return min > 0 && left >= 0 && left < min ? `Low stock: only ${left} of ${String(p?.name)} will be left (minimum ${min}).` : '' }
  const stepOk = [!!client, lines.length > 0 && lines.every((l) => !problem(l) && l.price >= 0), true]
  const go = (to: number) => { setQuery(''); setShown(PAGE); if (to === 2) setFromPreview(false); setStep(to) }
  const revisit = (to: number) => { setFromPreview(true); go(to) }

  /** Saves the delivery, then plays the film. A failure (stock, network...) brings the preview back with the message. */
  function confirm() {
    if (saving || !client || !lines.length || lines.some((l) => problem(l))) return
    setSaving(true)
    job.current = createDelivery({ client: party, date, time, discount, notes: '', lines: lines.map((l) => ({ product: l.product, qty: l.qty, price: l.price })) })
    stageHeight.current = Math.max(380, body.current?.offsetHeight ?? 0)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { void settle(true); return }
    setPhase('fade')
  }
  async function settle(skip = false) {
    let d: Delivery
    try { d = await job.current!; if (!d?.id) throw new Error('The delivery could not be saved.'); saved.current = d } catch (e) { setSaving(false); setPhase('idle'); toast(e instanceof Error ? e.message : 'The delivery could not be saved.', true); return }
    if (skip) finish(d); else setPhase('leave')
  }
  function finish(d: Delivery) {
    // a new delivery note always goes by itself into the invoice of its client (the newest one), even when that invoice is fully paid; a new invoice starts only when the client has none yet
    const open = store.invoices.find((b) => b.type === 'Sales' && b.party === party && b.links.length > 0 && !b.items && !b.attachment)
    let invoices: Bill[], detail: string
    if (open) { invoices = store.invoices.map((x) => x.id === open.id ? { ...x, links: [...x.links, d.id], total: round(x.total + amount(d)) } : x); detail = `${d.id} · ${open.id}` }
    else { const fresh: Bill = { id: next(store.invoices, 'INV'), party, type: 'Sales', date: d.date, due: offset(14, d.date), links: [d.id], total: amount(d) }; invoices = [fresh, ...store.invoices]; detail = `${d.id} · ${fresh.id}` }
    commit({ ...store, deliveries: [d, ...store.deliveries], invoices }, 'Delivery created', detail)
  }
  useEffect(() => {
    const after = (ms: number, run: () => void) => { const id = window.setTimeout(run, ms); return () => window.clearTimeout(id) }
    if (phase === 'fade') return after(350, () => setPhase('drive'))
    if (phase === 'drive') return after(1900, () => setPhase('open'))
    if (phase === 'open') return after(1300, () => setPhase('close'))
    if (phase === 'close') return after(750, () => setPhase('load'))
    if (phase === 'load') return after(1800, () => { void settle() })
    if (phase === 'leave') return after(1200, () => setPhase('done'))
    if (phase === 'done') return after(2400, () => { if (saved.current) finish(saved.current) })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  const more = (count: number): ReactNode => count > shown ? <button type="button" className={`${button} mx-auto mt-3`} onClick={() => setShown((n) => n + PAGE)}>Show more</button> : null
  const search = (label: string): ReactNode => <label className="relative block"><Icon name="search" className="absolute top-3 start-3 size-4 text-erp-muted"/><input aria-label={label} placeholder={label} className={`${control} ps-9`} value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE) }}/></label>
  const when = <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-erp-muted">
    {changeWhen ? <><input aria-label="Date" type="date" className={`${control} !w-auto`} value={date} onChange={(e) => setDate(e.target.value)}/><input aria-label="Time" type="time" className={`${control} !w-auto`} value={time} onChange={(e) => setTime(e.target.value)}/></>
      : <span>{date === day() ? 'Today' : date} · {time}</span>}
    <button type="button" className="font-medium text-erp-text underline underline-offset-2" onClick={() => setChangeWhen((v) => !v)}>{changeWhen ? 'Done' : 'Change'}</button>
  </p>

  useLayoutEffect(() => {
    const place = () => {
      const ol = rail.current
      const last = step >= STEPS.length - 1
      const g = gaps.current[last ? step - 1 : step]
      if (!ol || !g) return
      const start = getComputedStyle(ol).direction === 'rtl' ? ol.clientWidth - (g.offsetLeft + g.offsetWidth) : g.offsetLeft
      setTruckAt(last ? start + g.offsetWidth - TRUCK - 8 : start + 8)
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [step, client, lines.length])

  const summary = [client ? String(client.name) : '', lines.length ? `${lines.length} ${lines.length === 1 ? 'product' : 'products'}` : '', cash(total)]

  return <Modal width={phase === 'done' ? 'w-[min(92vw,26rem)]' : phase === 'idle' || phase === 'fade' ? 'w-[min(96vw,84rem)]' : 'w-[min(94vw,56rem)]'} title="Open a Delivery" close={phase === 'idle' ? close : () => undefined}>
    {phase !== 'idle' && phase !== 'fade' ? <DeliveryDeparture phase={phase} height={stageHeight.current} id={saved.current?.id}/> : <div ref={body} className={`grid gap-5 transition-opacity duration-300 ${phase === 'fade' ? 'pointer-events-none opacity-0' : ''}`}>
      <ol ref={rail} aria-label="Steps" className="relative flex items-center gap-3">
        {STEPS.map((title, i) => {
          const done = i < step, now = i === step
          return <li key={title} className={`flex min-w-0 items-center gap-3 ${i < STEPS.length - 1 ? 'flex-1' : ''}`}>
            <button type="button" disabled={i > step && !stepOk.slice(0, i).every(Boolean)} onClick={() => go(i)} aria-current={now ? 'step' : undefined} className="flex min-w-0 items-center gap-2.5 text-start disabled:cursor-not-allowed">
              <span className={`grid size-9 shrink-0 place-items-center rounded-full border-2 text-sm font-semibold transition-colors ${now ? 'border-[#2B2B2B]' : 'border-erp-action'} bg-erp-action text-erp-on-action ${done || now ? '' : 'opacity-45'}`}>{done ? <Icon name="check" className="size-4"/> : i + 1}</span>
              <span className="hidden min-w-0 sm:block"><span className={`block whitespace-nowrap text-sm font-semibold ${now || done ? '' : 'text-erp-muted'}`}>{title}</span>{done && summary[i] && <span className="block max-w-[10rem] truncate text-xs text-erp-muted">{summary[i]}</span>}</span>
            </button>
            {i < STEPS.length - 1 && <span ref={(el) => { gaps.current[i] = el }} aria-hidden="true" className={`h-px min-w-6 flex-1 ${done ? 'bg-[#2B2B2B]' : 'bg-erp-line'}`}/>}
          </li>
        })}
        <TruckArt className="pointer-events-none absolute top-1/2 mt-1 hidden h-10 w-[72px] -translate-y-full transition-[inset-inline-start] duration-500 sm:block" style={{ insetInlineStart: truckAt ?? 0, opacity: truckAt === null ? 0 : 1 }}/>
      </ol>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="shrink-0 text-lg font-semibold tracking-tight">{step === 0 ? 'Choose the client' : step === 1 ? 'Choose the products' : 'Check everything, then confirm'}</h3>
          {step < 2 && <div className="min-w-0 grow basis-64">{search(step === 0 ? 'Search clients…' : 'Search products…')}</div>}
        </div>
        {step === 0 && <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label="Client">
          {clients.length === 0 && <p className="col-span-full rounded-xl border border-dashed border-erp-line px-4 py-8 text-center text-sm text-erp-muted">No matching clients.</p>}
          {(visible as Entry[]).map((c) => {
            const on = c.id === party
            const count = store.deliveries.filter((d) => d.party === c.id).length
            const owed = round(store.invoices.filter((x) => x.type === 'Sales' && x.party === c.id).reduce((n, x) => n + remaining(store, x), 0))
            return <button key={c.id} type="button" role="radio" aria-checked={on} onClick={() => { setParty(c.id); if (!fromPreview) window.setTimeout(() => go(1), 180) }} className={`${card} grid min-w-0 grid-cols-1 content-start gap-3.5 !p-4 ${on ? 'ring-2 ring-[#2B2B2B]' : 'hover:shadow-md'}`}>
              <span className="flex min-w-0 items-center gap-3">
                <Initials name={c.name} className="size-14 text-lg"/>
                <span className="min-w-0 grow"><span className="block truncate text-base font-semibold">{String(c.name)}</span><span className="mt-0.5 block truncate text-xs text-erp-muted">{String(c.id)} · {String(c.status ?? 'Active')}</span></span>
                <Mark on={on}/>
              </span>
              <span className="grid gap-1.5 text-sm">
                {([['user', 'Contact', c.contact], ['phone', 'Phone', c.phone], ['mail', 'Email', c.email], ['pin', 'Address', c.address]] as const).filter(([, , v]) => v).map(([icon, label, v]) => <span key={label} className="flex min-w-0 items-center gap-2" title={`${label}: ${String(v)}`}>
                  <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-erp-muted"><Icon name={icon} className="size-3.5"/></span>
                  <span className="w-14 shrink-0 text-xs text-erp-muted">{label}</span>
                  <span className="min-w-0 truncate font-medium">{String(v)}</span>
                </span>)}
                {!c.contact && !c.phone && !c.email && !c.address ? <span className="text-erp-muted">No contact details yet.</span> : null}
              </span>
              <span className="mx-1 grid grid-cols-2 rounded-xl bg-white px-2.5 py-3 text-center"><span><span className="block text-sm font-semibold">{count}</span><span className="block text-xs text-erp-muted">Deliveries</span></span><span><span className={`block whitespace-nowrap text-sm font-semibold ${owed > 0 ? 'text-[#b3261e]' : ''}`}>{cash(owed)}</span><span className="block text-xs text-erp-muted">Outstanding</span></span></span>
            </button>
          })}
        </div>}
        {step === 0 && more(clients.length)}

        {step === 1 && <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {products.length === 0 && <p className="col-span-full rounded-xl border border-dashed border-erp-line px-4 py-8 text-center text-sm text-erp-muted">No matching products.</p>}
          {(visible as Entry[]).map((p) => {
            const l = lineOf(p.id), have = Number(p.stock) || 0, min = Number(p.minimum) || 0, out = have <= 0 && !l
            const colour = p.color && !String(p.color).startsWith('#') ? String(p.color) : ''
            const bad = l ? problem(l) : ''
            const state = have <= 0 ? 'Out of stock' : have <= min ? 'Low stock' : 'In stock'
            return <article key={p.id} aria-label={String(p.name)} className={`${card} grid min-w-0 grid-cols-1 content-start gap-3 !p-4 ${l ? 'ring-2 ring-[#2B2B2B]' : ''} ${out ? 'opacity-55' : ''}`}>
              <button type="button" role="checkbox" aria-checked={!!l} disabled={out} onClick={() => toggle(p)} className="grid min-w-0 gap-3 text-start disabled:cursor-not-allowed">
                <span className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-white">
                  <ProductPicture src={personPicture(pics[p.id] ? { ...p, avatarImage: pics[p.id] } : p, 'products')} on="grey" className="size-full"/>
                  <span className="absolute top-2.5 end-2.5"><Mark on={!!l} box/></span>
                </span>
                <span className="flex min-w-0 items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-base font-semibold">{String(p.baseName || p.name)}</span>
                  <span className="mt-0.5 flex min-w-0 items-center gap-2 text-sm text-erp-muted"><span className="truncate">{String(p.sku ?? p.id)}</span>{colour && <span className="inline-flex shrink-0 items-center gap-1.5"><i className="size-3 rounded-full border border-black/15" style={{ background: String(p.colorHex || '#9AA0A6') }}/>{colour}</span>}</span></span>
                  <Badge value={state}/></span>
              </button>
              {!l && <span className="mx-1 grid grid-cols-2 rounded-xl bg-white px-2.5 py-3 text-center"><span><span className={`block text-sm font-semibold ${have <= 0 ? 'text-[#b3261e]' : ''}`}>{have} units</span><span className="block text-xs text-erp-muted">In stock</span></span><span><span className="block whitespace-nowrap text-sm font-semibold">{cash(Number(p.price) || 0)}</span><span className="block text-xs text-erp-muted">Unit price</span></span></span>}
              {l && <div className="mx-1 grid grid-cols-2 gap-2 rounded-xl bg-white p-2.5">
                <label className="grid gap-1 text-xs font-medium text-erp-muted">Quantity<input className={control} type="number" min="1" step="1" max={have || undefined} value={l.qty || ''} onChange={(e) => patch(p.id, { qty: Number(e.target.value) })}/></label>
                <label className="grid gap-1 text-xs font-medium text-erp-muted">Unit price<input className={control} type="number" min="0" step=".01" value={l.price} onChange={(e) => patch(p.id, { price: Number(e.target.value) })}/></label>
                <p className="col-span-2 flex items-center justify-between text-sm"><span className="text-erp-muted">Line total</span><span className="whitespace-nowrap rounded-full bg-erp-action px-2.5 py-0.5 font-semibold text-erp-on-action">{cash(l.price * l.qty)}</span></p>
                {bad ? <p role="alert" className="col-span-2 text-xs font-medium text-[#b3261e]">{bad}</p> : lowAfter(l) && <p className="col-span-2 text-xs font-medium text-[#9a5b00]">{lowAfter(l)}</p>}
              </div>}
            </article>
          })}
        </div>}
        {step === 1 && more(products.length)}

        {step === 2 && <div className="mt-4 grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-label="Chosen products" className="min-w-0">
            <h4 className="mb-3 text-base font-semibold tracking-tight">Chosen products</h4>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Product lines">
              {lines.map((l) => { const p = productOf(l.product); const colour = p?.color && !String(p.color).startsWith('#') ? String(p.color) : ''; return <li key={l.product} className="grid min-w-0 content-start gap-3 rounded-2xl bg-[#f2f1ef] p-4">
                <ProductPicture src={personPicture(pics[l.product] ? { ...p, avatarImage: pics[l.product] } : p ?? {}, 'products')} on="grey" className="aspect-[4/3] w-full"/>
                <span className="min-w-0"><span className="block truncate text-base font-semibold">{String(p?.baseName || p?.name || l.product)}</span>
                  <span className="mt-0.5 flex min-w-0 items-center gap-2 text-sm text-erp-muted"><span className="truncate">{String(p?.sku ?? l.product)}</span>{colour && <span className="inline-flex shrink-0 items-center gap-1.5"><i className="size-3 rounded-full border border-black/15" style={{ background: String(p?.colorHex || '#9AA0A6') }}/>{colour}</span>}</span></span>
                <span className="mx-1 grid grid-cols-3 gap-1 rounded-xl bg-white px-2 py-3 text-center"><span><span className="block text-sm font-semibold">{l.qty}</span><span className="block text-xs text-erp-muted">Quantity</span></span><span><span className="block whitespace-nowrap text-sm font-semibold">{cash(l.price)}</span><span className="block text-xs text-erp-muted">Unit price</span></span><span><span className="block whitespace-nowrap text-sm font-semibold">{cash(l.price * l.qty)}</span><span className="block text-xs text-erp-muted">Line total</span></span></span>
                {lowAfter(l) && <span className="text-xs font-medium text-[#9a5b00]">{lowAfter(l)}</span>}
              </li> })}
              {/* Fill the rest of the row (3 per row): 1 product → 2 placeholders, 2 → 1, a full row → 1 on a new row. */}
              {Array.from({ length: lines.length % 3 === 0 ? 1 : 3 - (lines.length % 3) }, (_, i) => <li key={`add-${i}`} className={`min-w-0 ${i === 0 ? 'grid' : 'hidden lg:grid'}`}>
                <button type="button" onClick={() => revisit(1)} className="group grid min-h-64 content-between gap-3 rounded-2xl border-2 border-dashed border-black/15 p-4 text-center transition-colors hover:border-[#2B2B2B] hover:bg-[#f2f1ef]/60">
                  <span aria-hidden="true" className="grid aspect-[4/3] w-full place-items-center rounded-xl border-2 border-dashed border-black/10"><span className="grid size-14 place-items-center rounded-xl bg-erp-action text-erp-on-action shadow-sm transition-transform group-hover:scale-105"><Icon name="plus" className="size-6"/></span></span>
                  <span aria-hidden="true" className="grid gap-2"><i className="mx-auto h-3 w-2/3 rounded-full bg-black/[.06]"/><i className="mx-auto h-3 w-1/3 rounded-full bg-black/[.06]"/></span>
                  <span className="text-sm font-semibold">Add another product</span>
                </button>
              </li>)}
            </ul>
          </section>
          <section aria-label="Chosen client" className="min-w-0">
            <h4 className="mb-3 text-base font-semibold tracking-tight">Chosen client</h4>
            <div className="grid content-start gap-4 rounded-2xl bg-[#f2f1ef] p-5">
              <div className="flex items-start gap-3">
                <Initials name={client?.name} className="size-12 text-base"/>
                <span className="min-w-0 grow"><span className="block truncate text-base font-semibold">{String(client?.name ?? '')}</span><span className="mt-0.5 block truncate text-xs text-erp-muted">{String(client?.id ?? '')} · {String(client?.status ?? 'Active')}</span></span>
                <button type="button" onClick={() => revisit(0)} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-medium hover:bg-erp-bg"><Icon name="refresh" className="size-3.5"/>Change client</button>
              </div>
              {when}
              <label className="grid gap-1.5 text-sm font-medium">Discount (%)<input className={control} type="number" min="0" max="100" step=".01" value={discount} onChange={(e) => setDiscount(Math.min(100, Math.max(0, Number(e.target.value))))}/></label>
              <div className="flex items-center justify-between rounded-xl bg-white p-3.5"><span className="text-sm text-erp-muted">Delivery total</span><span className="whitespace-nowrap rounded-full bg-erp-action px-3 py-1 text-base font-semibold text-erp-on-action">{cash(total)}</span></div>
              <p className="text-xs text-erp-muted">The delivery opens now. When the goods are handed over, mark it as delivered from its details: the stock goes out at that moment. This is not proof of payment.</p>
            </div>
          </section>
        </div>}

        <div className="sticky bottom-0 -mx-1 mt-5 flex flex-wrap items-center justify-between gap-2 bg-white px-1 pt-2">
          <span className="text-sm text-erp-muted">{step === 1 && lines.length > 0 ? `${lines.length} ${lines.length === 1 ? 'product' : 'products'} · ${cash(total)}` : ''}</span>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={button} onClick={fromPreview ? () => go(2) : step === 0 ? close : () => go(step - 1)}>{step === 0 && !fromPreview ? 'Cancel' : 'Back'}</button>
            {step < 2 ? <button type="button" className={primary} disabled={!stepOk[step]} onClick={() => go(fromPreview ? 2 : step + 1)}>{fromPreview ? 'Done' : 'Next'}</button>
              : <button type="button" className={primary} disabled={saving || !stepOk[1]} onClick={confirm}><Icon name="check"/>Confirm delivery</button>}
          </div>
        </div>
      </div>
    </div>}
  </Modal>
}
