import { useEffect, useState, type ReactNode } from 'react'
import { personPicture } from './avatar'
import { PurchasePayment } from './MaterialPurchase'
import { StatStrip } from './WorkshopPage'
import { amount, cash, noteLeft, paid, pretty, round, type Entry, type Key, type Store } from './erpData'
import type { EditState } from './erpEditor'
import { rowsFor } from './erpModules'
import { openSavedFile } from './erpSync'
import { toast } from './erpToast'
import { InvoiceMenu } from './erpToolbar'
import { Badge, FooterPager, Icon, Initials, Pager, button, primary } from './erpUI'
import { fetchPerson, supplierPurchases, type PersonRow, type SupplierPurchase } from './peopleApi'

const PAGE = 8
type Kind = 'clients' | 'suppliers'
type Tab = 'Deliveries' | 'Invoices' | 'Documents' | 'Payments' | 'Activity History' | 'Purchase History' | 'Purchase Invoices'

/** A client or a supplier as a page of its own: who it is on top, its numbers, then its deliveries, invoices, payments and papers (8 per page). */
export default function PartyPage({ kind, id, store, can, back, edit, open, remove, loaded, paidPurchase }: {
  kind: Kind; id: string; store: Store; can: (page: string) => boolean; back: () => void; edit: (e: EditState) => void; open: (key: Key, id: string) => void
  remove?: () => void; loaded: (row: PersonRow) => void; paidPurchase?: (code: string) => void
}) {
  const clients = kind === 'clients'
  const [tab, setTab] = useState<Tab | ''>('')
  const [page, setPage] = useState<Record<string, number>>({})
  const [bought, setBought] = useState<SupplierPurchase[] | null>(null)
  const [tried, setTried] = useState(false)
  const original = (store[kind] as Entry[]).find((r) => r.id === id) as PersonRow | undefined
  const noun = clients ? 'client' : 'supplier'
  // opened by its address (or from a short list): the complete record comes from the server
  useEffect(() => {
    if (original && original.version != null) { setTried(true); return }
    let live = true
    fetchPerson(kind, id).then((full) => { if (live && full) loaded(full) }).catch(() => undefined).finally(() => { if (live) setTried(true) })
    return () => { live = false }
  }, [kind, id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!clients && can('Stock Overview')) supplierPurchases(id).then(setBought).catch(() => setBought([])) }, [kind, id]) // eslint-disable-line react-hooks/exhaustive-deps
  const backLink = <button type="button" onClick={back} className="inline-flex w-fit items-center gap-2 rounded-lg px-1 py-1 text-sm font-semibold text-erp-text hover:underline"><Icon name="left" className="size-4"/>Back to {clients ? 'clients' : 'suppliers'}</button>
  const entry = rowsFor(store, kind).find((r) => r.id === id)
  if (!entry || !original) return <div className="grid gap-4">{backLink}<p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">{tried ? `This ${noun} is no longer available.` : 'Loading…'}</p></div>

  const bills = store.invoices.filter((b) => b.party === id)
  const docs = store.deliveries.filter((d) => d.party === id)
  const accountPaid = round(bills.reduce((n, b) => n + paid(store, b), 0) + docs.filter((d) => !store.invoices.some((b) => b.links.includes(d.id))).reduce((n, d) => n + (amount(d) - noteLeft(store, d)), 0))
  const storeBought = Number(entry.materialsTotal ?? 0), storePaid = Number(entry.materialsPaid ?? 0)
  const boughtTotal = bought ? round(bought.reduce((n, b) => n + b.total, 0)) : storeBought, boughtPaid = bought ? round(bought.reduce((n, b) => n + Math.min(b.paid, b.total), 0)) : storePaid
  const stats: [string, ReactNode, string][] = clients
    ? [['Total delivered', cash(docs.filter((d) => d.confirmed).reduce((n, d) => n + amount(d), 0)), 'truck'], ['Total paid', cash(accountPaid), 'check'], ['Outstanding balance', cash(Number(entry.balance)), 'wallet'], ['Delivery notes', docs.length, 'list']]
    : [['Total purchases', cash(Number(entry.purchases) - storeBought + boughtTotal), 'money'], ['Total paid', cash(accountPaid + boughtPaid), 'check'], ['Outstanding balance', cash(Number(entry.balance) - Math.max(0, storeBought - storePaid) + Math.max(0, boughtTotal - boughtPaid)), 'wallet']]

  const deliveries = rowsFor(store, 'deliveries').filter((r) => docs.some((d) => d.id === r.id))
  const invoices = rowsFor(store, 'invoices').filter((r) => bills.some((b) => b.id === r.id))
  const payments = rowsFor(store, 'payments').filter((r) => store.payments.some((p) => p.id === r.id && (p.invoice ? store.invoices.find((b) => b.id === p.invoice)?.party === id : store.deliveries.find((d) => d.id === p.delivery)?.party === id)))
  const tokens = [id, String(entry.name), ...docs.map((d) => d.id), ...bills.map((b) => b.id)]
  const activity = rowsFor(store, 'logs').filter((r) => tokens.some((t) => String(r.detail).includes(t)))
  const files: { id: string; label: string; url: string }[] = [
    ...(original.fileUrl ? [{ id: 'profile', label: String(original.file ?? 'Open document'), url: String(original.fileUrl) }] : []),
    ...bills.filter((b) => b.attachment).map((b) => ({ id: b.id, label: b.id, url: String(b.attachment) })),
  ]
  const tabs: [Tab, number | undefined][] = clients
    ? [...(can('Deliveries') ? [['Deliveries', deliveries.length] as [Tab, number]] : []), ...(can('Invoices') ? [['Invoices', invoices.length] as [Tab, number], ['Documents', files.length] as [Tab, number]] : []), ...(can('Payments') ? [['Payments', payments.length] as [Tab, number]] : []), ...(can('Activity Logs') ? [['Activity History', activity.length] as [Tab, number]] : [])]
    : [...(can('Stock Overview') ? [['Purchase History', bought?.length] as [Tab, number | undefined]] : []), ...(can('Invoices') ? [['Purchase Invoices', invoices.length] as [Tab, number]] : []), ...(can('Payments') ? [['Payments', payments.length] as [Tab, number]] : [])]
  const active = tabs.some(([k]) => k === tab) ? (tab as Tab) : tabs[0]?.[0]
  const rows: Entry[] = active === 'Deliveries' ? deliveries : active === 'Invoices' || active === 'Purchase Invoices' ? invoices : active === 'Payments' ? payments : active === 'Activity History' ? activity : active === 'Purchase History' ? (bought ?? []) as unknown as Entry[] : []
  const current = Math.min(page[active ?? ''] ?? 1, Math.max(1, Math.ceil(rows.length / PAGE)))
  const shown = rows.slice((current - 1) * PAGE, current * PAGE)
  const th = (labels: string[]) => <thead><tr className="bg-[#fafafa] text-start text-erp-muted">{labels.map((h, i) => <th key={i} scope="col" className="px-4 py-3 text-start font-medium">{h}</th>)}</tr></thead>
  const link = (k: Key, r: Entry) => <button type="button" className="font-semibold text-erp-primary hover:underline" onClick={() => open(k, String(r.id))}>{String(r.id)}</button>
  const money = (v: unknown, strong = true) => <td className={`px-4 py-3 whitespace-nowrap ${strong ? 'font-medium' : ''}`}>{cash(Number(v) || 0)}</td>
  const day = (v: unknown) => <td className="px-4 py-3 whitespace-nowrap">{pretty(String(v ?? ''))}</td>
  const tr = (r: Entry, cells: ReactNode) => <tr key={String(r.id)} className="border-t border-erp-line">{cells}</tr>
  const picture = clients ? undefined : personPicture(original, 'suppliers')
  const openFile = (url: string) => url.startsWith('erp-file:') ? openSavedFile(url).catch(() => toast('Could not open the file.', true)) : void window.open(url, '_blank', 'noopener')
  const fact = (icon: string, value: unknown) => String(value ?? '').trim() ? <p className="flex items-center gap-2 text-sm"><Icon name={icon} className="size-4 shrink-0 text-erp-muted"/><span className="min-w-0 break-words" dir={icon === 'phone' ? 'ltr' : undefined}>{String(value)}</span></p> : null
  const emptyText = active === 'Purchase History' && bought === null ? 'Loading…' : 'Nothing here yet.'
  return <div className="grid gap-4">
    {backLink}
    <section className="grid gap-5 rounded-2xl border border-erp-line bg-white p-4 sm:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-[#f7f6f4] p-2 sm:aspect-auto sm:min-h-52">
        {clients ? <Initials name={original.name} className="size-32 text-4xl"/> : picture ? <img src={picture} alt="" className="size-40 rounded-full object-cover"/> : <Icon name="truck" className="size-20 text-erp-muted"/>}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-[#f2f1ef] px-2.5 py-1 text-sm font-semibold">{id}</span><Badge value={String(original.status)}/></div>
        <h1 className="truncate text-3xl font-bold tracking-[-0.03em]">{original.name}</h1>
        <div className="grid gap-1.5">{fact('users', original.contact)}{fact('phone', original.phone)}{fact('pin', original.address)}</div>
        <div className="mt-auto flex flex-wrap gap-2 pt-3">
          {clients && can('Deliveries') && <button type="button" className={primary} onClick={() => edit({ key: 'deliveries', party: id })}><Icon name="plus" className="size-4"/>Open Delivery</button>}
          {clients && can('Invoices') && <InvoiceMenu className={button} label="Create Invoice" onPick={(scan) => edit({ key: 'invoices', party: id, ...(scan ? { scan: true } : {}) })}/>}
          {can('Payments') && <button type="button" className={clients ? button : primary} onClick={() => edit({ key: 'payments', party: id })}><Icon name="wallet" className="size-4"/>Register Payment</button>}
          <button type="button" className={button} onClick={() => edit({ key: kind, id })}><Icon name="edit" className="size-4"/>Edit {noun}</button>
        </div>
      </div>
    </section>
    <StatStrip stats={stats}/>
    {tabs.length > 0 && <>
      <div role="tablist" aria-label={`${clients ? 'Client' : 'Supplier'} activity`} className="flex flex-wrap gap-1 border-b border-erp-line">{tabs.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={active === k} onClick={() => setTab(k)} className={`-mb-px min-h-11 border-b-2 px-3 text-sm font-semibold ${active === k ? 'border-erp-action text-erp-text' : 'border-transparent text-erp-muted hover:text-erp-text'}`}>{k}{n != null ? ` (${n})` : ''}</button>)}</div>
      {active === 'Documents'
        ? <div className="rounded-2xl border border-erp-line bg-white p-4">{files.length ? <div className="flex flex-wrap gap-2">{files.map((f) => <button key={f.id} type="button" className={button} onClick={() => openFile(f.url)}><Icon name="doc"/>{f.label}</button>)}</div> : <p className="py-4 text-center text-sm text-erp-muted">No attachments for this profile.</p>}</div>
        : <>
          <div className="overflow-x-auto rounded-2xl border border-erp-line bg-white">
            <table className="w-full min-w-[44rem] border-collapse text-sm">
              {active === 'Deliveries' && <>{th(['Delivery no.', 'Date', 'Products', 'Amount', 'Payment', 'Delivery'])}<tbody>{shown.map((r) => tr(r, <><td className="px-4 py-3">{link('deliveries', r)}</td>{day(r.date)}<td className="max-w-72 truncate px-4 py-3">{String(r.products || '—')}</td>{money(r.total)}<td className="px-4 py-3"><Badge value={String(r.status || '—')}/></td><td className="px-4 py-3"><Badge value={String(r.dispatch || '—')}/></td></>))}</tbody></>}
              {(active === 'Invoices' || active === 'Purchase Invoices') && <>{th(['Invoice', 'Date', 'Due', 'Total', 'Paid', 'Remaining', 'Status'])}<tbody>{shown.map((r) => tr(r, <><td className="px-4 py-3">{link('invoices', r)}</td>{day(r.date)}{day(r.due)}{money(r.total)}{money(r.paid, false)}{money(r.balance, false)}<td className="px-4 py-3"><Badge value={String(r.status)}/></td></>))}</tbody></>}
              {active === 'Payments' && <>{th(['Payment', 'Date', 'Method', 'Reference', 'Amount', ''])}<tbody>{shown.map((r) => tr(r, <><td className="px-4 py-3">{link('payments', r)}</td>{day(r.date)}<td className="px-4 py-3">{String(r.method || '—')}</td><td className="px-4 py-3">{String(r.reference || '—')}</td>{money(r.total)}<td className="px-4 py-3 text-end"><button type="button" className={`${button} !min-h-9`} onClick={() => open('payments', String(r.id))}><Icon name="doc" className="size-4"/>Receipt</button></td></>))}</tbody></>}
              {active === 'Activity History' && <>{th(['Date', 'Event', 'Details', 'By'])}<tbody>{shown.map((r) => tr(r, <>{day(r.date)}<td className="px-4 py-3">{String(r.name ?? r.action ?? '')}</td><td className="max-w-80 truncate px-4 py-3">{String(r.detail ?? '')}</td><td className="px-4 py-3">{String(r.by ?? '')}</td></>))}</tbody></>}
              {active === 'Purchase History' && <>{th(['Date', 'Material', 'Quantity', 'Unit price', 'Total', 'Payment'])}<tbody>{(shown as unknown as SupplierPurchase[]).map((b) => <tr key={b.id} className="border-t border-erp-line">{day(b.date)}<td className="px-4 py-3">{b.material}</td><td className="px-4 py-3">{b.qty} {b.unit}</td>{money(b.unitPrice, false)}{money(b.total)}<td className="px-4 py-3"><PurchasePayment compact id={b.id} total={b.total} paid={b.paid} status={b.status} changed={(p) => { setBought((list) => list?.map((x) => x.id === b.id ? { ...x, paid: p, status: round(x.total - p) <= 0 ? 'Paid' : 'Partially Paid' } : x) ?? list); paidPurchase?.(id) }}/></td></tr>)}</tbody></>}
            </table>
            {!shown.length && <p className="px-4 py-8 text-center text-sm text-erp-muted">{emptyText}</p>}
          </div>
          <FooterPager><Pager total={rows.length} page={current} size={PAGE} onPage={(n) => setPage((p) => ({ ...p, [active ?? '']: n }))}/></FooterPager>
        </>}
    </>}
  </div>
}
