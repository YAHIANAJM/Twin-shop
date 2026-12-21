import { useEffect, useRef } from 'react'
import { Icon } from './erpUI'
import { getLang } from './i18n/translate'

/** Show a message at the top right from anywhere (a modal, a hook…). `error` makes it red. */
export function toast(text: string, error = false) { window.dispatchEvent(new CustomEvent('twin-shop:toast', { detail: { text, error } })) }

/** The message that pops up at the top right. It is a manual popover so it shows ABOVE an open modal too (a red one for errors). */
export default function Toast({ text, error, stamp, close }: { text: string; error: boolean; stamp: number; close: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const shown = !error && text && getLang() === 'ar' ? 'تم التأكيد' : text // in Arabic every success message just says "confirmed"
  useEffect(() => {
    const el = box.current
    if (!el) return
    try { el.hidePopover() } catch { /* it was not open */ }
    if (text) try { el.showPopover() } catch { /* an old browser keeps it as a normal fixed box */ }
  }, [text, stamp])
  return <div ref={box} popover="manual" role={error ? 'alert' : 'status'} aria-live={error ? 'assertive' : 'polite'}
    className={`!fixed !inset-auto !end-3 !top-3 !m-0 max-w-[min(26rem,calc(100vw-1.5rem))] items-center gap-2 rounded-xl py-1 ps-3 text-sm text-white shadow-lg ${text ? 'flex' : 'hidden'} ${error ? 'bg-[#b3261e]' : 'bg-erp-primary'}`}>
    <Icon name={error ? 'warning' : 'check'}/><span className="min-w-0 break-words py-2">{shown}</span>
    <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-white/15" aria-label="Dismiss message" onClick={close}><Icon name="close"/></button>
  </div>
}
