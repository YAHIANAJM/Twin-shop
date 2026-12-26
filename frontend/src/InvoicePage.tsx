import { useState } from 'react'
import InvoiceSheet, { sheetOfBill } from './InvoicePreview'
import { Big } from './InvoiceCards'
import { StatStrip } from './WorkshopPage'
import { cash, nameOf, paid, pretty, remaining, round, status, type Bill, type Entry, type Store } from './erpData'
import { Badge, FooterPager, Icon, Modal, Pager, button, primary } from './erpUI'
import { rowsFor } from './erpModules'

const PAGE = 8

/** One invoice as a page of its own: the paper and the main facts on top, its numbers, then its payments and delivery notes (8 per page). */
export default function InvoicePage({ id, store, workspace, back, edit, open, pay, canPay, canEdit, canDeliveries, canPayments, deliver, remove }: {
  id: string; store: Store; workspace: string; back: () => void; edit: () => void; open: (key: 'payments' | 'deliveries', id: string) => void; pay: () => void
  canPay: boolean; canEdit: boolean; canDeliveries: boolean; canPayments: boolean; deliver?: (id: string) => void; remove?: () => void
}) {
  const [tab, setTab] = useState<'payments' | 'deliveries' | 'items'>('payments')
  const [page, setPage] = useState<Record<string, number>>({})
  const [print, setPrint] = useState(false)
  const [big, setBig] = useState(false)
  const bill: Bill | undefined = store.invoices.find((b) => b.id === id)
  const backLink = <button type="button" onClick={back} className="inline-flex w-fit items-center gap-2 rounded-lg px-1 py-1 text-sm font-semibold text-erp-text hover:underline"><Icon name="left" className="size-4"/>Back to invoices</button>
  if (!bill) return <div className="grid gap-4">{backLink}<p className="rounded-2xl border border-erp-line px-4 py-10 text-center text-sm text-erp-muted">This invoice is no longer available.</p></div>
  const sheet = sheetOfBill(store, workspace, bill)
  const left = remaining(store, bill), total = bill.total
  const payments: Entry[] = rowsFor(store, 'payments').filter((r) => r.invoice === bill.id)
  const notes: Entry[] = rowsFor(store, 'deliveries').filter((r) => bill.links.includes(String(r.id)))
  const items = bill.items ?? []
  const tabs: ['payments' | 'deliveries' | 'items', string, number][] = [
    ...(canPayments ? [['payments', 'Payments', payments.length] as ['payments', string, number]] : []),
    ...(canDeliveries ? [['deliveries', 'Linked deliveries', notes.length] as ['deliveries', string, number]] : []),
    ...(items.length ? [['items', 'Items', items.length] as ['items', string, number]] : []),
  ]
  const active = tabs.some(([k]) => k === tab) ? tab : tabs[0]?.[0]
  const rows: Entry[] = active === 'payments' ? payments : active === 'deliveries' ? notes : items.map((it, i) => ({ id: String(i + 1), ...it, total: round(it.qty * it.price) }))
  const shownPage = Math.min(page[active ?? ''] ?? 1, Math.max(1, Math.ceil(rows.length / PAGE)))
  const shown = rows.slice((shownPage - 1) * PAGE, shownPage * PAGE)
  const th = (labels: string[]) => <thead><tr className="bg-[#fafafa] text-start text-erp-muted">{labels.map((h, i) => <th key={i} scope="col" className="px-4 py-3 text-start font-medium">{h}</th>)}</tr></thead>
  const link = (k: 'payments' | 'deliveries', r: Entry) => <button type="button" className="font-semibold text-erp-primary hover:underline" onClick={() => open(k, String(r.id))}>{String(r.id)}</button>
  const money = (v: unknown) => <td className="px-4 py-3 whitespace-nowrap font-medium">{cash(Number(v) || 0)}</td>
  const sheetBox = <button type="button" aria-label={`Preview invoice ${bill.id}`} title="Preview invoice" onClick={() => setBig(true)} className="relative h-60 w-full cursor-zoom-in overflow-hidden rounded-xl bg-[#f2f1ef] outline-offset-2 [container-type:inline-size] sm:h-auto sm:min-h-60">
    <div aria-hidden="true" style={{ scale: 'calc(tan(atan2(100cqw - 3rem, 768px)))' }} className="pointer-events-none absolute start-1/2 top-6 flex h-[612px] w-[768px] origin-top -translate-x-1/2 flex-col overflow-hidden rounded-xl bg-white shadow-[0_0_0_2px_rgba(0,0,0,0.08)] rtl:translate-x-1/2"><InvoiceSheet bare data={sheet}/></div>
    <span className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#f2f1ef] via-[#f2f1ef]/70 to-transparent"/>
  </button>
  return <div className="grid gap-4">
    {backLink}
    <section className="grid gap-5 rounded-2xl border border-erp-line bg-white p-4 sm:grid-cols-[18rem_minmax(0,1fr)]">
      {sheetBox}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-[#f2f1ef] px-2.5 py-1 text-sm font-semibold">{bill.id}</span><Badge value={status(store, bill)}/><span className="rounded-md bg-[#f2f1ef] px-2.5 py-1 text-sm font-semibold text-erp-muted">{bill.type} invoice</span></div>
        <h1 className="truncate text-3xl font-bold tracking-[-0.03em]">{nameOf(store, bill.party)}</h1>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-erp-muted"><span className="inline-flex items-center gap-1.5"><Icon name="calendar" className="size-4"/>Issued {pretty(bill.date)}</span><span className="inline-flex items-center gap-1.5"><Icon name="clock" className="size-4"/>Due {pretty(bill.due)}</span></p>
        {bill.notes && <p className="text-sm">{bill.notes}</p>}
        <div className="mt-auto flex flex-wrap gap-2 pt-3">
          {canPay && left > 0 && <button type="button" className={primary} onClick={pay}><Icon name="wallet" className="size-4"/>Register payment</button>}
          <button type="button" className={button} onClick={() => setPrint(true)}><Icon name="print" className="size-4"/>PDF Preview</button>
          {canEdit && <button type="button" className={button} onClick={edit}><Icon name="edit" className="size-4"/>Edit invoice</button>}
        </div>
      </div>
    </section>
    <StatStrip stats={[['Total', cash(total), 'money'], ['Paid', cash(paid(store, bill)), 'check'], ['Remaining', cash(left), 'wallet'], ['Delivery notes', bill.links.length, 'truck'], ['Payments', payments.length, 'list']]}/>
    {tabs.length > 0 && <>
      <div role="tablist" aria-label="Invoice activity" className="flex flex-wrap gap-1 border-b border-erp-line">{tabs.map(([k, label, n]) => <button key={k} type="button" role="tab" aria-selected={active === k} onClick={() => setTab(k)} className={`-mb-px min-h-11 border-b-2 px-3 text-sm font-semibold ${active === k ? 'border-erp-action text-erp-text' : 'border-transparent text-erp-muted hover:text-erp-text'}`}>{label} ({n})</button>)}</div>
      <div className="overflow-x-auto rounded-2xl border border-erp-line bg-white">
        <table className="w-full min-w-[40rem] border-collapse text-sm">
          {active === 'payments' && <>{th(['Payment', 'Date', 'Method', 'Reference', 'Amount', ''])}<tbody>{shown.map((r) => <tr key={String(r.id)} className="border-t border-erp-line"><td className="px-4 py-3">{link('payments', r)}</td><td className="px-4 py-3 whitespace-nowrap">{pretty(String(r.date ?? ''))}</td><td className="px-4 py-3">{String(r.method || '—')}</td><td className="px-4 py-3">{String(r.reference || '—')}</td>{money(r.total)}<td className="px-4 py-3 text-end"><button type="button" className={`${button} !min-h-9`} onClick={() => open('payments', String(r.id))}><Icon name="doc" className="size-4"/>Receipt</button></td></tr>)}</tbody></>}
          {active === 'deliveries' && <>{th(['Delivery no.', 'Date', 'Products', 'Quantity', 'Amount', 'Delivery', ''])}<tbody>{shown.map((r) => <tr key={String(r.id)} className="border-t border-erp-line"><td className="px-4 py-3">{link('deliveries', r)}</td><td className="px-4 py-3 whitespace-nowrap">{pretty(String(r.date ?? ''))}</td><td className="max-w-72 truncate px-4 py-3">{String(r.products || '—')}</td><td className="px-4 py-3">{String(r.qty ?? '')}</td>{money(r.total)}<td className="px-4 py-3"><Badge value={String(r.dispatch || '—')}/></td><td className="px-4 py-3 text-end"><span className="inline-flex gap-1.5">{deliver && r.dispatch !== 'Delivered' && <button type="button" className={`${primary} !min-h-9`} onClick={() => deliver(String(r.id))}><Icon name="check" className="size-4"/>Mark as delivered</button>}<button type="button" className={`${button} !min-h-9`} onClick={() => open('deliveries', String(r.id))}>Open<Icon name="right" className="size-3.5"/></button></span></td></tr>)}</tbody></>}
          {active === 'items' && <>{th(['#', 'Description', 'Quantity', 'Unit price', 'Total'])}<tbody>{shown.map((r) => <tr key={String(r.id)} className="border-t border-erp-line"><td className="px-4 py-3">{String(r.id)}</td><td className="px-4 py-3">{String(r.description)}</td><td className="px-4 py-3">{String(r.qty)}</td>{money(r.price)}{money(r.total)}</tr>)}</tbody></>}
        </table>
        {!shown.length && <p className="px-4 py-8 text-center text-sm text-erp-muted">Nothing here yet.</p>}
      </div>
      <FooterPager><Pager total={rows.length} page={shownPage} size={PAGE} onPage={(n) => setPage((p) => ({ ...p, [active ?? '']: n }))}/></FooterPager>
    </>}
    {big && <Big data={sheet} close={() => setBig(false)}/>}
    {print && <Modal wide print title={`${bill.type} Invoice · ${bill.id}`} close={() => setPrint(false)}><InvoiceSheet data={sheet}/></Modal>}
  </div>
}
