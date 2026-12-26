import { useRef, useState, type FormEvent } from 'react'
import { ApiError } from './auth/AuthContext'
import { toast } from './erpToast'
import { avatarFor, clientAvatar, personPicture, shapesFor, supplierAvatar } from './avatar'
import { day } from './erpData'
import { createMovement } from './deliveriesApi'
import { Field, Icon, Modal, button, control, primary } from './erpUI'
import type { Entry } from './erpData'
import { createPerson, createProducts, updatePerson, type PersonKind, type PersonRow } from './peopleApi'
import { ProductPicture } from './ProductPicture'

// Add / edit a client, supplier or employee. Left: the picture (drawn from a seed: a face for clients and employees, a shop for suppliers;
// shuffle for another one, or upload a picture). Right: the details. Saved through the API.
const newSeed = () => Math.random().toString(36).slice(2, 10)
const word: Record<PersonKind, string> = { clients: 'Client', suppliers: 'Supplier', employees: 'Employee', products: 'Product' }

/** Square, centre-cropped JPEG of 256 px: a few KB, small enough to store with the record.
 *  A product picture keeps its transparent background: it is fitted whole into a transparent square and saved as WebP (PNG when the browser cannot). */
export async function resized(file: File, keepAlpha = false): Promise<string> {
  const bitmap = await createImageBitmap(file)
  if (keepAlpha) {
    for (const side of [512, 400, 320, 256, 192]) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = side
      const fit = Math.min(side / bitmap.width, side / bitmap.height)
      const w = bitmap.width * fit, h = bitmap.height * fit
      canvas.getContext('2d')!.drawImage(bitmap, (side - w) / 2, (side - h) / 2, w, h)
      for (const quality of [0.9, 0.8, 0.6]) {
        const url = canvas.toDataURL('image/webp', quality)
        if (url.length < 110_000) return url
        if (!url.startsWith('data:image/webp')) break
      }
      const png = canvas.toDataURL('image/png')
      if (png.length < 110_000) return png
    }
    throw new Error('That picture is too detailed. Choose another one.')
  }
  const side = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const crop = Math.min(bitmap.width, bitmap.height)
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, side, side)
  for (const quality of [0.85, 0.7, 0.5]) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.length < 110_000) return url
  }
  throw new Error('That picture is too detailed. Choose another one.')
}

const COLORS: [string, string][] = [['Black', '#1F1F1F'], ['White', '#FFFFFF'], ['Grey', '#9AA0A6'], ['Navy', '#1F3A5F'], ['Blue', '#2F6FDE'], ['Sky blue', '#7EC8F2'], ['Green', '#2E9E5B'], ['Olive', '#6B7A3A'], ['Yellow', '#F4C430'], ['Orange', '#F28C28'], ['Red', '#D93A3A'], ['Burgundy', '#7A1F3D'], ['Pink', '#F28BB0'], ['Purple', '#7B4FC9'], ['Brown', '#7A5230'], ['Beige', '#D9C4A0']]

export default function PeopleModal({ kind, row, close, saved, adjust = false, products = [], colourOf }: { kind: PersonKind; row?: PersonRow; close: () => void; saved: (r: PersonRow, created: boolean) => void; adjust?: boolean; products?: Entry[]; colourOf?: PersonRow }) {
  const [seed, setSeed] = useState(row?.avatarSeed || colourOf?.avatarSeed || (row ? String((kind === 'clients' ? row.contact : '') || row.name) : newSeed()))
  const [image, setImage] = useState<string | null>(row?.avatarImage ?? colourOf?.avatarImage ?? null) // null = no uploaded picture
  const setError = (message: string) => { if (message) toast(message, true) } // errors show as a toast, never inside the form
  const [busy, setBusy] = useState(false)
  // from the stock page a new product can instead be an OLD product whose quantity is adjusted (added to)
  const [existing, setExisting] = useState('')
  const old = adjust && !row && kind === 'products' ? products.find((p) => p.id === existing) : undefined
  const pick = useRef<HTMLInputElement>(null)
  // products can come in colours: the toggle is off by default; with a colour chosen the product is saved as its own row
  const [colors, setColors] = useState(Boolean(row?.color) || Boolean(colourOf))
  const [color, setColor] = useState<{ name: string; hex: string } | null>(row?.color ? { name: String(row.color), hex: String(row.colorHex || '#9AA0A6') } : null)
  // a NEW product in several colours: one line per colour, each with its own unit price, quantity and minimum stock (alert, 10 unless changed)
  type Variant = { color: { name: string; hex: string } | null; price: string; stock: string; minimum: string }
  const blank = (): Variant => ({ color: null, price: '', stock: '0', minimum: '10' })
  const [variants, setVariants] = useState<Variant[]>(row ? [] : [blank()]) // editing a product: the NEW colours added next to it start empty
  const multi = kind === 'products' && colors && !row && !old
  // the colours the product already has (the same name and REF): a new colour must be another one
  const base = colourOf ?? row
  const same = kind === 'products' && base ? products.filter((p) => p.color && String(p.baseName || p.name) === String(base.baseName || base.name) && p.sku === base.sku && p.id !== row?.id) : []
  const taken = (c: { name: string; hex: string }) => same.some((p) => String(p.color).toLowerCase() === c.name.toLowerCase() || String(p.colorHex ?? '').toLowerCase() === c.hex.toLowerCase()) || (color != null && (color.name.toLowerCase() === c.name.toLowerCase() || color.hex.toLowerCase() === c.hex.toLowerCase()))
  const setVariant = (i: number, patch: Partial<Variant>) => setVariants((vs) => vs.map((x, j) => j === i ? { ...x, ...patch } : x))
  const draw = kind === 'suppliers' ? () => supplierAvatar : kind === 'products' ? shapesFor : kind === 'clients' ? () => clientAvatar : avatarFor

  async function onFile(file?: File) {
    if (!file) return
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return setError('Choose a PNG, JPG or WebP picture.')
    try { setImage(await resized(file, kind === 'products')); setError('') } catch (e) { setError((e as Error).message) }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    const v = (n: string) => String(f.get(n) ?? '').trim()
    if (old) {
      const qty = Number(v('addQty'))
      if (!(qty > 0)) return setError('Enter the quantity to add.')
      setBusy(true); setError('')
      try {
        const r = await createMovement({ product: old.id, type: 'Adjustment in', qty, date: day(), reference: 'Added from Stock Overview' })
        saved({ ...old, stock: r.stock.stock } as unknown as PersonRow, false)
      } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not save. Check your connection and try again.'); setBusy(false) }
      return
    }
    if (multi) {
      if (variants.some((x) => !x.color)) return setError('Choose a colour for every line.')
      if (new Set(variants.map((x) => x.color!.hex.toLowerCase())).size !== variants.length) return setError('Each colour can be added only once.')
      if (colourOf && variants.some((x) => same.concat(colourOf).some((p) => p.color && (String(p.color).toLowerCase() === x.color!.name.toLowerCase() || String(p.colorHex ?? '').toLowerCase() === x.color!.hex.toLowerCase())))) return setError('This product already has that colour.')
      if (variants.some((x) => x.price === '' || !(Number(x.price) >= 0) || !(Number(x.stock) >= 0) || !(Number(x.minimum) >= 0))) return setError('Enter a unit price, a quantity and a minimum stock for every colour.')
      setBusy(true); setError('')
      try {
        const rows = await createProducts({ name: v('name'), sku: v('sku'), unit: 'Piece', status: v('status'), avatarSeed: seed, avatarImage: image, variants: variants.map((x) => ({ color: x.color!.name, colorHex: x.color!.hex, price: Number(x.price), stock: Number(x.stock), minimum: Number(x.minimum) })) })
        rows.forEach((r) => saved(r, true))
      } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not save. Check your connection and try again.'); setBusy(false) }
      return
    }
    if (kind === 'products' && colors && !color) return setError('Choose a colour, or switch colours off.')
    const more = kind === 'products' && row && colors ? variants : []
    if (more.length) {
      if (more.some((x) => !x.color)) return setError('Choose a colour for every new colour.')
      if (new Set(more.map((x) => x.color!.hex.toLowerCase())).size !== more.length) return setError('Each colour can be added only once.')
      if (more.some((x) => taken(x.color!))) return setError('This product already has that colour.')
      if (more.some((x) => x.price === '' || !(Number(x.price) >= 0) || !(Number(x.stock) >= 0) || !(Number(x.minimum) >= 0))) return setError('Enter a unit price, a quantity and a minimum stock for every new colour.')
    }
    const input: Record<string, unknown> = kind === 'products'
      ? { color: colors ? color?.name : null, colorHex: colors ? color?.hex : null, name: v('name'), sku: v('sku'), price: Number(v('price')), unit: 'Piece', status: v('status'), stock: Number(v('stock')), minimum: Number(v('minimum') || 10) }
      : kind === 'employees'
      ? { name: v('name'), cin: v('cin'), phone: v('phone'), position: v('position'), date: v('date'), rate: Number(v('rate')), status: v('status') }
      : { name: v('name'), contact: v('contact'), phone: v('phone'), address: v('address'), status: v('status') }
    input.avatarSeed = seed
    input.avatarImage = image
    setBusy(true); setError('')
    try {
      const out = row ? await updatePerson(kind, row.id, { ...input, version: row.version ?? 1 }) : await createPerson(kind, input)
      if (more.length) {
        // this colour is saved; the new colours are added to the same product (same name and REF) with their own price and stock
        try {
          const rows = await createProducts({ name: v('name'), sku: v('sku'), unit: 'Piece', status: v('status'), avatarSeed: seed, avatarImage: image, variants: more.map((x) => ({ color: x.color!.name, colorHex: x.color!.hex, price: Number(x.price), stock: Number(x.stock), minimum: Number(x.minimum) })) })
          saved(out, false); rows.forEach((r) => saved(r, true))
        } catch (e) { saved(out, false); setError(e instanceof ApiError ? `The changes are saved, but the new colours were not added: ${e.message}` : 'The changes are saved, but the new colours were not added.') }
        return
      }
      saved(out, !row)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save. Check your connection and try again.')
      setBusy(false)
    }
  }
  const text = (name: string, label: string, required = true, type = 'text', extra: Record<string, string | number> = {}) =>
    <Field label={label} required={required}><input className={control} name={name} type={type} defaultValue={String(row?.[name] ?? '')} required={required} maxLength={name === 'address' ? 250 : name === 'description' ? 500 : 120} {...extra}/></Field>
  const statusField = <Field label="Status" required><select name="status" className={control} defaultValue={row?.status ?? 'Active'}><option value="Active">Active</option><option value="Inactive">Inactive</option></select></Field>

  return <Modal title={colourOf ? 'Add a colour' : `${row ? 'Edit' : 'Add'} ${word[kind]}`} close={close}>
    <form onSubmit={submit} className="grid gap-5">
      <div className="grid gap-6 sm:grid-cols-[18rem_1px_minmax(0,1fr)] sm:gap-8">
        <div className="mx-auto grid w-52 content-start gap-2.5">
          {kind === 'products' ? <ProductPicture src={old ? personPicture(old, 'products') : image || draw(seed)} className="aspect-square w-full !rounded-2xl"/>
            : <div className="grid aspect-square w-full place-items-center overflow-hidden rounded-2xl border border-erp-line bg-erp-bg p-3">
              <img src={old ? personPicture(old, 'products') : image || draw(seed)} alt={`${word[kind]} picture`} className="size-full rounded-full object-cover"/>
            </div>}
          {!old && <div className="flex gap-2">
            <button type="button" className={`${button} min-w-0 grow`} onClick={() => pick.current?.click()}><Icon name="upload" className="size-4"/>Upload image</button>
            {kind !== 'clients' && kind !== 'suppliers' && <button type="button" className={`${button} !px-0 size-10 shrink-0 sm:size-9`} aria-label="Suggest another avatar" title="Suggest another avatar" onClick={() => { setSeed(newSeed()); setImage(null) }}><Icon name="refresh" className="size-4"/></button>}
          </div>}
          <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }}/>
        </div>
        <div aria-hidden="true" className="hidden bg-erp-line sm:block"/>
        <div className="grid w-full max-w-[26rem] content-start gap-3.5 justify-self-center">
          {adjust && !row && kind === 'products' && <Field label="Old product"><select className={control} value={existing} onChange={(e) => setExisting(e.target.value)}><option value="">New product</option>{products.map((p) => <option key={p.id} value={p.id}>{`${p.sku} · ${p.name} · ${p.stock ?? 0} in stock`}</option>)}</select></Field>}
          {old ? <>
            <p className="rounded-lg bg-erp-bg p-3 text-sm">Now in stock: <strong>{String(old.stock ?? 0)}</strong>. The quantity you type is added to it.</p>
            <Field label="Quantity to add" required><input className={control} name="addQty" type="number" required min="1" step="1" autoFocus/></Field>
          </> : kind === 'products' ? <>
            {text('name', 'Product name', true, 'text', { defaultValue: String(row?.baseName ?? row?.name ?? colourOf?.baseName ?? colourOf?.name ?? ''), ...(colourOf ? { readOnly: 'readOnly' } : {}) })}
            <div className="grid gap-2.5">
              {!colourOf && <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
                <span>Accept colors</span>
                <button type="button" role="switch" aria-checked={colors} aria-label="Accept colors" onClick={() => setColors((v) => !v)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${colors ? 'bg-erp-action' : 'bg-[#d4d4d4]'}`}><span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${colors ? 'start-[1.375rem]' : 'start-0.5'}`}/></button>
              </label>}
              {colors && !multi && <div className="grid gap-2">
                <div className="flex flex-wrap gap-2">
                  {COLORS.map(([name, hex]) => <button key={name} type="button" title={name} aria-label={name} aria-pressed={color?.hex === hex} onClick={() => setColor({ name, hex })} className={`size-8 rounded-full border border-erp-line ${color?.hex === hex ? 'ring-2 ring-erp-primary ring-offset-2' : ''}`} style={{ background: hex }}/>)}
                  <label title="Other colour" className="relative grid size-8 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-erp-muted text-erp-muted"><Icon name="plus" className="size-4"/><input type="color" aria-label="Other colour" className="absolute inset-0 cursor-pointer opacity-0" value={color?.hex ?? '#9AA0A6'} onChange={(e) => setColor({ name: e.target.value.toUpperCase(), hex: e.target.value.toUpperCase() })}/></label>
                </div>
                <p className="text-xs text-erp-muted">{color ? <>Colour: <strong className="text-erp-text">{color.name}</strong></> : 'Choose one colour.'}</p>
              </div>}
              {(multi || (row && colors)) && <div className="grid gap-3">
                {variants.map((x, i) => <div key={i} className="grid gap-2.5 rounded-xl border border-erp-line p-3">
                  <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">{row ? 'New colour' : 'Colour'} {i + 1}{x.color ? <span className="ms-2 font-normal text-erp-muted">{x.color.name}</span> : null}</p>{(variants.length > 1 || row) && <button type="button" aria-label={`Remove colour ${i + 1}`} title="Remove" onClick={() => setVariants((vs) => vs.filter((_, j) => j !== i))} className="grid size-8 place-items-center rounded-lg text-erp-muted hover:bg-[#fcebed] hover:text-[#b3261e]"><Icon name="trash" className="size-4"/></button>}</div>
                  <div className="flex flex-wrap gap-2">
                    {COLORS.map(([name, hex]) => <button key={name} type="button" title={name} aria-label={name} aria-pressed={x.color?.hex === hex} onClick={() => setVariant(i, { color: { name, hex } })} className={`size-7 rounded-full border border-erp-line ${x.color?.hex === hex ? 'ring-2 ring-erp-primary ring-offset-2' : ''}`} style={{ background: hex }}/>)}
                    <label title="Other colour" className="relative grid size-7 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-erp-muted text-erp-muted"><Icon name="plus" className="size-4"/><input type="color" aria-label="Other colour" className="absolute inset-0 cursor-pointer opacity-0" value={x.color?.hex ?? '#9AA0A6'} onChange={(e) => setVariant(i, { color: { name: e.target.value.toUpperCase(), hex: e.target.value.toUpperCase() } })}/></label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Unit price" required><input className={control} type="number" required min="0" step=".01" value={x.price} onChange={(e) => setVariant(i, { price: e.target.value })}/></Field>
                    <Field label="Quantity in stock" required><input className={control} type="number" required min="0" step="1" value={x.stock} onChange={(e) => setVariant(i, { stock: e.target.value })}/></Field>
                    <Field label="Minimum stock (alert)" required><input className={control} type="number" required min="0" step="1" value={x.minimum} onChange={(e) => setVariant(i, { minimum: e.target.value })}/></Field>
                  </div>
                </div>)}
                <button type="button" className={`${button} justify-self-start`} onClick={() => setVariants((vs) => [...vs, blank()])}><Icon name="plus" className="size-4"/>{row ? 'Add a colour' : 'Add another colour'}</button>
              </div>}
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2">
              {text('sku', 'REF', true, 'text', { defaultValue: String(row?.sku ?? colourOf?.sku ?? ''), ...(colourOf ? { readOnly: 'readOnly' } : {}) })}
              {!multi && text('price', 'Unit price', true, 'number', { min: 0, step: '.01', defaultValue: String(row?.price ?? '') })}
              {!multi && text('stock', 'Quantity in stock', true, 'number', { min: 0, step: '1', defaultValue: String(row?.stock ?? 0) })}
              {!multi && text('minimum', 'Minimum stock (alert)', false, 'number', { min: 0, step: '1', defaultValue: String(row?.minimum ?? 10) })}
              {statusField}
            </div>
          </> : kind === 'employees' ? <>
            {text('name', 'Full name', true)}
            <div className="grid gap-3.5 sm:grid-cols-2">
              {text('cin', 'CIN (national ID card)', true)}
              {text('phone', 'Phone', true, 'tel')}
              {text('position', 'Position', true)}
              {text('date', 'Employment date', true, 'date', { defaultValue: String(row?.date || day()) })}
              {text('rate', 'Salary per day (DH)', true, 'number', { min: 0, step: '.01', defaultValue: String(row?.rate ?? '') })}
            </div>
            {statusField}
          </> : <>
            {text('name', 'Company name or personal name', true)}
            <div className="grid gap-3.5 sm:grid-cols-2">
              {text('contact', 'Contact person', true)}
              {text('phone', 'Phone', true, 'tel')}
              {text('address', 'Address', true)}
              {statusField}
            </div>
          </>}
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={close} className={button}>Cancel</button><button type="submit" disabled={busy} className={primary}><Icon name="check"/>{busy ? 'Saving…' : 'Save record'}</button></div>
    </form>
  </Modal>
}
