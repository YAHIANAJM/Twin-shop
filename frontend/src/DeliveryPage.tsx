import { useState } from 'react'
import { personPicture } from './avatar'
import { BoxArt, TruckArt } from './DeliveryArt'
import { amount, cash, linked, nameOf, noteLeft, noteShare, pretty, round, type Delivery, type Entry, type Store } from './erpData'
import { Badge, FooterPager, Icon, Modal, Pager, button, primary } from './erpUI'
import { rowsFor } from './erpModules'
import { ProductPicture } from './ProductPicture'
import { StatStrip } from './WorkshopPage'

const PAGE = 8

/** One delivery as a page of its own: its picture and main facts on top, its numbers, then its products and payments (8 per page). */
export default function DeliveryPage({ id, store, loading, workspace, back, edit, deliver, pay, open, remove, canPay, canEdit, canInvoices, canPayments }: {
  id: string; store: Store; loading: boolean; workspace: string; back: () => void; edit: () => void; deliver: () => void; pay: () => void; open: (key: 'payments' | 'invoices', id: string) => void
  remove?: () => void; canPay: boolean; canEdit: boolean; canInvoices: boolean; canPayments: boolean
}) {
  const [tab, setTab] = useState<'products' | 'payments'>('products')
  const [page, setPage] = useState<Record<string, number>>({})
  const [print, setPrint] = useState(false)
  const d: Delivery | undefined = store.deliveries.find((x) => x.id === id)
  const backLink = <button type="button" onClick={back} className="inline-flex w-fit items-center gap-2 rounded-lg px-1 py-1 text-sm font-semibold text-erp-text hover:underline"><Icon name="left" className="size-4"/>Back to deliveries</button>
  if (!d) return <div className="grid gap-4">{backLink}<p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">{loading ? 'Loading…' : 'This delivery is no longer available.'}</p></div>
  const bill = linked(store, d.id)
  const share = noteShare(store, d)
  const total = amount(d)
  const got = share ? share.paid : round(total - noteLeft(store, d)), left = share ? share.left : noteLeft(store, d)
  const payStatus = left <= 0 ? 'Paid' : got > 0 ? 'Partially Paid' : 'Unpaid'
  const client = nameOf(store, d.party)
  const payments: Entry[] = rowsFor(store, 'payments').filter((r) => store.payments.some((p) => p.id === r.id && (p.delivery === d.id || (bill && p.invoice === bill.id))))
  const products: Entry[] = d.lines.map((l, i) => { const p = store.products.find((x) => x.id === l.product); return { id: String(i + 1), picture: personPicture(p ?? { id: l.product, name: nameOf(store, l.product) }, 'products'), sku: p?.sku, name: nameOf(store, l.product), qty: l.qty, price: l.price, total: round(l.qty * l.price) } })
  const tabs: ['products' | 'payments', string, number][] = [['products', 'Products', products.length], ...(canPayments ? [['payments', 'Payments', payments.length] as ['payments', string, number]] : [])]
  const active = tabs.some(([k]) => k === tab) ? tab : 'products'
  const rows = active === 'products' ? products : payments
  const shownPage = Math.min(page[active] ?? 1, Math.max(1, Math.ceil(rows.length / PAGE)))
  const shown = rows.slice((shownPage - 1) * PAGE, shownPage * PAGE)
  const th = (labels: string[]) => <thead><tr className="bg-[#fafafa] text-start text-erp-muted">{labels.map((h, i) => <th key={i} scope="col" className="px-4 py-3 text-start font-medium">{h}</th>)}</tr></thead>
  const money = (v: unknown) => <td className="px-4 py-3 whitespace-nowrap font-medium">{cash(Number(v) || 0)}</td>
  const fact = (icon: string, text: string) => <span className="inline-flex items-center gap-1.5"><Icon name={icon} className="size-4"/>{text}</span>
  return <div className="grid gap-4">
    {backLink}
    <section className="grid gap-5 rounded-2xl border border-erp-line bg-white p-4 sm:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="relative grid h-52 place-items-center overflow-hidden rounded-xl bg-[#f2f1ef] sm:h-auto sm:min-h-52">
        <TruckArt className="h-28 w-auto"/>
        <BoxArt className="absolute -bottom-1 end-1 h-14 w-auto"/>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-[#f2f1ef] px-2.5 py-1 text-sm font-semibold">{d.id}</span><Badge value={d.confirmed ? 'Delivered' : 'On the way'}/><Badge value={payStatus}/></div>
        <h1 className="truncate text-3xl font-bold tracking-[-0.03em]">{client}</h1>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-erp-muted">{fact('calendar', pretty(d.date))}{d.time && fact('clock', d.time)}{fact('money', `Discount ${d.discount}%`)}</p>
        {bill && canInvoices && <p className="text-sm text-erp-muted">Related Invoice: <button type="button" className="font-semibold text-erp-primary hover:underline" onClick={() => open('invoices', bill.id)}>{bill.id}</button></p>}
        {d.notes && <p className="text-sm">{d.notes}</p>}
        <div className="mt-auto flex flex-wrap gap-2 pt-3">
          {!d.confirmed && canEdit && <button type="button" className={primary} onClick={deliver}><Icon name="check" className="size-4"/>Mark as delivered</button>}
          {canPay && left > 0 && <button type="button" className={d.confirmed ? primary : button} onClick={pay}><Icon name="wallet" className="size-4"/>Register payment</button>}
          <button type="button" className={button} onClick={() => setPrint(true)}><Icon name="print" className="size-4"/>PDF Preview</button>
          {canEdit && !d.confirmed && <button type="button" className={button} onClick={edit}><Icon name="edit" className="size-4"/>Edit</button>}
        </div>
      </div>
    </section>
    <StatStrip stats={[['Total', cash(total), 'money'], ['Paid', cash(got), 'check'], ['Left to pay', cash(Math.max(0, left)), 'wallet'], ['Products', products.length, 'box'], ['Payments', payments.length, 'list']]}/>
    <div role="tablist" aria-label="Delivery activity" className="flex flex-wrap gap-1 border-b border-erp-line">{tabs.map(([k, label, n]) => <button key={k} type="button" role="tab" aria-selected={active === k} onClick={() => setTab(k)} className={`-mb-px min-h-11 border-b-2 px-3 text-sm font-semibold ${active === k ? 'border-erp-action text-erp-text' : 'border-transparent text-erp-muted hover:text-erp-text'}`}>{label} ({n})</button>)}</div>
    <div className="overflow-x-auto rounded-2xl border border-erp-line bg-white">
      <table className="w-full min-w-[40rem] border-collapse text-sm">
        {active === 'products' && <>{th(['', 'REF', 'Product', 'Quantity', 'Unit price', 'Total'])}<tbody>{shown.map((r) => <tr key={String(r.id)} className="border-t border-erp-line"><td className="w-16 px-4 py-2"><ProductPicture src={String(r.picture)} className="size-10"/></td><td className="px-4 py-3">{String(r.sku || '—')}</td><td className="px-4 py-3 font-medium">{String(r.name)}</td><td className="px-4 py-3">{String(r.qty)}</td>{money(r.price)}{money(r.total)}</tr>)}</tbody></>}
        {active === 'payments' && <>{th(['Payment', 'Date', 'Method', 'Reference', 'Amount', ''])}<tbody>{shown.map((r) => <tr key={String(r.id)} className="border-t border-erp-line"><td className="px-4 py-3"><button type="button" className="font-semibold text-erp-primary hover:underline" onClick={() => open('payments', String(r.id))}>{String(r.id)}</button></td><td className="px-4 py-3 whitespace-nowrap">{pretty(String(r.date ?? ''))}</td><td className="px-4 py-3">{String(r.method || '—')}</td><td className="px-4 py-3">{String(r.reference || '—')}</td>{money(r.total)}<td className="px-4 py-3 text-end"><button type="button" className={`${button} !min-h-9`} onClick={() => open('payments', String(r.id))}><Icon name="doc" className="size-4"/>Receipt</button></td></tr>)}</tbody></>}
      </table>
      {!shown.length && <p className="px-4 py-8 text-center text-sm text-erp-muted">Nothing here yet.</p>}
    </div>
    <FooterPager><Pager total={rows.length} page={shownPage} size={PAGE} onPage={(n) => setPage((p) => ({ ...p, [active]: n }))}/></FooterPager>
    {print && <Modal print title={`Delivery · ${d.id}`} close={() => setPrint(false)}>
      <div className="grid gap-4">
        <div><p className="font-semibold text-erp-primary">{workspace}</p><p className="text-sm text-erp-muted">Twin Shop</p></div>
        <dl className="grid gap-3 rounded-xl border border-erp-line bg-[#fafbfd] p-4 sm:grid-cols-2">{([['Client', client], ['Delivery date', pretty(d.date)], ['Delivery no.', d.id], ['Delivery status', d.confirmed ? 'Delivered' : 'On the way']] as const).map(([l, v]) => <div key={l}><dt className="text-sm text-erp-muted">{l}</dt><dd className="mt-0.5 text-sm font-medium">{v}</dd></div>)}</dl>
        <table className="w-full border-collapse text-sm">{th(['REF', 'Product', 'Quantity', 'Unit price', 'Total'])}<tbody>{products.map((r) => <tr key={String(r.id)} className="border-t border-erp-line"><td className="px-4 py-2">{String(r.sku || '—')}</td><td className="px-4 py-2">{String(r.name)}</td><td className="px-4 py-2">{String(r.qty)}</td>{money(r.price)}{money(r.total)}</tr>)}</tbody></table>
        <dl className="grid gap-3 rounded-xl border border-erp-line bg-[#fafbfd] p-4 sm:grid-cols-3">{([['Discount', `${d.discount}%`], ['Delivery total', cash(total)], ['Related invoice', bill?.id ?? 'None']] as const).map(([l, v]) => <div key={l}><dt className="text-sm text-erp-muted">{l}</dt><dd className="mt-0.5 text-sm font-medium">{v}</dd></div>)}</dl>
        <button type="button" className={`${primary} w-fit print:hidden`} onClick={() => window.print()}><Icon name="print"/>Print / Save PDF</button>
      </div>
    </Modal>}
  </div>
}
