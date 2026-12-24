import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BoxArt, TruckArt } from './DeliveryArt'
import { Icon } from './erpUI'

/** The little film played after "Confirm delivery": the truck grows and drives in, an open box appears behind it, the box closes and is pushed
 *  into the back door of the truck (fading away on the side that touches the truck), the truck leaves, the modal shrinks and a check mark
 *  stays in the middle. */
export type Phase = 'idle' | 'fade' | 'drive' | 'open' | 'close' | 'load' | 'leave' | 'done'

const GROUND = 'bottom-[24%]'
const OPEN_W = 170 // px, the open box photo
const SHUT_W = 110 // px, the closed box drawing
const TRUCK_AT = 0.46 // where the truck stops, as a share of the stage width
export default function DeliveryDeparture({ phase, height, id }: { phase: Phase; height: number; id?: string }) {
  // the first frame is drawn at the starting place; the next one starts the move, so the browser can animate it
  const [armed, setArmed] = useState(false)
  useEffect(() => { const f = requestAnimationFrame(() => requestAnimationFrame(() => setArmed(true))); return () => cancelAnimationFrame(f) }, [])
  const stage = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  // the modal narrows while the film starts, so the width is followed all along
  useLayoutEffect(() => { const el = stage.current; if (!el) return; const read = () => setW(el.offsetWidth); read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect() }, [])
  const rtl = document.documentElement.dir === 'rtl'
  const leaving = phase === 'leave' || phase === 'done'
  const truck = leaving ? { insetInlineStart: '125%', transform: 'scale(1)', transition: 'inset-inline-start 1100ms cubic-bezier(.55,0,.9,.4)' }
    : armed ? { insetInlineStart: `${TRUCK_AT * 100}%`, transform: 'scale(1)', transition: 'inset-inline-start 1600ms cubic-bezier(.2,.7,.2,1), transform 1600ms cubic-bezier(.2,.7,.2,1)' }
    : { insetInlineStart: '-30%', transform: 'scale(.3)' }
  const openBox = phase === 'open'
  const closed = phase === 'close' || phase === 'load'
  const loading = phase === 'load'
  // where the back door of the truck is (distance from the start edge) and how high its floor is above the ground line
  const truckW = Math.min(416, w * 0.48)
  const rear = w * TRUCK_AT + truckW * 0.03
  const sill = Math.max(0, truckW * 0.13 - 6)
  const shutLeft = w * 0.08 + OPEN_W * 0.49 - SHUT_W / 2 // the closed box sits where the open one was
  const travel = rear - 10 - shutLeft // far enough for the whole box to pass the door
  const fade = `linear-gradient(to ${rtl ? 'left' : 'right'}, #000 calc(100% - 70px), transparent)`
  return <div ref={stage} role="status" aria-label="Opening the delivery" className="relative overflow-hidden rounded-2xl transition-[height] duration-500 ease-in-out" style={{ height: phase === 'done' ? 220 : armed ? 320 : height }}>
    {phase !== 'done' && <div aria-hidden="true" className={`absolute inset-x-0 ${GROUND} border-t-2 border-dashed border-black/10`}/>}
    {!leaving && <>
      <img src={`${import.meta.env.BASE_URL}stock-box.jpg`} alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute bottom-[calc(24%-13px)] select-none mix-blend-multiply transition-[opacity,transform] duration-500" style={{ width: OPEN_W, insetInlineStart: '8%', opacity: openBox ? 1 : 0, transform: openBox ? 'translateY(0)' : 'translateY(14px)' }}/>
      {/* the closed box is pushed into the back door; the frame stops at the door, so the box fades out on the side that touches the truck */}
      {w > 0 && closed && <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 overflow-hidden" style={{ insetInlineStart: 0, width: rear, WebkitMaskImage: fade, maskImage: fade, animation: 'erp-fade 400ms ease-out both' }}>
        <BoxArt className="absolute" style={{ width: SHUT_W, insetInlineStart: shutLeft, bottom: 'calc(24% - 10px)', transform: loading ? `translate(${rtl ? -travel : travel}px, -${sill}px)` : 'none', transition: loading ? 'transform 1500ms cubic-bezier(.45,0,.4,1)' : 'none' }}/>
      </div>}
    </>}
    {phase !== 'done' && <TruckArt className={`pointer-events-none absolute ${GROUND} -mb-1.5 h-auto w-[min(26rem,48%)]`} style={{ ...truck, transformOrigin: 'bottom center', zIndex: 1 }}/>}
    {phase === 'done' && <div className="absolute inset-0 grid place-items-center">
      <div className="grid justify-items-center gap-3 text-center" style={{ animation: 'erp-pop 550ms 400ms cubic-bezier(.2,1.4,.4,1) both' }}>
        <span className="grid size-24 place-items-center rounded-full bg-erp-action text-erp-on-action shadow-lg"><Icon name="check" className="size-12"/></span>
        <p className="text-lg font-semibold">Delivery opened</p>{id && <p className="-mt-2 text-sm text-erp-muted">{id}</p>}
      </div>
    </div>}
  </div>
}
