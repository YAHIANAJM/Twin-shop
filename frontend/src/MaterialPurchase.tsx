import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from './auth/AuthContext'
import { toast } from './erpToast'
import { cash, day, pretty, round, type Entry } from './erpData'
import { UploadTile } from './erpEditor'
import { MaterialArt, kindOf } from './MaterialArt'
import { resized } from './PeopleModal'
import { Badge, Field, Icon, Modal, button, control, primary } from './erpUI'
import { addDocument, createPurchase, deletePurchase, listDocuments, listPurchases, lookupMaterials, openDocument, payPurchase, readAsDataUrl, type DocKind, type Purchase, type PurchaseDoc } from './materialsApi'

const MAX_FILE = 3 * 1024 * 1024
/** How a material is counted: the price is always for ONE of these (5 per kg x 200 kg = 1,000). */
export const UNITS = ['Piece', 'Kg', 'Metre', 'Roll', 'Cone', 'Box', 'Litre']
/** What a clothes factory usually buys, with the unit it is usually counted in. Anything else: "Other" at the end of the list. */
const PRESETS: { group: string; items: [string, string][] }[] = [
  { group: 'Fabrics', items: [['Cotton fabric', 'Metre'], ['Polyester fabric', 'Metre'], ['Linen fabric', 'Metre'], ['Denim', 'Metre'], ['Jersey (knit) fabric', 'Kg'], ['Fleece', 'Kg'], ['Satin', 'Metre'], ['Viscose fabric', 'Metre'], ['Wool fabric', 'Metre'], ['Lining fabric', 'Metre'], ['Interlining (fusible)', 'Metre'], ['Rib / cuff knit', 'Kg']] },
  { group: 'Thread and sewing', items: [['Sewing thread', 'Cone'], ['Embroidery thread', 'Cone'], ['Elastic band', 'Metre'], ['Ribbon', 'Metre'], ['Drawstring cord', 'Metre'], ['Velcro', 'Metre'], ['Needles', 'Box']] },
  { group: 'Trims', items: [['Buttons', 'Piece'], ['Snap buttons', 'Piece'], ['Zippers', 'Piece'], ['Rivets', 'Piece'], ['Hooks and eyes', 'Piece'], ['Shoulder pads', 'Piece']] },
  { group: 'Labels and packaging', items: [['Main labels', 'Piece'], ['Care labels', 'Piece'], ['Hang tags', 'Piece'], ['Poly bags', 'Piece'], ['Hangers', 'Piece'], ['Carton boxes', 'Piece'], ['Adhesive tape', 'Roll'], ['Tissue paper', 'Kg']] },
  { group: 'Dyes and printing', items: [['Fabric dye', 'Kg'], ['Screen print ink', 'Kg']] },
]
const NEW = '__new'

/** Record what we bought from a supplier: the material, how much, the price of ONE unit (piece, kg, metre... free text) and, if we have it, the supplier's quote (devis). */
export function PurchaseModal({ suppliers, close, saved, material }: { suppliers: Entry[]; close: () => void; saved: (code: string, material: string) => void; material?: { name: string; image?: string } }) {
  const [known, setKnown] = useState<{ id: string; name: string; unit: string }[]>([])
  const [choice, setChoice] = useState(material?.name ?? '') // a name from the list, or NEW = a material that is not listed
  const [custom, setCustom] = useState('')
  const [unit, setUnit] = useState('Piece')
  const [supplier, setSupplier] = useState('')
  const [qty, setQty] = useState('')
  const [price, setPrice] = useState('')
  const [date, setDate] = useState(day())
  const [notes, setNotes] = useState('')
  const [pay, setPay] = useState<'none' | 'part' | 'full'>('none') // has the supplier been paid for this purchase?
  const [paidNow, setPaidNow] = useState('')
  const [file, setFile] = useState<File>()
  const [image, setImage] = useState('') // the picture of the material (optional): without it, the icon of its kind is drawn
  const setError = (message: string) => { if (message) toast(message, true) } // errors show as a toast, never inside the form
  const [busy, setBusy] = useState(false)
  useEffect(() => { lookupMaterials().then(setKnown).catch(() => undefined) }, [])
  const name = (choice === NEW ? custom : choice).trim()
  const match = known.find((m) => m.name.toLowerCase() === name.toLowerCase()) // a material already bought keeps its unit
  const shownUnit = match?.unit ?? unit
  const units = UNITS.some((u) => u.toLowerCase() === shownUnit.toLowerCase()) ? UNITS : [...UNITS, shownUnit]
  const preset = new Set(PRESETS.flatMap((g) => g.items.map(([n]) => n.toLowerCase())))
  const mine = known.filter((m) => !preset.has(m.name.toLowerCase()))
  const pick = (value: string) => { setChoice(value); const unitOf = PRESETS.flatMap((g) => g.items).find(([n]) => n === value)?.[1]; if (unitOf) setUnit(unitOf) }
  const total = round((Number(qty) || 0) * (Number(price) || 0))
  const paid = pay === 'full' ? total : pay === 'part' ? round(Number(paidNow) || 0) : 0

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!name) return setError('Choose the material, or add a new one.')
    if (pay === 'part' && (paid <= 0 || paid >= total)) return setError(paid >= total && total > 0 ? 'Choose "Paid in full" when the whole amount was paid.' : 'Enter the amount already paid.')
    if (file && file.size > MAX_FILE) return setError('Choose a file smaller than 3 MB.')
    if (file && !/^(application\/pdf|image\/(png|jpeg|webp))$/.test(file.type)) return setError('The quote must be a PDF, PNG, JPG or WebP file.')
    setBusy(true); setError('')
    try {
      const p = await createPurchase({ material: name, unit: shownUnit, supplier: supplier || undefined, qty: Number(qty), unitPrice: Number(price), date, notes: notes.trim(), paid, ...(image ? { image } : {}), ...(file ? { quoteName: file.name, quoteData: await readAsDataUrl(file) } : {}) })
      saved(p.id, name)
    } catch (e) { setError(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Could not save. Check your connection and try again.'); setBusy(false) }
  }

  return <Modal title={material ? `Edit stock · ${material.name}` : 'Record a purchase'} close={close}>
    <form onSubmit={submit} className="grid gap-3.5">
      {/* the same shape as "Add client / employee": a picture on the left, a thin line, the fields on the right */}
      <div className="grid gap-6 sm:grid-cols-[18rem_1px_minmax(0,1fr)] sm:gap-8">
        <div className="mx-auto grid w-52 content-start gap-2.5">
          <span className="grid aspect-square w-full place-items-center overflow-hidden rounded-2xl border border-erp-line bg-white p-3">
            {(image || material?.image) ? <img src={image || material?.image} alt="Material picture" draggable={false} className="size-full select-none rounded-xl object-contain"/> : <MaterialArt kind={kindOf(name)} className="size-full"/>}
          </span>
          <div className="flex gap-2">
            <label className={`${button} min-w-0 grow cursor-pointer`}><Icon name="upload" className="size-4"/>Upload image<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Upload an image of the material" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) resized(f, true).then((url) => { setImage(url) }).catch((err: Error) => setError(err.message)) }}/></label>
            {image && <button type="button" className={`${button} !px-0 size-10 shrink-0 sm:size-9`} aria-label="Remove the image" title="Remove the image" onClick={() => setImage('')}><Icon name="close" className="size-4"/></button>}
          </div>
        </div>
        <div aria-hidden="true" className="hidden bg-erp-line sm:block"/>
        <div className="grid w-full max-w-[26rem] content-start gap-3.5 justify-self-center">
          <Field label="Material purchased" required>
            <select className={control} required value={choice} onChange={(e) => pick(e.target.value)}>
              <option value="">Select a material…</option>
              {mine.length > 0 && <optgroup label="Already bought">{mine.map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}</optgroup>}
              {PRESETS.map((g) => <optgroup key={g.group} label={g.group}>{g.items.map(([n]) => <option key={n} value={n}>{n}</option>)}</optgroup>)}
              <option value={NEW}>Other: add a new material…</option>
            </select>
          </Field>
          {choice === NEW && <Field label="New material name" required><input className={control} required autoFocus maxLength={120} value={custom} onChange={(e) => setCustom(e.target.value)}/></Field>}
          <Field label="Supplier"><select className={control} value={supplier} onChange={(e) => setSupplier(e.target.value)}><option value="">None</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{String(s.name)}</option>)}</select></Field>
          {/* the supplier's quote is an input like the others: an upload icon, then the name of the file once chosen */}
          <div className="grid min-w-0 gap-1.5 text-sm font-medium"><span>Supplier quote (devis)</span>
            <label className={`${control} flex cursor-pointer items-center gap-2 focus-within:border-erp-primary`}>
              <Icon name="upload" className="size-4 shrink-0 text-erp-muted"/>
              <span className={`min-w-0 grow truncate ${file ? '' : 'text-erp-muted'}`}>{file ? file.name : 'Choose a PDF or a photo'}</span>
              {file && <button type="button" aria-label="Remove the quote" className="grid size-6 shrink-0 place-items-center rounded-full text-erp-muted hover:bg-erp-bg" onClick={(e) => { e.preventDefault(); setFile(undefined) }}><Icon name="close" className="size-3.5"/></button>}
              <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="sr-only" aria-label="Supplier quote" onChange={(e) => { setFile(e.target.files?.[0]); e.target.value = '' }}/>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
        <Field label="Quantity" required><input className={control} type="number" required min="0.001" step="any" value={qty} onChange={(e) => setQty(e.target.value)}/></Field>
        <Field label="Measured in" required><select className={`${control} ${match ? 'bg-erp-bg' : ''}`} required disabled={!!match} value={shownUnit} onChange={(e) => setUnit(e.target.value)}>{units.map((u) => <option key={u} value={u}>{u}</option>)}</select></Field>
        <Field label={`Price for 1 ${shownUnit}`} required><input className={control} type="number" required min="0" step="any" value={price} onChange={(e) => setPrice(e.target.value)}/></Field>
        <Field label="Date" required><input className={control} type="date" required value={date} onChange={(e) => setDate(e.target.value)}/></Field>
      </div>
      <p className="rounded-lg bg-erp-bg p-3 text-sm">Total of this purchase: <strong>{cash(total)}</strong>{total > 0 && <span className="ms-2 text-erp-muted">{Number(qty)} {shownUnit} × {cash(Number(price))}</span>}</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Payment to the supplier"><select className={control} value={pay} onChange={(e) => setPay(e.target.value as 'none' | 'part' | 'full')}><option value="none">Not paid yet</option><option value="part">Partially paid</option><option value="full">Paid in full</option></select></Field>
        {pay === 'part' ? <Field label="Amount already paid" required><input className={control} type="number" required min="0.01" step="any" value={paidNow} onChange={(e) => setPaidNow(e.target.value)}/></Field> : <p className="self-end pb-2 text-sm text-erp-muted">{pay === 'full' ? 'Nothing left to pay.' : total > 0 ? `${cash(total)} left to pay.` : ''}</p>}
      </div>
      {pay === 'part' && total > 0 && <p className="-mt-1.5 text-sm text-erp-muted">Left to pay: <strong className="text-erp-text">{cash(Math.max(0, round(total - paid)))}</strong></p>}
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={close} className={button}>Cancel</button><button type="submit" disabled={busy} className={primary}><Icon name="check"/>{busy ? 'Saving…' : 'Save purchase'}</button></div>
    </form>
  </Modal>
}

/** Status of what was paid for a purchase, with a "Register payment" button while something is left to pay. */
export function PurchasePayment({ id, total, paid, status, changed, compact = false }: { id: string; total: number; paid: number; status: string; changed: (paid: number) => void; compact?: boolean }) {
  const left = round(total - paid)
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (event: FormEvent) => {
    event.preventDefault(); event.stopPropagation()
    const n = round(Number(amount))
    if (!(n > 0) || n > left) return toast(n > left ? `Only ${cash(left)} is left to pay.` : 'Enter the amount paid.', true)
    setBusy(true)
    try { const r = await payPurchase(id, n); toast(`Payment registered · ${id} · ${cash(n)}`); setOpen(false); setAmount(''); changed(r.paid) } catch (e) { toast(e instanceof Error ? e.message : 'Could not save the payment.', true) } finally { setBusy(false) }
  }
  return <span className={`inline-flex flex-wrap items-center gap-2 ${compact ? 'justify-end' : ''}`}>
    <Badge value={status}/>
    {status !== 'Paid' && <span className="text-xs text-erp-muted">{cash(paid)} paid · {cash(left)} left</span>}
    {status !== 'Paid' && !open && <button type="button" className={button} onClick={(e) => { e.stopPropagation(); setAmount(String(left)); setOpen(true) }}>Register payment</button>}
    {open && <span className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}><input className={`${control} !w-28`} type="number" min="0.01" max={left} step="any" autoFocus aria-label="Amount paid" value={amount} onChange={(e) => setAmount(e.target.value)}/><button type="button" disabled={busy} className={primary} onClick={save}>Save</button><button type="button" className={button} onClick={() => setOpen(false)}>Cancel</button></span>}
  </span>
}

const docKinds: [DocKind, string][] = [['BL', 'Delivery note (BL)'], ['Devis', 'Quote (devis)'], ['Facture', 'Invoice (facture)'], ['Other', 'Other paper']]
const kindLabel = (k: string) => docKinds.find(([v]) => v === k)?.[1] ?? k
const sizeOf = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : n > 0 ? `${Math.max(1, Math.round(n / 1000))} KB` : ''

/** The papers of one purchase: every BL, quote or invoice kept as a PDF or a picture, and a small form to add one more. */
function PurchaseDocuments({ purchase, close, counted }: { purchase: string; close: () => void; counted: (n: number) => void }) {
  const [docs, setDocs] = useState<PurchaseDoc[] | null>(null)
  const [kind, setKind] = useState<DocKind>('BL')
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => { listDocuments(purchase).then((d) => { setDocs(d); counted(d.length) }).catch((e: Error) => toast(e.message, true)) // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [purchase])
  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) { setPreview(''); return }
    const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url)
  }, [file])
  async function add() {
    if (!file || saving) return
    if (!/^(application\/pdf|image\/(png|jpeg|webp))$/.test(file.type)) return toast('The paper must be a PDF, PNG, JPG or WebP file.', true)
    if (file.size > 3 * 1024 * 1024) return toast('The file is too big: 3 MB at most.', true)
    setSaving(true)
    try {
      const d = await addDocument(purchase, { kind, name: file.name, data: await readAsDataUrl(file) })
      const next = [d, ...(docs ?? [])]
      setDocs(next); counted(next.length); setFile(undefined); toast(`${kindLabel(kind)} saved`)
    } catch (e) { toast(e instanceof Error ? e.message : 'The document could not be saved.', true) }
    finally { setSaving(false) }
  }
  return <Modal title={`Documents · ${purchase}`} close={close} width="w-[min(94vw,40rem)]">
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-2xl bg-[#f2f1ef] p-4">
        <p className="text-sm font-semibold">Add a paper</p>
        <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-3">
          <UploadTile file={file} onFile={setFile} preview={preview} label="Choose a file" hint="PDF or photo, 3 MB at most"/>
          <div className="grid content-start gap-3">
            <label className="grid gap-1.5 text-sm font-medium">Kind of paper<select className={control} value={kind} onChange={(e) => setKind(e.target.value as DocKind)}>{docKinds.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
            <button type="button" className={primary} disabled={!file || saving} onClick={() => { void add() }}><Icon name="upload" className="size-4"/>{saving ? 'Saving…' : 'Add to this purchase'}</button>
          </div>
        </div>
      </div>
      {!docs && <p className="text-sm text-erp-muted">Loading…</p>}
      {docs && !docs.length && <p className="rounded-xl border border-dashed border-erp-line px-3 py-6 text-center text-sm text-erp-muted">No paper yet: add the BL, the quote or the invoice of this purchase.</p>}
      {docs && docs.length > 0 && <ul className="grid gap-2" aria-label="Documents">{docs.map((d) => <li key={d.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-erp-line p-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-erp-bg text-erp-muted"><Icon name="doc"/></span>
        <span className="min-w-0 grow"><span className="block truncate text-sm font-semibold">{d.name}</span><span className="block truncate text-xs text-erp-muted">{kindLabel(d.kind)} · {pretty(d.date)}{sizeOf(d.size) ? ` · ${sizeOf(d.size)}` : ''}</span></span>
        <button type="button" className={`${button} shrink-0`} onClick={() => { openDocument(purchase, d.id).catch((e: Error) => toast(e.message, true)) }}>Open</button>
      </li>)}</ul>}
    </div>
  </Modal>
}

/** Every purchase of one material, with its papers (BL, quote, invoice). */
export function PurchasesModal({ code, name, close, changed }: { code: string; name: string; close: () => void; changed?: () => void }) {
  const [rows, setRows] = useState<Purchase[] | null>(null)
  const [asking, setAsking] = useState('') // the purchase waiting for "Delete? Yes / No"
  const [failed, setFailed] = useState(false)
  const [papersOf, setPapersOf] = useState('') // the purchase whose documents are open
  const setError = (message: string) => { if (message) toast(message, true) } // errors show as a toast, never inside the form
  useEffect(() => { listPurchases(code).then(setRows).catch((e: Error) => { setFailed(true); setError(e.message) }) }, [code])
  return <Modal title={`Purchases · ${name}`} close={close}>
    {!rows && !failed && <p className="text-sm text-erp-muted">Loading…</p>}
    {rows && !rows.length && <p className="rounded-xl border border-dashed border-erp-line px-3 py-6 text-center text-sm text-erp-muted">No purchase yet.</p>}
    {rows && rows.length > 0 && <div className="overflow-auto rounded-xl border border-erp-line"><table className="w-full min-w-[44rem] text-start text-sm"><thead className="bg-erp-bg text-erp-muted"><tr>{['Date', 'Supplier', 'Quantity', 'Price for one unit', 'Total', 'Payment', ''].map((h) => <th key={h} className="px-3 py-2 text-start font-medium">{h}</th>)}</tr></thead>
      <tbody>{rows.map((p) => <tr key={p.id} className="border-t border-erp-line"><td className="px-3 py-2">{pretty(p.date)}</td><td className="px-3 py-2">{p.supplier || 'None'}</td><td className="px-3 py-2">{p.qty} {p.unit}</td><td className="px-3 py-2">{cash(p.unitPrice)}</td><td className="px-3 py-2 font-medium">{cash(p.total)}</td><td className="px-3 py-2"><PurchasePayment id={p.id} total={p.total} paid={p.paid} status={p.status} changed={(paid) => { setRows((r) => r?.map((x) => x.id === p.id ? { ...x, paid, status: round(x.total - paid) <= 0 ? 'Paid' : 'Partially Paid' } : x) ?? r); changed?.() }}/></td>
        <td className="whitespace-nowrap px-3 py-2 text-end">{asking === p.id ? <span className="me-2 inline-flex items-center gap-1 text-sm">Delete?<button type="button" className={button} onClick={() => { setAsking(''); deletePurchase(p.id).then(() => { setRows((r) => r?.filter((x) => x.id !== p.id) ?? r); toast(`Purchase deleted · ${p.id}`); changed?.() }).catch((e: Error) => setError(e.message)) }}>Yes</button><button type="button" className={button} onClick={() => setAsking('')}>No</button></span> : <button type="button" className="me-2 inline-grid size-9 place-items-center rounded-lg text-erp-muted hover:bg-[#fcebed] hover:text-[#b3261e]" aria-label={`Delete ${p.id}`} title="Delete" onClick={() => setAsking(p.id)}><Icon name="trash" className="size-4"/></button>}<button type="button" className={button} onClick={() => setPapersOf(p.id)}><Icon name="doc" className="size-4"/>Documents{p.docs ? ` (${p.docs})` : ''}</button></td></tr>)}</tbody></table></div>}
    {papersOf && <PurchaseDocuments purchase={papersOf} close={() => setPapersOf('')} counted={(n) => setRows((r) => r?.map((x) => x.id === papersOf ? { ...x, docs: n } : x) ?? r)}/>}
  </Modal>
}
