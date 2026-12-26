import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createDelivery, createMovement, updateDelivery } from './deliveriesApi'
import { toast } from './erpToast'
import { amount, cash, day, expenseCategories, linked, nameOf, next, noteLeft, offset, openNotes, paid, pretty, remaining, roles, round, stock, type Bill, type Delivery, type Entry, type InvoiceItem, type Key, type Line, type Store } from './erpData'
import { Field, Icon, Modal, button, control, flat, primary } from './erpUI'
import InvoiceSheet, { billStatus, buildSheet } from './InvoicePreview'
import { ReceiptTicket } from './PaymentReceipt'
import TimeField from './TimeField'

/** The work day starts at 08:00 and has a lunch pause from 13:00 to 14:00 (never shown, but never counted as lateness): arriving at 11:00 is 3 hours late, arriving at 15:00 is 6 hours late. The two fields below follow each other. */
const WORK_START = 8, PAUSE_START = 13, PAUSE_MINUTES = 60
const toTime = (hours: number) => { const late = Math.round(hours * 60), m = WORK_START * 60 + late + (late > (PAUSE_START - WORK_START) * 60 ? PAUSE_MINUTES : 0); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
const toHours = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0
  const at = h * 60 + m, pause = Math.min(PAUSE_MINUTES, Math.max(0, at - PAUSE_START * 60))
  return Math.max(0, Math.round((at - WORK_START * 60 - pause) / 60 * 100) / 100)
}
/** Late: the time he came, or the hours he was late / missed. Typing one fills the other. */
function LateInputs({ suffix = '', late = 0, arrival = '', stack = false }: { suffix?: string; late?: number; arrival?: string; stack?: boolean }) {
  const [hours, setHours] = useState(late > 0 ? String(late) : '')
  const [time, setTime] = useState(arrival || (late > 0 ? toTime(late) : ''))
  return <div className={`col-span-full grid gap-2 ${stack ? 'grid-cols-1' : 'grid-cols-2'}`}>
    <div className="grid min-w-0 gap-1.5 text-sm font-medium"><span>Arrival time</span><TimeField name={`arrival${suffix}`} label="Arrival time" value={time} onChange={(v) => { setTime(v); setHours(v ? String(toHours(v)) : '') }}/></div>
    <Field label="Hours late"><input className={control} type="number" min="0" max="24" step=".25" name={`late${suffix}`} value={hours} onChange={(e) => { setHours(e.target.value); setTime(e.target.value !== '' ? toTime(Number(e.target.value)) : '') }}/></Field>
    <p className={`-mt-1 text-xs ${time && time < '08:00' ? 'font-medium text-[#9a5b00]' : 'text-erp-muted'} ${stack ? '' : 'col-span-2'}`}>{time && time < '08:00' ? 'Before 08:00 is not late: pick the time on the 24-hour list (for 4 PM choose 16).' : 'Work starts at 08:00. Enter the arrival time, or the hours late: one fills the other.'}</p>
  </div>
}
/** On leave inside the attendance table: the time he left, in the arrival / left-at cell. */
function LeaveCell({ suffix, leftAt = '', name }: { suffix: string; leftAt?: string; name: string }) {
  const [time, setTime] = useState(leftAt)
  return <td className="px-2 py-3 align-top"><TimeField name={`leftat${suffix}`} label={`Left at of ${name}`} value={time} onChange={setTime}/></td>
}
/** Late inside the attendance table: two cells of the same row (arrival time, hours late); typing one fills the other. */
function LateCells({ suffix, late = 0, arrival = '', name }: { suffix: string; late?: number; arrival?: string; name: string }) {
  const [hours, setHours] = useState(late > 0 ? String(late) : '')
  const [time, setTime] = useState(arrival || (late > 0 ? toTime(late) : ''))
  const early = time !== '' && time < '08:00'
  return <>
    <td className="px-2 py-3 align-top"><TimeField name={`arrival${suffix}`} label={`Arrival time of ${name}`} value={time} onChange={(v) => { setTime(v); setHours(v ? String(toHours(v)) : '') }}/>{early && <p className="mt-1 text-xs font-medium text-[#9a5b00]">Before 08:00 is not late (4 PM = 16).</p>}</td>
    <td className="px-2 py-3 align-top"><input aria-label={`Hours late of ${name}`} className={control} type="number" min="0" max="24" step=".25" name={`late${suffix}`} placeholder="Hours" value={hours} onChange={(e) => { setHours(e.target.value); setTime(e.target.value !== '' ? toTime(Number(e.target.value)) : '') }}/></td>
  </>
}
/** On leave: the time he left. */
function LeaveInputs({ suffix = '', leftAt = '' }: { suffix?: string; leftAt?: string }) {
  const [time, setTime] = useState(leftAt)
  return <div className="col-span-full grid min-w-0 gap-1.5 text-sm font-medium"><span>Left at</span><TimeField name={`leftat${suffix}`} label="Left at" value={time} onChange={setTime}/></div>
}
const methods = ['Bank transfer', 'Cash', 'Check', 'Card']
const attendanceStatuses = ['Present', 'Absent', 'Late', 'On Leave']
const prefixes: Partial<Record<Key, string>> = { clients:'CL',suppliers:'SUP',products:'PR',categories:'CAT',expenses:'EXP',employees:'EMP',users:'USR',attendance:'ATT',payroll:'PRL',movements:'STK' }
export type EditState = { key: Key; id?: string; party?: string; invoice?: string; links?: string[]; date?: string; bulk?: boolean; scan?: boolean; adjust?: boolean; product?: string; colourOf?: string }
type Props = { store: Store; edit: EditState; close: () => void; commit: (store: Store, name: string, detail: string) => void; workspace?: string; notify?: (text: string) => void }
export default function Editor({ store, edit, close, commit, workspace = 'Twin Shop', notify }: Props) {
  const key = edit.key === 'stock' ? 'movements' : edit.key
  const existing = 'id' in edit ? ((store as unknown as Record<string, {id:string}[]>)[key] ?? []).find((e) => e.id === edit.id) : undefined
  const record = existing as Entry | undefined
  const note = key === 'deliveries' ? existing as Delivery | undefined : undefined
  const bill = key === 'invoices' ? existing as Bill | undefined : undefined
  // payments: the client is picked first; when the form opens from an invoice or a delivery note, its client is already there
  const presetParty = key === 'payments' ? (store.invoices.find((b) => b.id === edit.invoice)?.party ?? store.deliveries.find((d) => d.id === edit.invoice)?.party) : undefined
  const [party, setParty] = useState(note?.party ?? bill?.party ?? edit.party ?? presetParty ?? '')
  const [lines, setLines] = useState<Line[]>(note?.lines ?? [{ product: edit.product ?? '', qty: 1, price: edit.product ? Number(store.products.find((p) => p.id === edit.product)?.price ?? 0) : 0 }])
  const [discount, setDiscount] = useState(note?.discount ?? 0)
  const [kind, setKind] = useState<string>(bill?.type ?? (key === 'movements' ? 'Purchase receipt' : 'Sales'))
  const [billId, setBillId] = useState(edit.invoice ?? '')
  const [ids, setIds] = useState(bill?.links ?? edit.links ?? [])
  const [qty, setQty] = useState(1)
  // the invoice form is controlled so the sheet on the right can follow every keystroke
  const [issue, setIssue] = useState(bill?.date ?? edit.date ?? day())
  const [due, setDue] = useState(bill?.due ?? offset(14))
  const [items, setItems] = useState<InvoiceItem[]>(bill?.items ?? (bill && !bill.links.length ? [{ description: 'Invoice total', qty: 1, price: bill.total }] : [{ description: '', qty: 1, price: 0 }]))
  const [notes, setNotes] = useState(bill?.notes ?? '')
  // an old paper invoice is not written here: it is uploaded (photo / scan / PDF) with its total
  const scan = key === 'invoices' && (!!edit.scan || (!!bill?.attachment && !bill.items && !bill.links.length))
  const [scanTotal, setScanTotal] = useState(bill && scan ? String(bill.total) : '')
  // the payment form is controlled too: the receipt on the right is printed from what is typed
  const [payDate, setPayDate] = useState(edit.date ?? day())
  // one payment can be made with several methods at once (5,000 cash + 2,000 card + 3,000 check): one part per method
  const [parts, setParts] = useState<{ method: string; amount: string; reference: string }[]>([{ method: methods[0], amount: '', reference: '' }])
  const setPart = (i: number, change: Partial<{ method: string; amount: string; reference: string }>) => setParts((prior) => prior.map((x, j) => j === i ? { ...x, ...change } : x))
  const [payNotes, setPayNotes] = useState('')
  const setError = (message: string) => { if (message) toast(message, true) } // errors show as a toast, never inside the form
  const [saving, setSaving] = useState(false)
  const [rosterDate, setRosterDate] = useState(String(edit.date || day())) // attendance: the day being filled for every employee
  const [oneEmployee, setOneEmployee] = useState(String(record?.employee ?? edit.party ?? '')) // attendance (one record): the employee chosen
  const [oneStatus, setOneStatus] = useState(String(record?.status ?? 'Present')) // attendance (one record): the status chosen
  const [rowStatus, setRowStatus] = useState<Record<string, string>>({})
  const [rowNight, setRowNight] = useState<Record<string, boolean>>({}) // attendance: who works the night shift (overtime) that day
  const [rowHours, setRowHours] = useState<Record<string, string>>({}) // attendance: the overtime hours typed per employee
  const [rowCost, setRowCost] = useState<Record<string, string>>({}) // attendance: the cost of one overtime hour (DH), typed per employee
  const resetRows = () => { setRowStatus({}); setRowNight({}); setRowHours({}); setRowCost({}) }
  const roster = store.employees.filter((e) => e.status === 'Active')
  const stateOf = (e: Entry) => rowStatus[String(e.id)] ?? String(store.attendance.find((a) => a.employee === e.id && a.date === rosterDate)?.status ?? 'Present')
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file) { setPreview(''); return }
    const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url)
  }, [file])
  const validBill = store.invoices.find((b) => b.id === billId)
  const validNote = validBill ? undefined : store.deliveries.find((d) => d.id === billId && !linked(store, d.id)) // a delivery note paid on its own
  const dueNow = validBill ? remaining(store, validBill) : validNote ? noteLeft(store, validNote) : 0
  // a payment only covers what has been handed over: delivery notes still "On the way" are not payable yet
  const waiting = validBill ? validBill.links.map((id) => store.deliveries.find((d) => d.id === id)).filter((d): d is Delivery => !!d && !d.confirmed) : validNote && !validNote.confirmed ? [validNote] : []
  const waitingIds = waiting.map((d) => d.id).join(', ')
  const payableNow = !waiting.length ? dueNow : validBill ? Math.max(0, round(validBill.links.map((id) => store.deliveries.find((d) => d.id === id)).filter((d): d is Delivery => !!d && d.confirmed).reduce((n, d) => n + amount(d), 0) - paid(store, validBill))) : 0
  const payValue = round(parts.reduce((n, x) => n + (Number(x.amount) || 0), 0))
  const balance = validBill || validNote ? Math.max(0, round(dueNow - payValue)) : 0
  const payOptions = [...store.invoices.filter((b) => b.type === 'Sales' && (!party || b.party === party) && remaining(store, b) > 0)]
  const old = (name: string) => record?.[name] ?? ''
  const field = (label: string, node: ReactNode) => <Field label={label}>{node}</Field>
  const text = (name: string, label: string, required = false, type = 'text', defaultValue = old(name)) => field(label, <input className={control} name={name} type={type} defaultValue={defaultValue} required={required}/>)
  const dateInput = (name = 'date', label = 'Date', defaultValue = String(old(name) || edit.date || day())) => text(name, label, true, 'date', defaultValue)
  const number = (name: string, label: string, value: string | number = old(name), min?: number, step = '.01') => field(label, <input type="number" className={control} name={name} required defaultValue={value} min={min ?? 0} step={step}/>)
  const option = (value: string, label: string) => <option value={value} key={value}>{label}</option>
  const select = (name: string, label: string, items: string[], optional = false) => field(label, <select name={name} className={control} defaultValue={old(name) || (optional ? '' : items[0])} required={!optional}>{optional && option('', 'None')}{items.map((s) => option(s,s))}</select>)
  const related = (name: string, label: string, list: Entry[], optional = false, value = old(name)) => field(label, <select name={name} className={control} defaultValue={value} required={!optional}>{option('', optional ? 'None' : 'Select…')}{list.map((r) => option(r.id, String(r.name)))}</select>)
  const attachment = (label: string, accept = 'image/*,application/pdf') => field(label, <input type="file" className={control} accept={accept} onChange={(event) => setFile(event.target.files?.[0])}/>)
  const partySelect = (list: Entry[], label: string) => field(label, <select required className={control} value={party} onChange={(e) => {setParty(e.target.value);setBillId('');setIds([])}}>{option('', `Select ${label.toLowerCase()}`)}{list.map((p) => option(p.id, String(p.name)))}</select>)
  const linkedDeliveries = store.deliveries.filter((d) => d.party === party && (!linked(store, d.id) || linked(store, d.id)?.id === bill?.id))
  const linkedTotal = round(store.deliveries.filter((d) => ids.includes(d.id)).reduce((n, d) => n + amount(d), 0))
  const total = amount({id:'',date:'',party,lines,discount,notes:'',confirmed:false})
  const deliveryId = note?.id ?? ''
  const title = edit.bulk ? 'Register attendance' : key === 'deliveries' ? `${note ? 'Edit' : 'Open a'} Delivery` : key === 'invoices' ? (scan && !bill ? 'Scan an old invoice' : `${bill ? 'Edit' : 'Create'} Invoice`) : key === 'payments' ? 'Register Payment' : key === 'movements' ? 'Record Stock Movement' : key === 'attendance' ? (record ? 'Correct Attendance' : 'Register Attendance') : key === 'payroll' ? 'Review Payroll Line' : `${existing ? 'Edit' : 'Add'} ${({clients:'Client',suppliers:'Supplier',products:'Product',categories:'Category',employees:'Employee',expenses:'Expense',users:'User'} as Partial<Record<Key,string>>)[key] ?? 'Record'}`
  const grid = (children: ReactNode) => <div className="grid gap-3 sm:grid-cols-2">{children}</div>
  const changeItem = (index: number, update: Partial<InvoiceItem>) => setItems((prior) => prior.map((item, i) => i === index ? { ...item, ...update } : item))
  const itemsTotal = round(items.reduce((n, i) => n + i.qty * i.price, 0))
  // A delivery cannot ask for more of a product than the stock holds: a red message says so while the quantity is typed (and the save is refused).
  const shortOf = (all: Line[], only?: string) => {
    const want = new Map<string, number>()
    for (const l of all) if (l.product) want.set(l.product, (want.get(l.product) ?? 0) + (l.qty || 0))
    for (const [id, qty] of want) {
      if (only && id !== only) continue
      const have = stock(store, id), name = nameOf(store, id)
      if (qty > have) return have <= 0 ? `${name} is out of stock.` : `Not enough stock of ${name}: only ${have} in stock.`
    }
    return ''
  }
  // a product that falls under its minimum once this delivery leaves: a warning (not an error) before anything is confirmed
  const lowAfter = (all: Line[], only?: string) => {
    const want = new Map<string, number>()
    for (const l of all) if (l.product) want.set(l.product, (want.get(l.product) ?? 0) + (l.qty || 0))
    for (const [id, qty] of want) {
      if (only && id !== only) continue
      const min = Number(store.products.find((p) => p.id === id)?.minimum ?? 0), left = stock(store, id) - qty
      if (min > 0 && left >= 0 && left < min) return `Low stock: only ${left} of ${nameOf(store, id)} will be left (minimum ${min}).`
    }
    return ''
  }
  const changeLine = (index: number, update: Partial<Line>) => {
    const next = lines.map((line, i) => i === index ? { ...line, ...update } : line)
    setLines(next)
    if (key === 'deliveries' && ('qty' in update || 'product' in update)) { const message = shortOf(next, next[index].product); if (message) notify?.(message); else { const low = lowAfter(next, next[index].product); if (low) toast(low) } }
  }
  let fields: ReactNode
  if (key === 'deliveries') fields = <>
    {grid(<>{partySelect(store.clients, 'Client')}{dateInput()}{text('time','Time',false,'time',String(note?.time ?? ''))}</>)}
    <fieldset className="grid gap-2"><legend className="mb-2 text-sm font-semibold">Product lines</legend>
      {lines.map((line, i) => <div key={i} className="grid grid-cols-2 items-end gap-2 rounded-lg border border-erp-line p-2.5 sm:grid-cols-[2fr_1fr_1fr_auto_auto]">
        {field('Product / REF', <select value={line.product} className={control} required onChange={(e) => {const product = store.products.find((p) => p.id === e.target.value);changeLine(i,{product:e.target.value,price:Number(product?.price ?? 0)})}}>{option('','Select…')}{store.products.filter((p) => p.status === 'Active' || p.id === line.product).map((p) => option(p.id, `${p.sku} · ${p.name}`))}</select>)}
        {field('Quantity', <input className={control} type="number" required min="1" step="1" value={line.qty || ''} onChange={(e) => changeLine(i,{qty:Number(e.target.value)})}/>)}
        {field('Unit price', <input className={control} type="number" required min="0" step=".01" value={line.price} onChange={(e) => changeLine(i,{price:Number(e.target.value)})}/>)}
        <span className="px-1 text-sm">Line total<strong className="flex min-h-11 items-center">{cash(line.price * line.qty)}</strong></span>
        <button type="button" className={flat} aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((prior) => prior.filter((_, idx) => idx !== i))}><Icon name="close"/></button>
      </div>)}
      <button type="button" className={`${button} w-fit`} onClick={() => setLines((prior) => [...prior,{product:'',qty:1,price:0}])}><Icon name="plus"/>Add product</button>
    </fieldset>
    {grid(<>{field('Discount (%)', <input className={control} type="number" min="0" max="100" step=".01" value={discount} onChange={(e) => setDiscount(Number(e.target.value))}/>)}<div className="rounded-lg bg-erp-bg p-2.5 text-sm">Delivery total <strong className="block text-xl">{cash(total)}</strong></div></>)}
    <p className="text-sm text-erp-muted">The delivery opens now. When the goods are handed over, mark it as delivered from its details: the stock goes out at that moment. This is not proof of payment.</p>
  </>
  else if (key === 'invoices' && scan) fields = <>
    {partySelect(store.clients, 'Client')}
    <div className="grid grid-cols-2 gap-3">
      {field('Date', <input className={control} name="date" type="date" required value={issue} onChange={(e) => setIssue(e.target.value)}/>)}{field('Due date', <input className={control} name="due" type="date" required value={due} onChange={(e) => setDue(e.target.value)}/>)}</div>
    {field('Invoice total', <input className={control} type="number" required min="0.01" step=".01" value={scanTotal} onChange={(e) => setScanTotal(e.target.value)}/>)}
    <UploadTile wide file={file} onFile={setFile} preview={preview} label="Scanned invoice" hint="Photo, scan or PDF of the paper invoice"/>
  </>
  else if (key === 'invoices') fields = <>
    {partySelect(store.clients, 'Client')}
    <div className="grid grid-cols-2 gap-3">
      {field('Date', <input className={control} name="date" type="date" required value={issue} onChange={(e) => setIssue(e.target.value)}/>)}{field('Due date', <input className={control} name="due" type="date" required value={due} onChange={(e) => setDue(e.target.value)}/>)}</div>
    {kind === 'Sales' && party && <fieldset className="max-h-44 overflow-auto rounded-lg border border-erp-line p-2.5"><legend className="px-2 text-sm font-semibold">Deliveries to link</legend>{linkedDeliveries.map((d) => <label key={d.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={ids.includes(d.id)} onChange={() => setIds((prior) => prior.includes(d.id) ? prior.filter((id) => id !== d.id) : [...prior,d.id])}/>{d.id} · {cash(amount(d))}</label>)}{!linkedDeliveries.length && <p className="p-2 text-sm text-erp-muted">No available delivery notes for this client.</p>}</fieldset>}
    {ids.length ? <p className="rounded-lg bg-erp-bg p-2.5 text-sm">Invoice total: <strong>{cash(linkedTotal)}</strong><span className="mt-1 block text-erp-muted">The linked deliveries give the items and the total. Unlink them to type the items yourself.</span></p>
      : <fieldset className="grid gap-2"><legend className="mb-2 text-sm font-semibold">Items</legend>
        {items.map((item, i) => <div key={i} className="grid gap-2 rounded-lg border border-erp-line p-2.5">
          <input className={control} aria-label="Item description" placeholder="Description" value={item.description} onChange={(e) => changeItem(i,{description:e.target.value})}/>
          <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-end gap-2">
            {field('Quantity', <input className={control} type="number" min="1" step="1" value={item.qty || ''} onChange={(e) => changeItem(i,{qty:Number(e.target.value)})}/>)}
            {field('Unit price', <input className={control} type="number" min="0" step=".01" value={item.price || ''} onChange={(e) => changeItem(i,{price:Number(e.target.value)})}/>)}
            <button type="button" className="grid size-9 place-items-center rounded-lg text-erp-muted hover:bg-erp-bg disabled:opacity-40" aria-label={`Remove item ${i + 1}`} disabled={items.length === 1} onClick={() => setItems((prior) => prior.filter((_, idx) => idx !== i))}><Icon name="close"/></button>
          </div>
        </div>)}
        <button type="button" className={`${button} w-fit`} onClick={() => setItems((prior) => [...prior,{description:'',qty:1,price:0}])}><Icon name="plus"/>Add item</button>
        <p className="text-sm">Invoice total: <strong>{cash(itemsTotal)}</strong></p>
      </fieldset>}
  </>
  else if (key === 'payments') fields = <>
    {field('Client', <select required className={control} value={party} onChange={(e) => { setParty(e.target.value); setBillId('') }}>{option('', 'Select a client')}{store.clients.map((c) => option(c.id, String(c.name)))}</select>)}
    {field('Pay', <select required value={billId} className={control} disabled={!party} onChange={(e) => setBillId(e.target.value)}>{option('', party ? (payOptions.length ? 'Select an invoice' : 'No invoice is waiting for payment') : 'Select a client first')}{payOptions.map((o) => option(o.id, `${o.id} · ${cash(remaining(store, o))} due`))}</select>)}
    {(validBill || validNote) && <div className="rounded-lg bg-erp-bg p-3 text-sm"><strong>{nameOf(store, validBill?.party ?? validNote?.party)}</strong> · {validBill ? 'Invoice' : 'Delivery note (BL)'} · Outstanding: {cash(dueNow)}</div>}
    {field('Date', <input className={control} name="date" type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)}/>)}
    {waiting.length > 0 && <p role="status" className="rounded-lg bg-[#fff4e0] p-3 text-sm text-[#9a5b00]">{payableNow <= 0 ? `Nothing can be paid yet: the products of ${waitingIds} are still on the way.` : `${cash(payableNow)} can be paid now. The products of ${waitingIds} are still on the way.`}</p>}
    <fieldset className="grid gap-2.5 rounded-xl border border-erp-line p-3"><legend className="px-2 text-sm font-semibold">How it is paid</legend>
      {parts.map((part, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 rounded-xl bg-erp-bg p-2.5">
        {field('Payment method', <select className={control} value={part.method} onChange={(e) => setPart(i, { method: e.target.value })}>{methods.map((m) => option(m, m))}</select>)}
        {field('Amount', <input className={control} type="number" min="0.01" step=".01" inputMode="decimal" placeholder="0" value={part.amount} onChange={(e) => setPart(i, { amount: e.target.value })}/>)}
        <div className="col-span-2 flex items-end gap-2"><div className="min-w-0 grow">{field('Reference number', <input className={control} value={part.reference} onChange={(e) => setPart(i, { reference: e.target.value })}/>)}</div>
          {parts.length > 1 && <button type="button" className={`${button} shrink-0`} aria-label={`Remove ${part.method}`} onClick={() => setParts((prior) => prior.filter((_, j) => j !== i))}><Icon name="close" className="size-4"/>Remove</button>}</div>
      </div>)}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={button} onClick={() => setParts((prior) => [...prior, { method: methods.find((m) => !prior.some((x) => x.method === m)) ?? methods[0], amount: '', reference: '' }])}><Icon name="plus" className="size-4"/>Add another method</button>
        {(validBill || validNote) && <button type="button" className={button} onClick={() => setParts((prior) => prior.map((x, j) => j === prior.length - 1 ? { ...x, amount: String(Math.max(0, round(dueNow - prior.slice(0, -1).reduce((n, y) => n + (Number(y.amount) || 0), 0)))) } : x))}>Fill the rest ({cash(Math.max(0, round(dueNow - parts.slice(0, -1).reduce((n, y) => n + (Number(y.amount) || 0), 0))))})</button>}
      </div>
      {(validBill || validNote) && <p className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${payValue > dueNow ? 'bg-[#fcebed] text-[#903546]' : 'bg-erp-bg'}`}><span>Paid now <strong>{cash(payValue)}</strong> of {cash(dueNow)}</span><span>{payValue > dueNow ? `Over by ${cash(round(payValue - dueNow))}` : `Left after: ${cash(balance)}`}</span></p>}
    </fieldset>
  </>
  else if (key === 'movements') fields = <>
    {grid(<>{field('Movement type', <select className={control} value={kind} onChange={(e) => setKind(e.target.value)}>{['Purchase receipt','Stock out','Adjustment in','Adjustment out'].map((n) => option(n,n))}</select>)}{related('product','Product',store.products,false,edit.party)}{field('Quantity',<input type="number" required min="1" step="1" className={control} value={qty || ''} onChange={(e) => setQty(Number(e.target.value))}/>)}{dateInput()}</>)}
    {kind === 'Purchase receipt' ? <>{text('reference','Supplier invoice / reference',true)}{related('party','Supplier',store.suppliers,true)}</> : text('reference','Reason / reference',true)}
    <p className="text-sm text-erp-muted">Saving confirms this movement and updates stock. Each confirmed movement remains in the audit history.</p>
  </>
  else if (key === 'clients' || key === 'suppliers') fields = <>{text('name','Company name',true)}{grid(<>{text('contact','Contact person',true)}{text('phone','Phone',false,'tel')}{text('address','Address')}{select('status','Status',['Active','Inactive'])}</>)}</>
  else if (key === 'products') fields = <>{grid(<>{text('name','Product name',true)}{text('sku','REF',true)}{related('category','Category',store.categories)}{related('supplier','Supplier',store.suppliers,true)}{number('cost','Purchase price')}{number('price','Selling price')}{select('unit','Unit',['Piece','Meter','Roll','Box','Kilogram'])}{select('status','Status',['Active','Inactive'])}{number('minimum','Minimum stock',old('minimum') || 0,0,'1')}{number('reserved','Reserved stock',old('reserved') || 0,0,'1')}</>)}{attachment('Product image (optional)','image/*')}{preview && <img src={preview} alt="Selected product image" className="size-20 rounded-lg object-cover" onError={(e) => {e.currentTarget.hidden = true}}/>}</>
  else if (key === 'expenses') fields = <>{grid(<>{select('category','Category',expenseCategories)}{number('total','Amount',old('total'),0.01)}{dateInput()}{select('method','Payment method',methods)}{select('status','Payment status',['Paid','Unpaid'])}</>)}{attachment('Receipt attachment (optional)')}</>
  else if (key === 'employees') fields = <>{text('name','Full name',true)}{grid(<>{text('cin','CIN (national ID card)',true)}{text('phone','Phone',false,'tel')}{text('position','Position',true)}{dateInput('date','Employment date')}{number('rate','Salary per day (DH)')}{select('status','Status',['Active','Inactive'])}</>)}{attachment('Employee document (optional)')}</>
  else if (key === 'attendance') fields = <>
    {edit.bulk ? <>
      {/* the day being filled: previous / next day around the date, and a "Today" shortcut */}
      <div role="group" aria-label="Day" className="flex flex-wrap items-center gap-1.5">
        <button type="button" aria-label="Previous day" className={`${button} !px-2.5`} onClick={() => { setRosterDate(offset(-1, rosterDate)); resetRows() }}><Icon name="left" className="size-4"/></button>
        <input form="attendance-form" name="date" type="date" required aria-label="Date" className={`${control} !w-auto`} value={rosterDate} onChange={(e) => { if (e.target.value) { setRosterDate(e.target.value); resetRows() } }}/>
        <button type="button" aria-label="Next day" className={`${button} !px-2.5`} onClick={() => { setRosterDate(offset(1, rosterDate)); resetRows() }}><Icon name="right" className="size-4"/></button>
        {rosterDate !== day() && <button type="button" className={button} onClick={() => { setRosterDate(day()); resetRows() }}>Today</button>}
      </div>
      {/* one row per employee: the extra cells of Late / On Leave and the night shift open in the same row */}
      <div className="rounded-xl border border-erp-line">
        <table className="w-full min-w-[62rem] table-fixed border-collapse text-sm">
          <colgroup><col className="w-[15%]"/><col className="w-[13%]"/><col className="w-[14%]"/><col className="w-[9%]"/><col className="w-[10%]"/><col className="w-[10%]"/><col className="w-[12%]"/><col className="w-[17%]"/></colgroup>
          <thead><tr className="text-start text-xs text-erp-muted">{['Employee', 'Attendance status', 'Arrival / left at', 'Hours late', 'Night shift', 'Overtime hours', 'DH per hour', 'Total'].map((h) => <th key={h} scope="col" className="px-2 py-2.5 text-start font-medium first:ps-3">{h}</th>)}</tr></thead>
          <tbody>
            {roster.map((e) => {
              const done = store.attendance.find((a) => a.employee === e.id && a.date === rosterDate)
              const state = stateOf(e)
              const id = String(e.id)
              // the night shift (overtime) of the day: on when the record already has overtime. The hours and the cost of one hour are typed freely, per employee and per day
              const night = rowNight[id] ?? (done ? Number(done.overtime) > 0 : false)
              const hours = rowHours[id] ?? (Number(done?.overtime) > 0 ? String(done?.overtime) : '')
              const cost = rowCost[id] ?? (Number(done?.overtimeRate) > 0 ? String(done?.overtimeRate) : '')
              const dash = <span className="text-erp-muted">—</span>
              const can = state === 'Present' || state === 'Late'
              return <tr key={`${e.id}-${rosterDate}`} className="border-t border-erp-line first:border-t-0">
                <td className="py-3 ps-3 pe-2 align-top"><p className="truncate font-semibold">{e.name}</p><p className="truncate text-xs text-erp-muted">{[e.position, e.id].filter(Boolean).join(' · ')}</p></td>
                <td className="px-2 py-3 align-top"><select name={`status_${e.id}`} aria-label={`Attendance status of ${String(e.name)}`} className={control} value={state} onChange={(ev) => setRowStatus((r) => ({ ...r, [id]: ev.target.value }))}>{attendanceStatuses.map((v) => option(v, v))}</select></td>
                {state === 'Late' ? <LateCells key={`late-${e.id}-${rosterDate}`} suffix={`_${e.id}`} name={String(e.name)} late={Number(done?.late ?? 0)} arrival={String(done?.arrival ?? '')}/>
                  : state === 'On Leave' ? <><LeaveCell key={`leave-${e.id}-${rosterDate}`} suffix={`_${e.id}`} name={String(e.name)} leftAt={String(done?.leftAt ?? '')}/><td className="px-2 py-3 align-top"><span className="inline-block pt-2">{dash}</span></td></>
                  : <><td className="px-2 py-3 align-top"><span className="inline-block pt-2">{dash}</span></td><td className="px-2 py-3 align-top"><span className="inline-block pt-2">{dash}</span></td></>}
                {can ? <>
                  <td className="px-2 py-3 align-top"><button type="button" role="switch" aria-checked={night} aria-label={`Night shift for ${String(e.name)}`} onClick={() => setRowNight((r) => ({ ...r, [id]: !night }))} className={`relative mt-1.5 h-6 w-11 shrink-0 rounded-full transition-colors ${night ? 'bg-erp-action' : 'bg-[#d4d4d4]'}`}><span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${night ? 'start-[1.375rem]' : 'start-0.5'}`}/></button></td>
                  <td className="px-2 py-3 align-top">{night ? <input name={`overtime_${e.id}`} aria-label={`Overtime hours of ${String(e.name)}`} className={control} type="number" min="0" max="24" step=".25" placeholder="Hours" value={hours} onChange={(ev) => setRowHours((r) => ({ ...r, [id]: ev.target.value }))}/> : <span className="inline-block pt-2">{dash}</span>}</td>
                  <td className="px-2 py-3 align-top">{night ? <input name={`overtimerate_${e.id}`} aria-label={`Cost of one overtime hour of ${String(e.name)}`} className={control} type="number" min="0" step=".01" placeholder="DH / hour" value={cost} onChange={(ev) => setRowCost((r) => ({ ...r, [id]: ev.target.value }))}/> : <span className="inline-block pt-2">{dash}</span>}</td>
                  <td className="px-2 py-3 align-top"><span className="inline-block whitespace-nowrap pt-2">{night && Number(hours) > 0 && Number(cost) > 0 ? <><span className="text-erp-muted">{Number(hours)} h × {Number(cost)} = </span><strong>{cash(round(Number(hours) * Number(cost)))}</strong></> : dash}</span></td>
                </> : <td colSpan={4} className="px-2 py-3 align-top"><span className="inline-block pt-2">{dash}</span></td>}
              </tr>
            })}
          </tbody>
        </table>
        {!roster.length && <p className="m-3 rounded-lg border border-dashed border-erp-line px-3 py-6 text-center text-sm text-erp-muted">No active employee yet. Add employees first.</p>}
      </div>
    </> : <>
      {field('Employee', <select name="employee" required className={control} value={oneEmployee} onChange={(e) => setOneEmployee(e.target.value)}>{option('', 'Select…')}{store.employees.map((r) => option(r.id, String(r.name)))}</select>)}
      {grid(<>{dateInput()}{field('Attendance status', <select name="status" className={control} value={oneStatus} onChange={(e) => setOneStatus(e.target.value)}>{attendanceStatuses.map((v) => option(v, v))}</select>)}{oneStatus === 'Late' ? <LateInputs late={Number(old('late') || 0)} arrival={String(old('arrival') || '')}/> : oneStatus === 'On Leave' ? <LeaveInputs leftAt={String(old('leftAt') || '')}/> : (() => { const who = store.employees.find((r) => r.id === oneEmployee); return who?.hasOvertime ? <div key={who.id} className="contents">{number('overtime',`Overtime hours · ${cash(Number(who.overtimeRate))}/h`,old('overtime') || who.overtimeHours || 0,0,'.25')}</div> : <p className="self-end pb-2 text-sm text-erp-muted">{who ? 'No overtime shift for this employee.' : ''}</p> })()}</>)}
    </>}
  </>
  else if (key === 'payroll') fields = <>{grid(<>{number('overtime','Overtime pay')}{number('bonus','Bonuses')}{number('deduction','Deductions')}</>)}</>
  else if (key === 'users') fields = <>{text('name','Full name',true)}{text('email','Email',true,'email')}{select('role','Role',roles)}{select('status','Status',['Active','Inactive'])}</>
  else fields = <>{text('name','Category name',true)}</>

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const str = (name: string) => String(form.get(name) ?? '').trim()
    const num = (name: string) => Number(str(name))
    const fail = (message: string) => setError(message)
    if (file && file.size > 15 * 1024 * 1024) return fail('Choose a file smaller than 15 MB.')
    const fileLink = () => file ? URL.createObjectURL(file) : record?.fileUrl?.toString()
    if (key === 'deliveries') {
      if (!store.clients.some((c) => c.id === party) || lines.some((l) => !l.product || l.qty < 1)) return fail('Select a client and valid products.')
      const short = shortOf(lines)
      if (short) return fail(short)
      const invoice = linked(store, deliveryId) ?? validBill
      if (invoice && (invoice.party !== party || invoice.type !== 'Sales')) return fail('The invoice must belong to this client.')
      if (note?.confirmed) return fail('Delivered deliveries cannot be edited.')
      if (note && !invoice && noteLeft(store, note) < 0) return fail('This delivery already has more payments than its amount.')
      if (note && !invoice && round(amount(note) - noteLeft(store, note)) > total) return fail('This change would reduce the delivery below the payments already received.')
      if (invoice && paidDeliveryChanges(invoice, store, deliveryId, total)) return fail('This change would reduce the invoice below the payments already allocated.')
      if (saving) return
      setSaving(true); setError('')
      let d: Delivery
      try {
        const input = { client: party, date: str('date'), time: str('time'), discount, notes: str('notes'), lines: lines.map((l) => ({ product: l.product, qty: l.qty, price: l.price })) }
        d = await (note ? updateDelivery(note.id, { ...input, version: note.version ?? 1 }) : createDelivery(input))
      } catch (e) { setSaving(false); const message = e instanceof Error ? e.message : 'The delivery could not be saved.'; return fail(message) }
      // a new delivery note goes by itself into the open invoice of its client; when there is none (or it is fully paid) a new invoice starts
      let autoInvoices = invoice ? store.invoices.map((x) => x.id === invoice.id ? { ...x, links:[...new Set([...x.links,d.id])],total:round(x.total - (note && x.links.includes(note.id) ? amount(note) : 0) + total) } : x) : store.invoices
      let autoDetail = d.id
      if (!note) {
        const open = store.invoices.find((b) => b.type === 'Sales' && b.party === party && b.links.length > 0 && !b.items && !b.attachment)
        if (open) { autoInvoices = store.invoices.map((x) => x.id === open.id ? { ...x, links:[...x.links,d.id],total:round(x.total + amount(d)) } : x); autoDetail = `${d.id} · ${open.id}` }
        else { const fresh: Bill = { id: next(store.invoices,'INV'), party, type: 'Sales', date: d.date, due: offset(14, d.date), links: [d.id], total: amount(d) }; autoInvoices = [fresh, ...store.invoices]; autoDetail = `${d.id} · ${fresh.id}` }
      }
      commit({...store,deliveries: note ? store.deliveries.map((x) => x.id === d.id ? d : x) : [d,...store.deliveries],
        invoices: autoInvoices},note ? 'Delivery updated' : 'Delivery created',autoDetail)
    } else if (key === 'invoices') {
      if (!party || str('due') < str('date')) return fail('Choose a valid account and a due date on or after the invoice date.')
      if (bill && bill.party !== party && store.payments.some((p) => p.invoice === bill.id)) return fail('The account cannot change after payments are allocated.')
      if (bill && store.payments.some((p) => p.invoice === bill.id && p.delivery && !ids.includes(p.delivery))) return fail('A payment references one of the selected delivery notes. Keep it linked.')
      if (scan && !file && !bill?.attachment) return fail('Upload the scanned invoice.')
      const typed = ids.length || scan ? [] : items.filter((i) => i.description.trim() || i.price).map((i) => ({ description: i.description.trim(), qty: i.qty, price: i.price }))
      if (typed.some((i) => !i.description || !(i.qty > 0) || i.price < 0)) return fail('Each item needs a description, a quantity and a price.')
      const invoiceTotal = scan ? round(Number(scanTotal) || 0) : ids.length ? linkedTotal : round(typed.reduce((n, i) => n + i.qty * i.price, 0))
      if (!(invoiceTotal > 0) || (bill && round(bill.total - remaining(store,bill)) > invoiceTotal)) return fail('The invoice total must be positive and cannot be below payments already allocated.')
      const data: Bill = {id:bill?.id ?? next(store.invoices,'INV'),party,type:kind as Bill['type'],date:str('date'),due:str('due'),links:kind === 'Sales' ? ids : [],total:invoiceTotal,attachment:fileLink() || bill?.attachment,items:typed.length ? typed : undefined,notes:str('notes') || undefined}
      commit({...store,invoices:bill ? store.invoices.map((x) => x.id === data.id ? data : x) : [data,...store.invoices]},bill ? 'Invoice updated' : 'Invoice created',data.id)
    } else if (key === 'payments') {
      const delivery = str('delivery')
      const used = parts.map((x) => ({ ...x, value: round(Number(x.amount) || 0) })).filter((x) => x.value > 0)
      const value = round(used.reduce((n, x) => n + x.value, 0))
      if (waiting.length && value > payableNow) return fail(payableNow <= 0 ? `The payment can't be registered yet: the products of ${waitingIds} have not been delivered yet.` : `Only ${cash(payableNow)} can be paid now: the products of ${waitingIds} have not been delivered yet.`)
      if ((!validBill && !validNote) || !used.length || value > dueNow) return fail('Choose what is paid. The total must be greater than zero and no more than what is still due.')
      if (validBill && delivery && !validBill.links.includes(delivery)) return fail('The delivery must be linked to this invoice.')
      // ONE payment, whatever the number of methods: its total, and the part paid with each method (kept in `parts`, shown on the receipt)
      const split = used.map((x) => ({ method: x.method, amount: x.value, reference: x.reference.trim() }))
      const payment = {id:next(store.payments,'PAY'),invoice:validBill?.id ?? '',date:str('date'),total:value,method:[...new Set(split.map((x) => x.method))].join(' + '),reference:split.map((x) => x.reference).filter(Boolean).join(' / '),parts:split,notes:str('notes'),delivery:validBill ? (delivery || undefined) : validNote?.id,...(file ? {file:file.name,fileUrl:fileLink()} : {})}
      commit({...store,payments:[payment,...store.payments]},'Payment registered',`${payment.id} · ${validBill?.id ?? validNote?.id}`)
    } else if (key === 'movements') {
      const product = str('product')
      if (!product || !(qty > 0) || !str('reference')) return fail('Choose a product, a quantity and a reference.')
      if (saving) return
      setSaving(true); setError('')
      try {
        const r = await createMovement({ product, type: kind, qty, date: str('date'), reference: str('reference'), party: str('party') || undefined })
        commit({...store,movements:[r.movement,...store.movements],products:store.products.map((p) => p.id === r.stock.id ? { ...p, stock: r.stock.stock } : p)},'Stock movement confirmed',String(r.movement.id))
      } catch (e) { setSaving(false); return fail(e instanceof Error ? e.message : 'The movement could not be saved.') }
    } else if (key === 'attendance') {
      const employees = edit.bulk ? store.employees.filter((e) => e.status === 'Active').map((e) => e.id) : [str('employee')]
      if (!employees.length) return fail('Select at least one employee.')
      const changedDates = [str('date'), String(record?.date ?? '')]
      if (store.payroll.some((p) => ['Approved','Locked'].includes(String(p.status)) && changedDates.some((d) => d >= String(p.week) && d <= offset(6,String(p.week))))) return fail('This date belongs to an approved or locked payroll week.')
      for (const employee of employees) {
        const st = edit.bulk ? str(`status_${employee}`) : str('status'), sfx = edit.bulk ? `_${employee}` : ''
        if (st === 'Late' && !(num(`late${sfx}`) > 0)) return fail(`Enter the arrival time or the hours late${edit.bulk ? ` for ${nameOf(store, employee)}` : ''}.`)
      }
      const updated = [...store.attendance]
      for (const employee of employees) {
        const direct = updated.findIndex((x) => x.id === edit.id)
        const match = updated.findIndex((x) => x.employee === employee && x.date === str('date'))
        if (direct >= 0 && match >= 0 && direct !== match) return fail('An attendance record already exists for this employee and date.')
        const i = direct >= 0 ? direct : match
        const data = {id: i >= 0 ? updated[i].id : next(updated,'ATT'),employee,date:str('date'),status:edit.bulk ? str(`status_${employee}`) : str('status'),approval:'Approved',overtime:edit.bulk ? num(`overtime_${employee}`) : (str('status') === 'Late' ? 0 : num('overtime')),late:edit.bulk ? (str(`status_${employee}`) === 'Late' ? num(`late_${employee}`) : 0) : (str('status') === 'Late' ? num('late') : 0),arrival:edit.bulk ? (str(`status_${employee}`) === 'Late' ? str(`arrival_${employee}`) : '') : (str('status') === 'Late' ? str('arrival') : ''),overtimeRate:edit.bulk ? (['Present', 'Late'].includes(str(`status_${employee}`)) && num(`overtime_${employee}`) > 0 ? num(`overtimerate_${employee}`) || 0 : 0) : 0,leftAt:edit.bulk ? (str(`status_${employee}`) === 'On Leave' ? str(`leftat_${employee}`) : '') : (str('status') === 'On Leave' ? str('leftat') : '')}
        if (i >= 0) updated[i] = data; else updated.unshift(data)
      }
      const payroll = store.payroll.filter((p) => p.status !== 'Draft' || !changedDates.some((d) => d >= String(p.week) && d <= offset(6,String(p.week))))
      commit({...store,attendance:updated,payroll},'Attendance recorded',`${employees.length} employee record${employees.length === 1 ? '' : 's'}`)
    } else if (key === 'payroll' && record) {
      if (record.status !== 'Draft') return fail('Only draft payroll lines can be edited.')
      const data = {...record,overtime:num('overtime'),bonus:num('bonus'),deduction:num('deduction'),net:round(Number(record.base) + num('overtime') + num('bonus') - num('deduction') - Number(record.lateCut ?? 0) - Number(record.advance ?? 0))}
      if (data.net < 0) return fail('Deductions cannot exceed gross pay.')
      commit({...store,payroll:store.payroll.map((p) => p.id === record.id ? data : p)},'Payroll line updated',record.id)
    } else {
      const collection = (store as unknown as Record<string, Entry[]>)[key] ?? []
      const data: Entry = { ...record, id: existing?.id ?? next(collection,prefixes[key] ?? 'REC') }
      const numeric = ['cost','price','minimum','reserved','rate','total']
      for (const [name,value] of form) data[name] = numeric.includes(name) ? Number(value) : String(value).trim()
      if (key === 'products' && collection.some((p) => p.id !== data.id && String(p.sku).toLowerCase() === String(data.sku).toLowerCase())) return fail('That REF is already in use.')
      if (file) { data.file = file.name; data.fileUrl = fileLink() }
      commit({...store,[key]:existing ? collection.map((r) => r.id === data.id ? data : r) : [data,...collection]},`${({ expenses: 'Expense', categories: 'Category', products: 'Product' } as Partial<Record<Key, string>>)[key] ?? 'Record'} ${existing ? 'updated' : 'created'}`,String(data.name ?? data.description ?? data.id))
    }
  }
  // an invoice is typed on the left while its sheet is drawn on the right
  const sheet = key === 'invoices' && !scan ? buildSheet(store, workspace, { number: bill?.id ?? next(store.invoices,'INV'), sales: kind === 'Sales', party, date: issue, due, ids, items, notes, status: bill ? billStatus(store, bill) : 'draft', paid: bill ? paid(store, bill) : 0 }) : undefined
  // a payment is typed on the left while its receipt is printed on the right
  const target = validBill ?? validNote
  const ticket = key === 'payments' ? <div className="mx-auto my-auto w-full max-w-[26rem]"><ReceiptTicket data={{ storeName: workspace, number: next(store.payments,'PAY'), date: pretty(payDate), client: target ? nameOf(store, target.party) : '—', invoice: target?.id ?? '—', kind: validNote ? 'delivery' : undefined, method: parts.filter((x) => Number(x.amount) > 0).map((x) => x.method).join(' + ') || parts[0].method, reference: parts.map((x) => x.reference.trim()).filter(Boolean).join(' / '), parts: parts.filter((x) => Number(x.amount) > 0).map((x) => ({ method: x.method, amount: cash(Number(x.amount)), reference: x.reference.trim() })), amount: cash(payValue), invoiceTotal: validBill ? cash(validBill.total) : validNote ? cash(amount(validNote)) : '—', balance: cash(balance), settled: !!target && payValue > 0 && balance <= 0, stamp: target && payValue > 0 ? undefined : 'DRAFT', notes: payNotes, proofUrl: preview || undefined }}/></div> : undefined
  return <Modal title={title} close={close} width={edit.bulk ? 'w-[min(96vw,80rem)]' : undefined} aside={scan ? <ScanPreview file={file} url={preview || bill?.attachment}/> : sheet ? <InvoiceSheet live data={sheet}/> : ticket}><form id="attendance-form" onSubmit={submit} className="grid gap-3.5">
    {fields}
    <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={close} className={button}>Cancel</button><button type="submit" disabled={saving} className={primary}><Icon name="check"/>{key === 'deliveries' ? 'Open delivery' : 'Save record'}</button></div>
  </form></Modal>
}

function paidDeliveryChanges(b: Bill, s: Store, id: string, total: number) {
  const old = s.deliveries.find((d) => d.id === id && b.links.includes(d.id))
  return round(b.total - (old ? amount(old) : 0) + total) < round(b.total - remaining(s,b))
}

/** The file picker as a rounded tile: an upload "avatar" while empty, the picture (or a document icon + name) once chosen. */
export function UploadTile({ file, onFile, preview, label, hint, wide = false }: { file?: File; onFile: (f?: File) => void; preview: string; label: string; hint: string; wide?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const image = !!file && file.type.startsWith('image/')
  return <div className={wide ? 'grid gap-1.5' : 'grid content-start gap-1.5'}>
    <label className={`group relative grid cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-erp-line bg-erp-bg/60 p-3 text-center transition-colors hover:border-erp-primary focus-within:border-erp-primary ${wide ? 'min-h-32' : 'aspect-square'}`}>
      <input ref={input} type="file" accept="image/*,application/pdf" className="sr-only" aria-label={label} onChange={(e) => onFile(e.target.files?.[0])}/>
      {file ? <>
        {image ? <img src={preview} alt="" className="absolute inset-0 size-full object-cover"/> : <span className="grid justify-items-center gap-1.5"><span className="grid size-10 place-items-center rounded-full bg-white text-erp-primary shadow-sm"><Icon name="doc"/></span><span className="line-clamp-2 break-all text-xs font-medium">{file.name}</span></span>}
        <button type="button" aria-label="Remove file" className="absolute end-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-[#2B2B2B] text-white" onClick={(e) => { e.preventDefault(); onFile(undefined); if (input.current) input.current.value = '' }}><Icon name="close" className="size-3.5"/></button>
      </> : <span className="grid justify-items-center gap-1.5">
        <span className="grid size-11 place-items-center rounded-full bg-white text-erp-primary shadow-sm transition-transform group-hover:-translate-y-0.5"><Icon name="upload"/></span>
        <span className="text-sm font-semibold">{label}</span><span className="text-xs text-erp-muted">{hint}</span>
      </span>}
    </label>
    {file && <p className="truncate text-xs text-erp-muted">{file.name}</p>}
  </div>
}

/** The uploaded paper invoice, shown big on the dark box. */
function ScanPreview({ file, url }: { file?: File; url?: string }) {
  const frame = 'size-full min-h-[24rem] flex-1 rounded-xl bg-white object-contain'
  return <div className="flex min-h-[24rem] flex-1 flex-col">
    <p className="mb-2.5 text-sm font-semibold text-white">Scanned invoice</p>
    {url ? (file ? file.type.startsWith('image/') : false) ? <img src={url} alt="Scanned invoice" className={frame}/> : <iframe src={url} title="Scanned invoice" className={frame}/>
      : <div className="grid flex-1 place-items-center rounded-xl border-2 border-dashed border-white/20 text-center text-white/70"><span className="grid justify-items-center gap-2"><span className="grid size-12 place-items-center rounded-full bg-white/10"><Icon name="upload"/></span><span className="text-sm">The scan appears here once you choose a file.</span></span></div>}
  </div>
}
