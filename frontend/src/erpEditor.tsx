import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { amount, cash, day, expenseCategories, linked, nameOf, next, offset, remaining, roles, round, stock, type Bill, type Delivery, type Entry, type Key, type Line, type Store } from './erpData'
import { Field, Icon, Modal, button, control, flat, primary } from './erpUI'

const methods = ['Bank transfer', 'Cash', 'Check', 'Card']
const attendanceStatuses = ['Present', 'Absent', 'Late', 'On Leave']
const prefixes: Partial<Record<Key, string>> = { clients:'CL',suppliers:'SUP',products:'PR',categories:'CAT',expenses:'EXP',employees:'EMP',users:'USR',attendance:'ATT',payroll:'PRL',movements:'STK' }
export type EditState = { key: Key; id?: string; party?: string; invoice?: string; links?: string[]; date?: string; bulk?: boolean }
type Props = { store: Store; edit: EditState; close: () => void; commit: (store: Store, name: string, detail: string) => void }
export default function Editor({ store, edit, close, commit }: Props) {
  const key = edit.key === 'stock' ? 'movements' : edit.key
  const existing = 'id' in edit ? (store[key] as {id:string}[]).find((e) => e.id === edit.id) : undefined
  const record = existing as Entry | undefined
  const note = key === 'deliveries' ? existing as Delivery | undefined : undefined
  const bill = key === 'invoices' ? existing as Bill | undefined : undefined
  const [party, setParty] = useState(note?.party ?? bill?.party ?? edit.party ?? '')
  const [lines, setLines] = useState<Line[]>(note?.lines ?? [{ product: '', qty: 1, price: 0 }])
  const [discount, setDiscount] = useState(note?.discount ?? 0)
  const [kind, setKind] = useState<string>(bill?.type ?? (key === 'movements' ? 'Purchase receipt' : 'Sales'))
  const [billId, setBillId] = useState(edit.invoice ?? '')
  const [ids, setIds] = useState(bill?.links ?? edit.links ?? [])
  const [qty, setQty] = useState(1)
  const [error, setError] = useState('')
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file || key !== 'products') { setPreview(''); return }
    const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url)
  }, [file, key])
  const validBill = store.invoices.find((b) => b.id === billId)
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
  const deliveryId = note?.id ?? next(store.deliveries, 'DEL')
  const title = edit.bulk ? 'Bulk attendance entry' : key === 'deliveries' ? `${note ? 'Edit' : 'Open a'} Delivery` : key === 'invoices' ? `${bill ? 'Edit' : 'Create'} Invoice` : key === 'payments' ? 'Register Payment' : key === 'movements' ? 'Record Stock Movement' : key === 'attendance' ? (record ? 'Correct Attendance' : 'Register Attendance') : key === 'payroll' ? 'Review Payroll Line' : `${existing ? 'Edit' : 'Add'} ${({clients:'Client',suppliers:'Supplier',products:'Product',categories:'Category',employees:'Employee',expenses:'Expense',users:'User'} as Partial<Record<Key,string>>)[key] ?? 'Record'}`
  const grid = (children: ReactNode) => <div className="grid gap-3 sm:grid-cols-2">{children}</div>
  const changeLine = (index: number, update: Partial<Line>) => setLines((prior) => prior.map((line, i) => i === index ? { ...line, ...update } : line))
  let fields: ReactNode
  if (key === 'deliveries') fields = <>
    {grid(<>{field('Delivery no.', <input value={deliveryId} readOnly className={`${control} bg-erp-bg`}/>)}{partySelect(store.clients, 'Client')}{dateInput()}{field('Related sales invoice', <select className={control} value={billId || linked(store, deliveryId)?.id || ''} disabled={!party || !!linked(store, deliveryId)} onChange={(e) => setBillId(e.target.value)}>{option('', 'None')}{store.invoices.filter((b) => b.type === 'Sales' && b.party === party).map((b) => option(b.id,b.id))}</select>)}</>)}
    <fieldset className="grid gap-2"><legend className="mb-2 text-sm font-semibold">Product lines</legend>
      {lines.map((line, i) => <div key={i} className="grid grid-cols-2 items-end gap-2 rounded-lg border border-erp-line p-2.5 sm:grid-cols-[2fr_1fr_1fr_auto_auto]">
        {field('Product / SKU', <select value={line.product} className={control} required onChange={(e) => {const product = store.products.find((p) => p.id === e.target.value);changeLine(i,{product:e.target.value,price:Number(product?.price ?? 0)})}}>{option('','Select…')}{store.products.filter((p) => p.status === 'Active' || p.id === line.product).map((p) => option(p.id, `${p.sku} · ${p.name}`))}</select>)}
        {field('Quantity', <input className={control} type="number" required min="1" step="1" value={line.qty || ''} onChange={(e) => changeLine(i,{qty:Number(e.target.value)})}/>)}
        {field('Unit price', <input className={control} type="number" required min="0" step=".01" value={line.price} onChange={(e) => changeLine(i,{price:Number(e.target.value)})}/>)}
        <span className="px-1 text-sm">Line total<strong className="flex min-h-11 items-center">{cash(line.price * line.qty)}</strong></span>
        <button type="button" className={flat} aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((prior) => prior.filter((_, idx) => idx !== i))}><Icon name="close"/></button>
      </div>)}
      <button type="button" className={`${button} w-fit`} onClick={() => setLines((prior) => [...prior,{product:'',qty:1,price:0}])}><Icon name="plus"/>Add product</button>
    </fieldset>
    {grid(<>{field('Discount (%)', <input className={control} type="number" min="0" max="100" step=".01" value={discount} onChange={(e) => setDiscount(Number(e.target.value))}/>)}<div className="rounded-lg bg-erp-bg p-2.5 text-sm">Delivery total <strong className="block text-xl">{cash(total)}</strong></div></>)}
    {field('Notes', <textarea className={control} name="notes" defaultValue={note?.notes} rows={2}/>)}<p className="text-sm text-erp-muted">The delivery opens now. When the goods are handed over, mark it as delivered from its details: the stock goes out at that moment. This is not proof of payment.</p>
  </>
  else if (key === 'invoices') fields = <>
    {grid(<>{field('Invoice type', <select className={control} value={kind} disabled={!!bill} onChange={(e) => {setKind(e.target.value);setParty('');setIds([])}}>{option('Sales','Sales')}{option('Purchase','Purchase')}</select>)}{partySelect(kind === 'Sales' ? store.clients : store.suppliers, kind === 'Sales' ? 'Client' : 'Supplier')}{dateInput()}{dateInput('due','Due date',bill?.due ?? offset(14))}</>)}
    {kind === 'Sales' && party && <fieldset className="max-h-44 overflow-auto rounded-lg border border-erp-line p-2.5"><legend className="px-2 text-sm font-semibold">Deliveries to link</legend>{linkedDeliveries.map((d) => <label key={d.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={ids.includes(d.id)} onChange={() => setIds((prior) => prior.includes(d.id) ? prior.filter((id) => id !== d.id) : [...prior,d.id])}/>{d.id} · {cash(amount(d))}</label>)}{!linkedDeliveries.length && <p className="p-2 text-sm text-erp-muted">No available delivery notes for this client.</p>}</fieldset>}
    {ids.length ? <p className="text-sm">Invoice total: <strong>{cash(linkedTotal)}</strong></p> : number('total','Invoice total',bill?.total ?? '',0.01)}
    {attachment('Scanned invoice (optional)')}
  </>
  else if (key === 'payments') fields = <>
    {field('Allocate to invoice', <select required value={billId} className={control} onChange={(e) => setBillId(e.target.value)}>{option('','Select an open invoice')}{store.invoices.filter((b) => remaining(store,b) > 0).map((b) => option(b.id,`${b.id} · ${nameOf(store,b.party)} · ${cash(remaining(store,b))} due`))}</select>)}
    {validBill && <div className="rounded-lg bg-erp-bg p-3 text-sm"><strong>{nameOf(store,validBill.party)}</strong> · {validBill.type} invoice · Outstanding: {cash(remaining(store,validBill))}</div>}
    {grid(<>{dateInput()}{number('total','Payment amount','',0.01)}{select('method','Payment method',methods)}{text('reference','Reference number')}</>)}
    {related('delivery','Related Delivery',store.deliveries.filter((d) => validBill?.links.includes(d.id)).map((d) => ({id:d.id,name:d.id})),true)}
    {attachment('Proof of payment: cash receipt, check photo or card slip (optional)')}
    {field('Notes', <textarea name="notes" className={control} rows={2}/>)}
  </>
  else if (key === 'movements') fields = <>
    {grid(<>{field('Movement type', <select className={control} value={kind} onChange={(e) => setKind(e.target.value)}>{['Purchase receipt','Stock out','Adjustment in','Adjustment out'].map((n) => option(n,n))}</select>)}{related('product','Product',store.products,false,edit.party)}{field('Quantity',<input type="number" required min="1" step="1" className={control} value={qty || ''} onChange={(e) => setQty(Number(e.target.value))}/>)}{dateInput()}</>)}
    {kind === 'Purchase receipt' ? related('invoice','Purchase invoice',store.invoices.filter((b) => b.type === 'Purchase').map((b) => ({id:b.id,name:`${b.id} · ${nameOf(store,b.party)}`}))) : text('reference','Reason / reference',true)}
    <p className="text-sm text-erp-muted">Saving confirms this movement and updates stock. Each confirmed movement remains in the audit history.</p>
  </>
  else if (key === 'clients' || key === 'suppliers') fields = <>{text('name','Company name',true)}{grid(<>{text('contact','Contact person',true)}{text('phone','Phone',false,'tel')}{text('email','Email',false,'email')}{select('status','Status',['Active','Inactive'])}</>)}{text('address','Address')}</>
  else if (key === 'products') fields = <>{grid(<>{text('name','Product name',true)}{text('sku','SKU',true)}{related('category','Category',store.categories)}{related('supplier','Supplier',store.suppliers,true)}{number('cost','Purchase price')}{number('price','Selling price')}{select('unit','Unit',['Piece','Meter','Roll','Box','Kilogram'])}{select('status','Status',['Active','Inactive'])}{number('minimum','Minimum stock',old('minimum') || 0,0,'1')}{number('reserved','Reserved stock',old('reserved') || 0,0,'1')}</>)}{text('description','Description')}{attachment('Product image (optional)','image/*')}{preview && <img src={preview} alt="Selected product image" className="size-20 rounded-lg object-cover" onError={(e) => {e.currentTarget.hidden = true}}/>}</>
  else if (key === 'expenses') fields = <>{text('description','Description',true)}{grid(<>{select('category','Category',expenseCategories)}{number('total','Amount',old('total'),0.01)}{dateInput()}{select('method','Payment method',methods)}{select('status','Payment status',['Paid','Unpaid'])}</>)}{attachment('Receipt attachment (optional)')}</>
  else if (key === 'employees') fields = <>{text('name','Full name',true)}{grid(<>{text('cin','CIN (national ID card)',true)}{text('phone','Phone',false,'tel')}{text('position','Position',true)}{text('department','Department',true)}{dateInput('date','Employment date')}{number('rate','Salary per day (USD)')}{select('status','Status',['Active','Inactive'])}</>)}{attachment('Employee document (optional)')}</>
  else if (key === 'attendance') fields = <>
    {edit.bulk ? <fieldset className="grid gap-0.5"><legend className="text-sm font-semibold">Employees</legend>{store.employees.filter((e) => e.status === 'Active').map((e) => <label key={e.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="employees" className="size-4" value={e.id}/>{e.name}</label>)}</fieldset> : related('employee','Employee',store.employees,false,old('employee') || edit.party)}
    {grid(<>{dateInput()}{select('status','Attendance status',attendanceStatuses)}{number('overtime','Overtime hours',old('overtime') || 0)}{select('approval','Approval status',['Pending','Approved'])}</>)}
  </>
  else if (key === 'payroll') fields = <>{grid(<>{number('overtime','Overtime pay')}{number('bonus','Bonuses')}{number('deduction','Deductions')}</>)}</>
  else if (key === 'users') fields = <>{text('name','Full name',true)}{text('email','Email',true,'email')}{select('role','Role',roles)}{select('status','Status',['Active','Inactive'])}</>
  else fields = <>{text('name','Category name',true)}{text('description','Description')}</>

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const str = (name: string) => String(form.get(name) ?? '').trim()
    const num = (name: string) => Number(str(name))
    const fail = (message: string) => setError(message)
    if (file && file.size > 15 * 1024 * 1024) return fail('Choose a file smaller than 15 MB.')
    const fileLink = () => file ? URL.createObjectURL(file) : record?.fileUrl?.toString()
    if (key === 'deliveries') {
      if (!store.clients.some((c) => c.id === party) || lines.some((l) => !l.product || l.qty < 1)) return fail('Select a client and valid products.')
      const invoice = linked(store, deliveryId) ?? validBill
      if (invoice && (invoice.party !== party || invoice.type !== 'Sales')) return fail('The invoice must belong to this client.')
      if (note?.confirmed) return fail('Delivered deliveries cannot be edited.')
      if (invoice && paidDeliveryChanges(invoice, store, deliveryId, total)) return fail('This change would reduce the invoice below the payments already allocated.')
      const d = {id:deliveryId,party,lines,discount,date:str('date'),notes:str('notes'),confirmed:false}
      commit({...store,deliveries: note ? store.deliveries.map((x) => x.id === d.id ? d : x) : [d,...store.deliveries],
        invoices: invoice ? store.invoices.map((x) => x.id === invoice.id ? { ...x, links:[...new Set([...x.links,d.id])],total:round(x.total - (note && x.links.includes(note.id) ? amount(note) : 0) + total) } : x) : store.invoices},note ? 'Delivery updated' : 'Delivery draft created',d.id)
    } else if (key === 'invoices') {
      if (!party || str('due') < str('date')) return fail('Choose a valid account and a due date on or after the invoice date.')
      if (bill && bill.party !== party && store.payments.some((p) => p.invoice === bill.id)) return fail('The account cannot change after payments are allocated.')
      if (bill && store.payments.some((p) => p.invoice === bill.id && p.delivery && !ids.includes(p.delivery))) return fail('A payment references one of the selected delivery notes. Keep it linked.')
      const invoiceTotal = ids.length ? linkedTotal : num('total')
      if (!(invoiceTotal > 0) || (bill && round(bill.total - remaining(store,bill)) > invoiceTotal)) return fail('The invoice total must be positive and cannot be below payments already allocated.')
      const data: Bill = {id:bill?.id ?? next(store.invoices,'INV'),party,type:kind as Bill['type'],date:str('date'),due:str('due'),links:kind === 'Sales' ? ids : [],total:invoiceTotal,attachment:fileLink() || bill?.attachment}
      commit({...store,invoices:bill ? store.invoices.map((x) => x.id === data.id ? data : x) : [data,...store.invoices]},bill ? 'Invoice updated' : 'Invoice created',data.id)
    } else if (key === 'payments') {
      const value = round(num('total')), delivery = str('delivery')
      if (!validBill || value <= 0 || value > remaining(store,validBill)) return fail('Payment must be greater than zero and no more than the invoice balance.')
      if (delivery && !validBill.links.includes(delivery)) return fail('The delivery must be linked to this invoice.')
      const payment = {id:next(store.payments,'PAY'),invoice:validBill.id,date:str('date'),total:value,method:str('method'),reference:str('reference'),notes:str('notes'),delivery:delivery || undefined,...(file ? {file:file.name,fileUrl:fileLink()} : {})}
      commit({...store,payments:[payment,...store.payments]},'Payment registered',`${payment.id} · ${validBill.id}`)
    } else if (key === 'movements') {
      const product = str('product'), b = store.invoices.find((x) => x.id === str('invoice') && x.type === 'Purchase'), out = ['Stock out','Adjustment out'].includes(kind)
      if (kind === 'Purchase receipt' && !b) return fail('Select a purchase invoice.')
      const reserved = Number(store.products.find((p) => p.id === product)?.reserved ?? 0)
      if (out && stock(store,product) - reserved < qty) return fail('Not enough unreserved stock for this movement.')
      const m = {id:next(store.movements,'STK'),product,qty:out ? -qty : qty,date:str('date'),type:kind,reference:b?.id ?? str('reference'),party:b?.party ?? ''}
      commit({...store,movements:[m,...store.movements]},'Stock movement confirmed',m.id)
    } else if (key === 'attendance') {
      const employees = edit.bulk ? form.getAll('employees').map(String) : [str('employee')]
      if (!employees.length) return fail('Select at least one employee.')
      const changedDates = [str('date'), String(record?.date ?? '')]
      if (store.payroll.some((p) => ['Approved','Locked'].includes(String(p.status)) && changedDates.some((d) => d >= String(p.week) && d <= offset(6,String(p.week))))) return fail('This date belongs to an approved or locked payroll week.')
      const updated = [...store.attendance]
      for (const employee of employees) {
        const direct = updated.findIndex((x) => x.id === edit.id)
        const match = updated.findIndex((x) => x.employee === employee && x.date === str('date'))
        if (direct >= 0 && match >= 0 && direct !== match) return fail('An attendance record already exists for this employee and date.')
        const i = direct >= 0 ? direct : match
        const data = {id: i >= 0 ? updated[i].id : next(updated,'ATT'),employee,date:str('date'),status:str('status'),approval:str('approval'),overtime:num('overtime')}
        if (i >= 0) updated[i] = data; else updated.unshift(data)
      }
      const payroll = store.payroll.filter((p) => p.status !== 'Draft' || !changedDates.some((d) => d >= String(p.week) && d <= offset(6,String(p.week))))
      commit({...store,attendance:updated,payroll},'Attendance recorded',`${employees.length} employee record${employees.length === 1 ? '' : 's'}`)
    } else if (key === 'payroll' && record) {
      if (record.status !== 'Draft') return fail('Only draft payroll lines can be edited.')
      const data = {...record,overtime:num('overtime'),bonus:num('bonus'),deduction:num('deduction'),net:round(Number(record.base) + num('overtime') + num('bonus') - num('deduction'))}
      if (data.net < 0) return fail('Deductions cannot exceed gross pay.')
      commit({...store,payroll:store.payroll.map((p) => p.id === record.id ? data : p)},'Payroll line updated',record.id)
    } else {
      const collection = store[key] as Entry[]
      const data: Entry = { ...record, id: existing?.id ?? next(collection,prefixes[key] ?? 'REC') }
      const numeric = ['cost','price','minimum','reserved','rate','total']
      for (const [name,value] of form) data[name] = numeric.includes(name) ? Number(value) : String(value).trim()
      if (key === 'products' && collection.some((p) => p.id !== data.id && String(p.sku).toLowerCase() === String(data.sku).toLowerCase())) return fail('That SKU is already in use.')
      if (file) { data.file = file.name; data.fileUrl = fileLink() }
      commit({...store,[key]:existing ? collection.map((r) => r.id === data.id ? data : r) : [data,...collection]},existing ? 'Record updated' : 'Record created',String(data.name ?? data.description ?? data.id))
    }
  }
  return <Modal title={title} close={close}><form onSubmit={submit} className="grid gap-3.5">{fields}
    {error && <p role="alert" className="rounded-lg bg-[#fcebed] p-3 text-sm font-medium text-[#903546]">{error}</p>}
    <div className="flex flex-wrap justify-end gap-2 border-t border-erp-line pt-3"><button type="button" onClick={close} className={button}>Cancel</button><button type="submit" className={primary}><Icon name="check"/>{key === 'deliveries' ? 'Open delivery' : 'Save record'}</button></div>
  </form></Modal>
}

function paidDeliveryChanges(b: Bill, s: Store, id: string, total: number) {
  const old = s.deliveries.find((d) => d.id === id && b.links.includes(d.id))
  return round(b.total - (old ? amount(old) : 0) + total) < round(b.total - remaining(s,b))
}
