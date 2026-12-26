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
    <p className="text-[#8a8a94]">{label}</p>
    <p className={`font-semibold ${party.name ? '' : 'text-[#8a8a94]'}`}>{party.name || '—'}</p>
    {party.lines.map((l) => <p key={l} className="break-words">{l}</p>)}
  </div>
}

/** An amount with its currency in a lighter grey ("2,500 DH"). */
function Money({ n, className = '' }: { n: number; className?: string }) {
  const t = cash(n), i = t.lastIndexOf(' ')
  return <span className={`whitespace-nowrap tabular-nums ${className}`}>{t.slice(0, i)} <span className="text-[#8a8a94]">{t.slice(i + 1)}</span></span>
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
    <article aria-label={`Invoice ${data.number}`} className="flex flex-1 flex-col rounded-xl border border-erp-line bg-white px-10 py-10 text-[#100c2a] shadow-[0_1px_2px_rgba(0,0,0,.04),0_8px_24px_-12px_rgba(0,0,0,.14)] print:border-0 print:px-0 print:shadow-none">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-5">
        <div className="min-w-0">
          <h1 className="text-[44px] leading-[1.05] tracking-[-0.03em]"><span className="font-black">INVOICE</span> <span className="font-light">{data.number}</span></h1>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-lg"><span aria-hidden="true" className={`size-2 rounded-full ${meta.dot}`}/><span className={`font-medium ${meta.text}`}>{meta.label}</span>{data.notes.split('\n')[0] && <><span aria-hidden="true" className="text-[#8a8a94]">·</span><span className="break-words">{data.notes.split('\n')[0]}</span></>}</p>
        </div>
        <dl className="grid shrink-0 grid-cols-[auto_auto] gap-x-10 gap-y-1.5 text-sm">
          <dt className="text-[#8a8a94]">Issued</dt><dd className="text-end tabular-nums">{pretty(data.issued)}</dd>
          <dt className="text-[#8a8a94]">Due</dt><dd className={`text-end tabular-nums ${data.status === 'overdue' ? 'font-medium text-red-700' : ''}`}>{pretty(data.due)}</dd>
        </dl>
      </header>

      <div className="grid gap-6 border-y border-[#e9e9ec] py-5 sm:grid-cols-2 sm:gap-0">
        <div className="sm:pe-6"><Party label="Billed to" party={data.to}/></div>
        <div className="sm:border-s sm:border-[#e9e9ec] sm:ps-4"><Party label="From" party={data.from}/></div>
      </div>

      <div className="mt-10 flex-1 overflow-x-auto">
        <table className="w-full min-w-[30rem] text-sm">
          <caption className="sr-only">Items</caption>
          <thead><tr className="border-b border-[#e9e9ec]">
            <th scope="col" className="py-3 text-start font-normal">Description</th>
            <th scope="col" className="w-16 py-3 ps-3 text-start font-normal">Qty</th>
            <th scope="col" className="w-28 py-3 pe-3 text-end font-normal">Price</th>
            <th scope="col" className="w-32 py-3 text-end font-normal">Amount</th>
          </tr></thead>
          <tbody>
            {data.items.map((item, i) => <tr key={i} className="border-b border-[#e9e9ec] last:border-[#100c2a]">
              <td className="py-4 pe-4 align-top"><p className="break-words text-lg leading-6">{item.description || '—'}</p>{item.details && <p className="mt-1 text-[#8a8a94]">{item.details}</p>}</td>
              <td className="border-s border-[#e9e9ec] py-4 ps-3 align-top text-lg tabular-nums">{item.qty}</td>
              <td className="border-s border-[#e9e9ec] py-4 pe-3 text-end align-top text-lg"><Money n={item.price}/></td>
              <td className="border-s border-[#e9e9ec] py-4 text-end align-top text-lg"><Money n={round(item.qty * item.price)}/></td>
            </tr>)}
            {!data.items.length && <tr className="border-b border-[#100c2a]"><td colSpan={4} className="py-8 text-center text-[#8a8a94]">Nothing to show yet. Fill in the form.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="grid gap-6 pt-2 sm:grid-cols-2 sm:gap-0">
        <div />
        <dl className="text-lg">
          <div className="flex items-baseline justify-between gap-3 border-b border-[#e9e9ec] py-4"><dt>Total</dt><dd><Money n={subtotal}/></dd></div>
          {data.discount > 0 && <div className="flex items-baseline justify-between gap-3 border-b border-[#e9e9ec] py-4"><dt>Discount</dt><dd><Money n={-data.discount}/></dd></div>}
          {data.paid > 0 && <div className="flex items-baseline justify-between gap-3 border-b border-[#e9e9ec] py-4"><dt>Paid</dt><dd><Money n={-data.paid}/></dd></div>}
          <div className="flex items-baseline justify-between gap-3 py-4"><dt className="font-semibold">Amount due</dt><dd className="text-xl font-semibold"><Money n={left}/></dd></div>
          <div className="mt-4 h-24 rounded-md border border-[#e9e9ec]" aria-hidden="true" />
          <p className="mt-2 text-sm"><span className="font-medium">Client signature</span> <span className="text-[#8a8a94]">Preceded by "Approved"</span></p>
        </dl>
      </div>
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
