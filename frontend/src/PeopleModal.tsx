import { useRef, useState, type FormEvent } from 'react'
import { ApiError } from './auth/AuthContext'
import { avatarFor, clientAvatar, shapesFor, supplierAvatar } from './avatar'
import { day } from './erpData'
import { Field, Icon, Modal, button, control, primary } from './erpUI'
import type { Entry } from './erpData'
import { createPerson, updatePerson, type PersonKind, type PersonRow } from './peopleApi'

// Add / edit a client, supplier or employee. Left: the picture (drawn from a seed: a face for clients and employees, a shop for suppliers;
// shuffle for another one, or upload a picture). Right: the details. Saved through the API.
const newSeed = () => Math.random().toString(36).slice(2, 10)
const word: Record<PersonKind, string> = { clients: 'Client', suppliers: 'Supplier', employees: 'Employee', products: 'Product' }

/** Square, centre-cropped JPEG of 256 px: a few KB, small enough to store with the record. */
async function resized(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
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

export default function PeopleModal({ kind, row, close, saved, suppliers = [] }: { kind: PersonKind; row?: PersonRow; close: () => void; saved: (r: PersonRow, created: boolean) => void; suppliers?: Entry[] }) {
  const [seed, setSeed] = useState(row?.avatarSeed || (row ? String((kind === 'clients' ? row.contact : '') || row.name) : newSeed()))
  const [image, setImage] = useState<string | null>(row?.avatarImage ?? null) // null = no uploaded picture
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pick = useRef<HTMLInputElement>(null)
  const draw = kind === 'suppliers' ? () => supplierAvatar : kind === 'products' ? shapesFor : kind === 'clients' ? () => clientAvatar : avatarFor

  async function onFile(file?: File) {
    if (!file) return
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return setError('Choose a PNG, JPG or WebP picture.')
    try { setImage(await resized(file)); setError('') } catch (e) { setError((e as Error).message) }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    const v = (n: string) => String(f.get(n) ?? '').trim()
    const input: Record<string, unknown> = kind === 'products'
      ? { name: v('name'), sku: v('sku'), category: v('category'), price: Number(v('price')), unit: v('unit'), status: v('status'), minimum: Number(v('minimum')), reserved: Number(v('reserved')), description: v('description'), ...(row || !v('supplier') ? {} : { supplier: v('supplier') }) }
      : kind === 'employees'
      ? { name: v('name'), cin: v('cin'), phone: v('phone'), position: v('position'), department: v('department'), date: v('date'), rate: Number(v('rate')), status: v('status') }
      : { name: v('name'), contact: v('contact'), phone: v('phone'), address: v('address'), status: v('status') }
    input.avatarSeed = seed
    input.avatarImage = image
    setBusy(true); setError('')
    try {
      const out = row ? await updatePerson(kind, row.id, { ...input, version: row.version ?? 1 }) : await createPerson(kind, input)
      saved(out, !row)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save. Check your connection and try again.')
      setBusy(false)
    }
  }
  const text = (name: string, label: string, required = true, type = 'text', extra: Record<string, string | number> = {}) =>
    <Field label={label} required={required}><input className={control} name={name} type={type} defaultValue={String(row?.[name] ?? '')} required={required} maxLength={name === 'address' ? 250 : name === 'description' ? 500 : 120} {...extra}/></Field>
  const statusField = <Field label="Status" required><select name="status" className={control} defaultValue={row?.status ?? 'Active'}><option value="Active">Active</option><option value="Inactive">Inactive</option></select></Field>

  return <Modal title={`${row ? 'Edit' : 'Add'} ${word[kind]}`} close={close}>
    <form onSubmit={submit} className="grid gap-5">
      <div className="grid gap-6 sm:grid-cols-[18rem_1px_minmax(0,1fr)] sm:gap-8">
        <div className="mx-auto grid w-52 content-start gap-2.5">
          <div className="grid aspect-square w-full place-items-center overflow-hidden rounded-2xl border border-erp-line bg-erp-bg p-3">
            <img src={image || draw(seed)} alt={`${word[kind]} picture`} className={`size-full object-cover ${kind === 'products' ? 'rounded-xl' : 'rounded-full'}`}/>
          </div>
          <div className="flex gap-2">
            <button type="button" className={`${button} min-w-0 grow`} onClick={() => pick.current?.click()}><Icon name="upload" className="size-4"/>Upload image</button>
            {kind !== 'clients' && kind !== 'suppliers' && <button type="button" className={`${button} !px-0 size-10 shrink-0 sm:size-9`} aria-label="Suggest another avatar" title="Suggest another avatar" onClick={() => { setSeed(newSeed()); setImage(null) }}><Icon name="refresh" className="size-4"/></button>}
          </div>
          <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }}/>
        </div>
        <div aria-hidden="true" className="hidden bg-erp-line sm:block"/>
        <div className="grid w-full max-w-[26rem] content-start gap-3.5 justify-self-center">
          {kind === 'products' ? <>
            {text('name', 'Product name', true)}
            <div className="grid gap-3.5 sm:grid-cols-2">
              {text('sku', 'SKU', true)}
              {text('category', 'Category', true)}
              {text('price', 'Unit price', true, 'number', { min: 0, step: '.01', defaultValue: String(row?.price ?? '') })}
              <Field label="Unit" required><select name="unit" className={control} defaultValue={String(row?.unit ?? 'Piece')} required>{['Piece', 'Meter', 'Roll', 'Box', 'Kilogram'].map((u) => <option key={u}>{u}</option>)}</select></Field>
              {text('minimum', 'Minimum stock', true, 'number', { min: 0, step: '1', defaultValue: String(row?.minimum ?? 0) })}
              {text('reserved', 'Reserved stock', true, 'number', { min: 0, step: '1', defaultValue: String(row?.reserved ?? 0) })}
              {statusField}
              {!row && <Field label="Supplier"><select name="supplier" className={control} defaultValue=""><option value="">None</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{String(s.name)}</option>)}</select></Field>}
            </div>
            {text('description', 'Description', false)}
          </> : kind === 'employees' ? <>
            {text('name', 'Full name', true)}
            <div className="grid gap-3.5 sm:grid-cols-2">
              {text('cin', 'CIN (national ID card)', true)}
              {text('phone', 'Phone', true, 'tel')}
              {text('position', 'Position', true)}
              {text('department', 'Department', true)}
              {text('date', 'Employment date', true, 'date', { defaultValue: String(row?.date || day()) })}
              {text('rate', 'Salary per day (USD)', true, 'number', { min: 0, step: '.01', defaultValue: String(row?.rate ?? '') })}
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
      {error && <p role="alert" className="rounded-lg bg-[#fcebed] p-3 text-sm font-medium text-[#903546]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={close} className={button}>Cancel</button><button type="submit" disabled={busy} className={primary}><Icon name="check"/>{busy ? 'Saving…' : 'Save record'}</button></div>
    </form>
  </Modal>
}
