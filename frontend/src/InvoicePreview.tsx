import { cash, day, nameOf, paid, pretty, remaining, round, type Bill, type InvoiceItem, type Store } from './erpData'
import { Icon, button } from './erpUI'

// The invoice sheet: the paper the client receives. Shown live while an invoice is typed and again when an invoice is opened for printing.
// (Layout from the 21st.dev "invoice-preview" component, rebuilt with the Twin Shop colours and without the extra dependencies.)
export type SheetStatus = 'paid' | 'pending' | 'overdue' | 'draft'
export type SheetItem = { description: string; details?: string; qty: number; price: number }
export type SheetParty = { name: string; lines: string[] }
export type SheetData = {
  number: string; status: SheetStatus; issued: string; due: string
  from: SheetParty; to: SheetParty
  items: SheetItem[]; discount: number; paid: number; notes: string
}

const META: Record<SheetStatus, { label: string; dot: string; text: string }> = {
  paid: { label: 'Paid', dot: 'bg-emerald-500', text: 'text-emerald-700' },
  pending: { label: 'Awaiting payment', dot: 'bg-amber-500', text: 'text-amber-700' },
  overdue: { label: 'Overdue', dot: 'bg-red-500', text: 'text-red-700' },
  draft: { label: 'Draft', dot: 'bg-erp-muted/60', text: 'text-erp-muted' },
}

function Party({ label, party }: { label: string; party: SheetParty }) {
  return <div className="min-w-0 text-sm leading-6">
    <p className="text-erp-muted">{label}</p>
    <p className={`font-medium ${party.name ? '' : 'text-erp-muted'}`}>{party.name || '—'}</p>
    {party.lines.map((l) => <p key={l} className="break-words text-erp-muted">{l}</p>)}
  </div>
}

export default function InvoiceSheet({ data, live = false, bare = false }: { data: SheetData; live?: boolean; bare?: boolean }) {
  const subtotal = round(data.items.reduce((n, i) => n + i.qty * i.price, 0))
  const total = round(subtotal - data.discount)
  const left = round(Math.max(0, total - data.paid))
  const meta = META[data.status]
  return <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col">
    {!bare && <div className="mb-2.5 flex items-center justify-between gap-2 print:hidden">
      <span className={`text-sm font-semibold ${live ? 'text-white' : ''}`}>{live ? 'Live preview' : 'Invoice'}</span>
      <button type="button" className={live ? 'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-white/20 bg-white/10 px-3.5 text-sm font-medium text-white transition-colors hover:bg-white/20 sm:min-h-9' : button} onClick={() => window.print()}><Icon name="print"/>Print / Save PDF</button>
    </div>}
    <article aria-label={`Invoice ${data.number}`} className="flex flex-1 flex-col rounded-xl border border-erp-line bg-white text-erp-text shadow-[0_1px_2px_rgba(0,0,0,.04),0_8px_24px_-12px_rgba(0,0,0,.14)] print:border-0 print:shadow-none">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-erp-line px-6 py-4">
        <div className="min-w-0">
          <p className="text-base font-semibold tracking-tight">{data.from.name || '—'}</p>
          <h1 className="mt-3 flex items-center gap-1.5 text-sm text-erp-muted"><span>Invoice</span><span className="font-mono text-erp-text">{data.number}</span></h1>
          <p className="mt-0.5 text-2xl font-semibold tracking-[-0.03em] tabular-nums">{cash(total)}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <span aria-hidden="true" className={`size-1.5 rounded-full ${meta.dot}`}/>
            <span className={`font-medium ${meta.text}`}>{meta.label}</span>
            <span aria-hidden="true" className="text-erp-muted">·</span><span className="text-erp-muted">Due</span><span className="text-erp-muted tabular-nums">{pretty(data.due)}</span>
          </p>
        </div>
        <dl className="grid shrink-0 grid-cols-[auto_auto] gap-x-6 gap-y-1.5 text-sm">
          <dt className="text-erp-muted">Issued</dt><dd className="text-end tabular-nums">{pretty(data.issued)}</dd>
          <dt className="text-erp-muted">Due</dt><dd className={`text-end tabular-nums ${data.status === 'overdue' ? 'font-medium text-red-700' : ''}`}>{pretty(data.due)}</dd>
        </dl>
      </header>

      <div className="grid gap-4 px-6 py-4 sm:grid-cols-2">
        <Party label="From" party={data.from}/>
        <Party label="Billed to" party={data.to}/>
      </div>

      <div className="flex-1 overflow-x-auto px-6">
        <table className="w-full min-w-[26rem] text-sm">
          <caption className="sr-only">Items</caption>
          <thead><tr className="border-y border-erp-line text-start text-erp-muted">
            <th scope="col" className="py-2.5 text-start font-normal">Description</th>
            <th scope="col" className="w-14 py-2.5 text-end font-normal">Qty</th>
            <th scope="col" className="w-24 py-2.5 text-end font-normal">Rate</th>
            <th scope="col" className="w-28 py-2.5 text-end font-normal">Amount</th>
          </tr></thead>
          <tbody>
            {data.items.map((item, i) => <tr key={i} className="border-b border-dashed border-erp-line last:border-solid">
              <td className="py-2 pe-4 align-top"><p className="break-words font-medium">{item.description || '—'}</p>{item.details && <p className="mt-0.5 text-erp-muted">{item.details}</p>}</td>
              <td className="py-2 text-end align-top tabular-nums text-erp-muted">{item.qty}</td>
              <td className="py-2 text-end align-top tabular-nums text-erp-muted">{cash(item.price)}</td>
              <td className="py-2 text-end align-top font-medium tabular-nums">{cash(round(item.qty * item.price))}</td>
            </tr>)}
            {!data.items.length && <tr className="border-b border-erp-line"><td colSpan={4} className="py-6 text-center text-erp-muted">Nothing to show yet. Fill in the form.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end px-6 py-4">
        <dl className="w-full max-w-[18rem] space-y-2 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-erp-muted">Subtotal</dt><dd className="tabular-nums">{cash(subtotal)}</dd></div>
          {data.discount > 0 && <div className="flex justify-between gap-3"><dt className="text-erp-muted">Discount</dt><dd className="tabular-nums">−{cash(data.discount)}</dd></div>}
          {data.paid > 0 && <div className="flex justify-between gap-3"><dt className="text-erp-muted">Paid</dt><dd className="tabular-nums">−{cash(data.paid)}</dd></div>}
          <div className="flex items-baseline justify-between gap-3 border-t border-erp-line pt-3"><dt className="font-medium">Amount due</dt><dd className="text-lg font-semibold tabular-nums">{cash(left)}</dd></div>
        </dl>
      </div>

      {data.notes && <footer className="whitespace-pre-line break-words border-t border-erp-line px-6 py-3.5 text-sm leading-6 text-erp-muted">{data.notes}</footer>}
    </article>
  </div>
}

/** What the sheet shows for an invoice that is being typed or that already exists. Linked deliveries give the items; otherwise the typed items do. */
export function buildSheet(store: Store, workspace: string, o: {
  number: string; sales: boolean; party: string; date: string; due: string
  ids: string[]; items: InvoiceItem[]; notes: string; status: SheetStatus; paid?: number
}): SheetData {
  const person = [...store.clients, ...store.suppliers].find((p) => p.id === o.party)
  const other: SheetParty = { name: person ? String(person.name) : '', lines: [person?.address, person?.phone].filter(Boolean).map(String) }
  const mine: SheetParty = { name: workspace, lines: [] }
  const picked = o.ids.length ? store.deliveries.filter((d) => o.ids.includes(d.id)) : []
  const items: SheetItem[] = picked.length
    ? picked.flatMap((d) => d.lines.map((l) => ({ description: nameOf(store, l.product), details: `${d.id} · ${pretty(d.date)}`, qty: l.qty, price: l.price })))
    : o.items.filter((i) => i.description.trim() || i.price).map((i) => ({ description: i.description.trim(), qty: i.qty, price: i.price }))
  const discount = round(picked.reduce((n, d) => n + d.lines.reduce((a, l) => a + l.qty * l.price, 0) * d.discount / 100, 0))
  return { number: o.number, status: o.status, issued: o.date, due: o.due, from: o.sales ? mine : other, to: o.sales ? other : mine, items, discount, paid: o.paid ?? 0, notes: o.notes }
}

export const billStatus = (store: Store, bill: Bill): SheetStatus => remaining(store, bill) <= 0 ? 'paid' : bill.due < day() ? 'overdue' : 'pending'

/** The saved invoice as a sheet (used when it is opened for printing). */
export const sheetOfBill = (store: Store, workspace: string, bill: Bill) => buildSheet(store, workspace, {
  number: bill.id, sales: bill.type === 'Sales', party: bill.party, date: bill.date, due: bill.due, ids: bill.links,
  items: bill.items ?? (bill.links.length ? [] : [{ description: 'Invoice total', qty: 1, price: bill.total }]), notes: bill.notes ?? '', status: billStatus(store, bill), paid: paid(store, bill),
})
