import { useEffect, useRef, useState } from 'react'
import { Icon } from './erpUI'

// A payment's receipt: printed out of a small printer, like a till receipt. (Design from the 21st.dev "receipt-checkout" component, made read-only and recoloured to the Twin Shop charcoal.)
export type ReceiptData = {
  storeName: string
  number: string
  date: string
  client: string
  invoice: string
  kind?: 'delivery' // paid straight on a delivery note (BL) instead of an invoice
  method: string
  reference: string
  parts?: { method: string; amount: string; reference: string }[] // a payment made with several methods at once: one line each
  amount: string
  invoiceTotal: string
  balance: string
  settled: boolean
  stamp?: string // replaces PAID / PARTIAL (e.g. DRAFT while the payment is still being typed)
  proofUrl?: string
  notes?: string
}

/** The receipt on its own (no dialog): used by the receipt dialog and, live, beside the Register Payment form. */
export function ReceiptTicket({ data, close, back }: { data: ReceiptData; close?: () => void; back?: () => void }) {
  const [print, setPrint] = useState(0) // changing it replays the printing animation
  return <>
    <style>{styles}</style>
    <div className="rt-checkout">
      {back && <button type="button" onClick={back} aria-label="Back to the details" title="Back to the details" className="rt-close rt-back print:hidden"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button>}
      {close && <button type="button" onClick={close} aria-label="Close receipt" className="rt-close print:hidden"><Icon name="close" className="size-4"/></button>}
      <div className="rt-printer" aria-hidden="true"><div className="rt-slot"/><span className="rt-light"/></div>
      <div className="rt-feed">
        <article key={print} className="rt-paper">
          <header className="rt-heading"><h2>{data.storeName}</h2><p className="rt-script">payment receipt</p></header>
          <div className="rt-meta"><span>RECEIPT NO. {data.number}</span><span>{data.date}</span></div>
          <div className="rt-columns" aria-hidden="true"><span>ITEM</span><span>AMOUNT</span></div>
          <ul className="rt-items">{data.parts && data.parts.length > 1
            ? data.parts.map((x, i) => <li key={i}><span className="rt-index">{String(i + 1).padStart(2, '0')}</span><div className="rt-product"><span>Paid by {x.method}</span><small>{data.invoice}{x.reference ? ` · ${x.reference}` : ''}</small></div><span className="rt-price">{x.amount}</span></li>)
            : <li><span className="rt-index">01</span><div className="rt-product"><span>Payment · {data.method}</span><small>{data.invoice}{data.reference ? ` · ${data.reference}` : ''}</small></div><span className="rt-price">{data.amount}</span></li>}</ul>
          <dl className="rt-summary">
            <div><dt>Client</dt><dd>{data.client}</dd></div>
            <div><dt>{data.kind === 'delivery' ? 'Delivery note (BL)' : 'Invoice'}</dt><dd>{data.invoice}</dd></div>
            <div><dt>{data.kind === 'delivery' ? 'BL total' : 'Invoice total'}</dt><dd>{data.invoiceTotal}</dd></div>
            <div><dt>Balance due</dt><dd>{data.balance}</dd></div>
            <div className="rt-total"><dt>Amount received</dt><dd>{data.amount}</dd></div>
          </dl>
          <div className="rt-status"><strong className="rt-stamp">{data.stamp ?? (data.settled ? 'PAID' : 'PARTIAL')}</strong>{data.notes && <span>{data.notes}</span>}</div>
          <div className="rt-actions print:hidden">
            <button type="button" className="rt-pay" onClick={() => window.print()}>Print / Save PDF</button>
            {data.proofUrl && <a className="rt-proof" href={data.proofUrl} target="_blank" rel="noreferrer">Open proof of payment</a>}
          </div>
        </article>
      </div>
      <button type="button" className="rt-reprint print:hidden" onClick={() => setPrint((v) => v + 1)}><span aria-hidden="true">↻</span> Replay print</button>
    </div>
  </>
}

export default function PaymentReceipt({ data, close, back }: { data: ReceiptData; close: () => void; back?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} onCancel={close} onClick={(e) => { if (e.target === ref.current) close() }} aria-label="Payment receipt" className="erp-print m-auto max-h-dvh w-[min(100vw,30rem)] overflow-y-auto bg-transparent p-4 text-erp-text outline-none backdrop:bg-[#141414]/70 backdrop:backdrop-blur-sm">
    <ReceiptTicket data={data} close={close} back={back}/>
  </dialog>
}

const styles = `
.rt-checkout{--rt-ink:#2B2B2B;width:100%;position:relative;isolation:isolate;color:#242225;font-family:'Courier New',monospace;font-weight:600;-webkit-font-smoothing:antialiased}.rt-checkout *{box-sizing:border-box}
.rt-close{position:absolute;top:-6px;inset-inline-end:-6px;z-index:6;display:grid;place-items:center;width:32px;height:32px;border:0;border-radius:50%;background:#fff;color:#2B2B2B;cursor:pointer;box-shadow:0 2px 8px #0006}
.rt-close.rt-back{inset-inline-end:auto;inset-inline-start:-6px}
.rt-printer{height:80px;position:relative;z-index:3;border-radius:15px;border:1px solid #c5c3c6;background:linear-gradient(180deg,#efedf0 0%,#a09fa1 5%,#f2f1f1 12%,#c9c8ca 26%,#99999d 56%,#b4b3b6 90%,#8d8b8e 100%);box-shadow:0 3px 3px #0005,0 16px 27px #09020d40,inset 0 0 0 5px #ffffff38,inset 0 1px 2px 2px #fff9}
.rt-slot{position:absolute;left:8%;right:8%;top:38px;height:7px;border-radius:8px;background:#17151a;box-shadow:0 -2px 2px #0005,0 2px 1px #fff9,inset 0 2px 2px #000}
.rt-light{position:absolute;width:4px;height:4px;right:5%;top:40px;border-radius:50%;background:#c9e6bb;box-shadow:0 0 5px #d8f8c3}
.rt-feed{position:relative;z-index:4;margin:-37px auto 0;width:80%;overflow:hidden;padding-bottom:18px;filter:drop-shadow(0 13px 10px #0005)}
.rt-paper{background:linear-gradient(180deg,#a8a7a5 0,#e4e3df 9px,#fdfcf8 35px,#faf9f5 70%,#f0efeb 100%);padding:20px 22px 22px;clip-path:polygon(0 0,100% 0,100% calc(100% - 9px),98% 100%,95% calc(100% - 9px),92% 100%,89% calc(100% - 9px),86% 100%,83% calc(100% - 9px),80% 100%,77% calc(100% - 9px),74% 100%,71% calc(100% - 9px),68% 100%,65% calc(100% - 9px),62% 100%,59% calc(100% - 9px),56% 100%,53% calc(100% - 9px),50% 100%,47% calc(100% - 9px),44% 100%,41% calc(100% - 9px),38% 100%,35% calc(100% - 9px),32% 100%,29% calc(100% - 9px),26% 100%,23% calc(100% - 9px),20% 100%,17% calc(100% - 9px),14% 100%,11% calc(100% - 9px),8% 100%,5% calc(100% - 9px),2% 100%,0 calc(100% - 9px));animation:rt-feed 1600ms cubic-bezier(.77,0,.175,1) both}
@keyframes rt-feed{from{transform:translateY(calc(-100% + 15px))}to{transform:translateY(0)}}
.rt-heading{margin-inline:-3.5%;text-align:center;container-type:inline-size}
.rt-heading h2{margin:0 0 .08em;font:900 min(23.3cqi,34px)/.98 "Arial Black","Helvetica Neue",Arial,sans-serif;letter-spacing:-.055em;overflow-wrap:anywhere}
.rt-script{font:italic 28px/1.2 'Snell Roundhand','Brush Script MT',cursive;margin:0 0 10px}
.rt-meta{display:flex;justify-content:space-between;gap:8px;border-block:2px dotted #777;padding:7px 0;font-size:11px;letter-spacing:.5px}
.rt-columns{display:flex;justify-content:space-between;font-size:11px;letter-spacing:.5px;color:#77716f;margin-top:12px}
.rt-items{list-style:none;padding:0;margin:4px 0 9px}.rt-items li{display:flex;align-items:start;gap:10px;padding:7px 0}
.rt-index{font-size:10px;color:#77716f;padding-top:3px}
.rt-product{flex:1;min-width:0;font-size:13px;line-height:1.3}.rt-product>span{display:block;overflow-wrap:anywhere}.rt-product small{display:block;font-size:11px;letter-spacing:.5px;color:#77716f;margin-top:5px;overflow-wrap:anywhere}
.rt-price{font-size:12px;padding-top:1px;white-space:nowrap}
.rt-summary{border-top:2px dotted #777;margin:0;padding:8px 0 10px;font-size:11px}.rt-summary>div{display:flex;justify-content:space-between;gap:12px;margin:7px 0}.rt-summary dd{margin:0;text-align:end;overflow-wrap:anywhere}
.rt-summary .rt-total{font-weight:bold;font-size:18px;border-top:1px solid #b7b2ac;margin-top:14px;padding-top:15px}
.rt-status{font-size:11px;line-height:1.5;text-align:center;margin:9px 0 10px;letter-spacing:.5px}
.rt-stamp{display:table;margin:0 auto 6px;padding:4px 10px 3px 13px;border:2px solid currentColor;border-radius:3px;color:var(--rt-ink);font:900 26px/1 Arial,sans-serif;letter-spacing:3px;transform:rotate(-4deg)}
.rt-actions{display:grid;gap:8px}
.rt-pay{font-family:inherit;font-size:12px;display:block;text-align:center;width:100%;border:0;border-radius:5px;padding:14px 16px;color:#fffaf6;background:var(--rt-ink);cursor:pointer;transition:transform 140ms cubic-bezier(.23,1,.32,1),background 140ms ease}
.rt-pay:active{transform:scale(.98)}.rt-pay:focus-visible,.rt-reprint:focus-visible{outline:3px solid #2B2B2B;outline-offset:4px}
.rt-proof{font-size:11px;text-align:center;color:#242225;text-decoration:underline;letter-spacing:.5px;padding:4px}
.rt-reprint{display:block;margin:0 auto;border:0;background:transparent;color:#e6e6e6;font:10px 'Courier New',monospace;letter-spacing:1px;cursor:pointer;padding:9px 12px}.rt-reprint span{font-size:16px;vertical-align:-1px;margin-right:5px}
@media(hover:hover) and (pointer:fine){.rt-pay:hover{background:#1A1A1A}.rt-reprint:hover{color:white}}
@media(prefers-reduced-motion:reduce){.rt-paper{animation:none}.rt-pay{transition:none}.rt-pay:active{transform:none}}
@media print{.erp-print{background:#fff!important}.rt-paper{animation:none}.rt-feed{filter:none;width:100%}.rt-printer{display:none}.rt-feed{margin-top:0}}
`
