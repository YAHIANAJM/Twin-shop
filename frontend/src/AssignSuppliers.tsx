import { useMemo, useState } from 'react'
import { ApiError } from './auth/AuthContext'
import type { Entry } from './erpData'
import { Icon, Modal, button, control, primary } from './erpUI'
import { assignSuppliers, type PersonRow } from './peopleApi'

// "Assign to suppliers": a list of suppliers to tick for one product (none, one or many). Saved through the API.
export default function AssignSuppliers({ product, suppliers, close, saved }: { product: PersonRow; suppliers: Entry[]; close: () => void; saved: (row: PersonRow) => void }) {
  const [chosen, setChosen] = useState<string[]>(Array.isArray(product.supplierIds) ? (product.supplierIds as string[]) : [])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const shown = useMemo(() => suppliers.filter((s) => `${s.id} ${s.name}`.toLowerCase().includes(q.trim().toLowerCase())), [suppliers, q])
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))

  async function save() {
    setBusy(true); setError('')
    try { saved(await assignSuppliers(product.id, chosen)) }
    catch (e) { setError(e instanceof ApiError ? e.message : 'Could not save. Check your connection and try again.'); setBusy(false) }
  }
  return <Modal title="Assign to suppliers" close={close}>
    <div className="grid gap-4">
      <p className="text-sm text-erp-muted"><strong className="text-erp-text">{String(product.name)}</strong> · {product.sku as string}</p>
      <label className="relative"><Icon name="search" className="absolute top-3 start-3 size-4 text-erp-muted"/><input aria-label="Search suppliers" placeholder="Search suppliers…" className={`${control} ps-9`} value={q} onChange={(e) => setQ(e.target.value)} autoFocus/></label>
      <div className="max-h-72 overflow-y-auto rounded-xl border border-erp-line" role="group" aria-label="Suppliers">
        {shown.length ? shown.map((s) => <label key={s.id} className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-erp-line px-3 text-sm last:border-0 hover:bg-erp-bg">
          <input type="checkbox" className="size-4" checked={chosen.includes(s.id)} onChange={() => toggle(s.id)}/>
          <span className="min-w-0 grow truncate font-medium">{String(s.name)}</span>
          <span className="shrink-0 text-xs text-erp-muted">{s.id}</span>
        </label>) : <p className="px-3 py-8 text-center text-sm text-erp-muted">{suppliers.length ? 'No matching suppliers.' : 'No suppliers yet. Add one on the Suppliers page first.'}</p>}
      </div>
      <p className="text-sm text-erp-muted">{chosen.length === 0 ? 'No supplier selected.' : `${chosen.length} selected`}</p>
      {error && <p role="alert" className="rounded-lg bg-[#fcebed] p-3 text-sm font-medium text-[#903546]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" className={button} onClick={close}>Cancel</button><button type="button" className={primary} disabled={busy} onClick={() => void save()}><Icon name="check"/>{busy ? 'Saving…' : 'Save'}</button></div>
    </div>
  </Modal>
}
