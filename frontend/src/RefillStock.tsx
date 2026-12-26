import { useState } from 'react'
import { personPicture } from './avatar'
import { cash, type Entry } from './erpData'
import { toast } from './erpToast'
import { Badge, Icon, Modal, button, control, primary } from './erpUI'
import { ProductPicture } from './ProductPicture'
import { useProductPictures } from './useProductPictures'

const stateOf = (r: Entry) => { const have = Number(r.current ?? r.stock) || 0, min = Number(r.minimum) || 0; return have <= 0 ? 'Out of stock' : have <= min ? 'Low stock' : 'In stock' }

/** "Refill stock" of a product: a small window with just the quantity to add. The colours of the same product are chips inside it, so another colour
 *  is refilled without closing the window. `refill` saves the movement and returns the new stock. */
export default function RefillStock({ rows, id, close, refill }: { rows: Entry[]; id: string; close: () => void; refill: (id: string, qty: number) => Promise<number> }) {
  const first = rows.find((r) => r.id === id)
  const group = (r: Entry) => `${String(r.baseName || r.name)}|${String(r.sku ?? '')}`
  const colours = first ? rows.filter((r) => group(r) === group(first)) : []
  const [chosen, setChosen] = useState(id)
  const [qty, setQty] = useState('')
  const [busy, setBusy] = useState(false)
  const pics = useProductPictures(colours.map((r) => r.id))
  const r = rows.find((x) => x.id === chosen) ?? first
  if (!r) return null
  const have = Number(r.current ?? r.stock) || 0
  const add = Math.floor(Number(qty)) || 0
  const colour = (x: Entry) => x.color && !String(x.color).startsWith('#') ? String(x.color) : ''
  async function save() {
    if (!(add > 0) || busy || !r) return
    setBusy(true)
    try {
      const now = await refill(r.id, add)
      toast(`Stock refilled · ${String(r.baseName || r.name)}${colour(r) ? ` · ${colour(r)}` : ''} · +${add} (now ${now})`)
      setQty('')
    } catch (e) { toast(e instanceof Error ? e.message : 'The stock could not be refilled.', true) }
    finally { setBusy(false) }
  }
  return <Modal title="Refill stock" close={close} width="w-[min(94vw,30rem)]">
    <form onSubmit={(e) => { e.preventDefault(); void save() }} className="grid gap-4">
      <div className="flex items-center gap-3">
        <ProductPicture src={personPicture(pics[r.id] ? { ...r, avatarImage: pics[r.id] } : r, 'products')} on="grey" className="size-20 !rounded-xl bg-[#f2f1ef]"/>
        <div className="min-w-0 grow"><p className="truncate text-base font-semibold">{String(r.baseName || r.name)}</p><p className="mt-0.5 truncate text-sm text-erp-muted">{String(r.sku ?? r.id)}</p></div>
        <Badge value={stateOf(r)}/>
      </div>
      {colours.length > 1 && <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">
        {colours.map((x) => <button key={x.id} type="button" role="radio" aria-checked={x.id === r.id} onClick={() => { setChosen(x.id); setQty('') }} className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors ${x.id === r.id ? 'border-transparent bg-erp-action text-erp-on-action' : 'border-erp-line bg-white hover:bg-erp-bg'}`}>
          <i className="size-3.5 rounded-full border border-black/20" style={{ background: String(x.colorHex || '#9AA0A6') }}/>{colour(x) || 'Default'}<span className="text-xs opacity-70">{Number(x.current ?? x.stock) || 0}</span>
        </button>)}
      </div>}
      <div className="grid gap-3 rounded-2xl bg-[#f2f1ef] p-4">
        <div className="flex items-center justify-between text-sm"><span className="text-erp-muted">In stock now</span><strong>{have} units</strong></div>
        <label className="grid gap-1.5 text-sm font-medium">Quantity to add
          <input className={`${control} bg-white`} type="number" min="1" step="1" inputMode="numeric" autoFocus placeholder="0" value={qty} onChange={(e) => setQty(e.target.value)}/>
        </label>
        <div className="flex items-center justify-between text-sm"><span className="text-erp-muted">Stock after</span><span className="whitespace-nowrap rounded-full bg-erp-action px-2.5 py-0.5 font-semibold text-erp-on-action">{have + add} units{add > 0 && Number(r.price) > 0 ? ` · ${cash((have + add) * Number(r.price))}` : ''}</span></div>
      </div>
      <div className="flex flex-wrap justify-end gap-2"><button type="button" className={button} onClick={close}>Close</button><button type="submit" className={primary} disabled={busy || !(add > 0)}><Icon name="plus" className="size-4"/>{busy ? 'Saving…' : 'Refill stock'}</button></div>
    </form>
  </Modal>
}
