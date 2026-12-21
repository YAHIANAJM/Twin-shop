import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from './auth/AuthContext'
import { toast } from './erpToast'
import { cash, day, pretty, round, type Entry } from './erpData'
import { UploadTile } from './erpEditor'
import { Field, Icon, Modal, button, control, primary } from './erpUI'
import { createPurchase, listPurchases, lookupMaterials, openQuote, readAsDataUrl, type Purchase } from './materialsApi'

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
export function PurchaseModal({ suppliers, close, saved }: { suppliers: Entry[]; close: () => void; saved: (code: string, material: string) => void }) {
  const [known, setKnown] = useState<{ id: string; name: string; unit: string }[]>([])
  const [choice, setChoice] = useState('') // a name from the list, or NEW = a material that is not listed
  const [custom, setCustom] = useState('')
  const [unit, setUnit] = useState('Piece')
  const [supplier, setSupplier] = useState('')
  const [qty, setQty] = useState('')
  const [price, setPrice] = useState('')
  const [date, setDate] = useState(day())
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  const setError = (message: string) => { if (message) toast(message, true) } // errors show as a toast, never inside the form
  const [busy, setBusy] = useState(false)
  useEffect(() => { lookupMaterials().then(setKnown).catch(() => undefined) }, [])
  useEffect(() => {
    if (!file) { setPreview(''); return }
    const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url)
  }, [file])
  const name = (choice === NEW ? custom : choice).trim()
  const match = known.find((m) => m.name.toLowerCase() === name.toLowerCase()) // a material already bought keeps its unit
  const shownUnit = match?.unit ?? unit
  const units = UNITS.some((u) => u.toLowerCase() === shownUnit.toLowerCase()) ? UNITS : [...UNITS, shownUnit]
  const preset = new Set(PRESETS.flatMap((g) => g.items.map(([n]) => n.toLowerCase())))
  const mine = known.filter((m) => !preset.has(m.name.toLowerCase()))
  const pick = (value: string) => { setChoice(value); const unitOf = PRESETS.flatMap((g) => g.items).find(([n]) => n === value)?.[1]; if (unitOf) setUnit(unitOf) }
  const total = round((Number(qty) || 0) * (Number(price) || 0))

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!name) return setError('Choose the material, or add a new one.')
    if (file && file.size > MAX_FILE) return setError('Choose a file smaller than 3 MB.')
    if (file && !/^(application\/pdf|image\/(png|jpeg|webp))$/.test(file.type)) return setError('The quote must be a PDF, PNG, JPG or WebP file.')
    setBusy(true); setError('')
    try {
      const p = await createPurchase({ material: name, unit: shownUnit, supplier: supplier || undefined, qty: Number(qty), unitPrice: Number(price), date, notes: notes.trim(), ...(file ? { quoteName: file.name, quoteData: await readAsDataUrl(file) } : {}) })
      saved(p.id, name)
    } catch (e) { setError(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Could not save. Check your connection and try again.'); setBusy(false) }
  }

  return <Modal title="Record a purchase" close={close}>
    <form onSubmit={submit} className="grid gap-3.5">
      <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-3">
        <UploadTile file={file} onFile={setFile} preview={preview} label="Supplier quote" hint="Devis: PDF or photo"/>
        <div className="grid content-start gap-3">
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
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Quantity" required><input className={control} type="number" required min="0.001" step="any" value={qty} onChange={(e) => setQty(e.target.value)}/></Field>
        <Field label="Measured in" required><select className={`${control} ${match ? 'bg-erp-bg' : ''}`} required disabled={!!match} value={shownUnit} onChange={(e) => setUnit(e.target.value)}>{units.map((u) => <option key={u} value={u}>{u}</option>)}</select></Field>
        <Field label={`Price for 1 ${shownUnit}`} required><input className={control} type="number" required min="0" step="any" value={price} onChange={(e) => setPrice(e.target.value)}/></Field>
        <Field label="Date" required><input className={control} type="date" required value={date} onChange={(e) => setDate(e.target.value)}/></Field>
      </div>
      <p className="rounded-lg bg-erp-bg p-3 text-sm">Total of this purchase: <strong>{cash(total)}</strong>{total > 0 && <span className="ms-2 text-erp-muted">{Number(qty)} {shownUnit} × {cash(Number(price))}</span>}</p>
      <Field label="Notes"><textarea className={control} rows={2} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)}/></Field>
      <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={close} className={button}>Cancel</button><button type="submit" disabled={busy} className={primary}><Icon name="check"/>{busy ? 'Saving…' : 'Save purchase'}</button></div>
    </form>
  </Modal>
}

/** Every purchase of one material, with the supplier's quote when there is one. */
export function PurchasesModal({ code, name, close }: { code: string; name: string; close: () => void }) {
  const [rows, setRows] = useState<Purchase[] | null>(null)
  const [failed, setFailed] = useState(false)
  const setError = (message: string) => { if (message) toast(message, true) } // errors show as a toast, never inside the form
  useEffect(() => { listPurchases(code).then(setRows).catch((e: Error) => { setFailed(true); setError(e.message) }) }, [code])
  return <Modal title={`Purchases · ${name}`} close={close}>
    {!rows && !failed && <p className="text-sm text-erp-muted">Loading…</p>}
    {rows && !rows.length && <p className="rounded-xl border border-dashed border-erp-line px-3 py-6 text-center text-sm text-erp-muted">No purchase yet.</p>}
    {rows && rows.length > 0 && <div className="overflow-auto rounded-xl border border-erp-line"><table className="w-full min-w-[34rem] text-start text-sm"><thead className="bg-erp-bg text-erp-muted"><tr>{['Date', 'Supplier', 'Quantity', 'Price for one unit', 'Total', ''].map((h) => <th key={h} className="px-3 py-2 text-start font-medium">{h}</th>)}</tr></thead>
      <tbody>{rows.map((p) => <tr key={p.id} className="border-t border-erp-line"><td className="px-3 py-2">{pretty(p.date)}</td><td className="px-3 py-2">{p.supplier || '—'}</td><td className="px-3 py-2">{p.qty} {p.unit}</td><td className="px-3 py-2">{cash(p.unitPrice)}</td><td className="px-3 py-2 font-medium">{cash(p.total)}</td>
        <td className="px-3 py-2 text-end">{p.hasQuote ? <button type="button" className={button} onClick={() => { openQuote(p.id).catch((e: Error) => setError(e.message)) }}><Icon name="doc" className="size-4"/>Open quote</button> : <span className="text-erp-muted">—</span>}</td></tr>)}</tbody></table></div>}
  </Modal>
}
