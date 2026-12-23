import { useCallback, useEffect, useRef, useState } from 'react'
import ChatPanel from './ChatPanel'
import Orb, { type Mood } from './Orb'

// The assistant is ONE glass orb that moves around the screen:
//   closed: small, in the bottom-right corner (click it to open the chat)
//   open:   standing alone to the left of the chat box
//   guiding: when it opens a page for you it shrinks, floats to the sidebar, a dark purple box circles the right item
//            (the sidebar scrolls first if the item is out of view), it "clicks" it, then flies back.

const BASE = 104 // the orb is drawn at this size and scaled with CSS (so every move is a smooth transform)
const CORNER = 76
const GUIDE = 46
const FLY_MS = 1000
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

interface Spot { x: number; y: number } // top-left of the small orb while it is guiding

// Arabic: the page is mirrored, so the orb lives bottom-LEFT (the chat box too) and the sidebar is on the right.
const isRtl = () => document.documentElement.dir === 'rtl'

export default function AssistantWidget() {
  const [open, setOpen] = useState(false)
  const [mood, setMood] = useState<Mood>('idle')
  const [, setTick] = useState(0) // re-measure after a resize
  const orbRef = useRef<HTMLDivElement>(null)
  const [guideSpot, setGuideSpot] = useState<Spot | null>(null) // where the orb is while guiding (null = at home)
  const [facing, setFacing] = useState<'left' | 'right' | undefined>()
  const [box, setBox] = useState<DOMRect | null>(null) // the dark purple highlight
  const [click, setClick] = useState(false)
  const guiding = useRef(false)
  const alive = useRef(true)
  // Back to its place (beside the chat / the corner), flying side-on to the right.
  const goHome = useCallback(async () => {
    setFacing(isRtl() ? 'left' : 'right'); setGuideSpot(null)
    await wait(FLY_MS)
    setFacing(undefined)
  }, [])
  const close = useCallback(() => { setOpen(false); setGuideSpot(null) }, [])
  // the page keeps room for the chat box (the footer's page switcher moves left of it)
  useEffect(() => { document.documentElement.dataset.assistant = open ? 'open' : 'closed'; return () => { delete document.documentElement.dataset.assistant } }, [open])

  useEffect(() => {
    alive.current = true
    const onResize = () => setTick((n) => n + 1)
    window.addEventListener('resize', onResize)
    return () => { alive.current = false; window.removeEventListener('resize', onResize) }
  }, [])

  // HOME is placed by CSS (right / bottom), so it is always right whatever the screen, scroll bar or zoom does:
  //   closed: bottom-right corner; open: left of the chat box, level with its top. Same size in both. Not on a phone (there the orb sits in the chat header).
  // While guiding, the orb is moved by a transform from that home spot to the sidebar item, measured fresh each time.
  let transform = `scale(${CORNER / BASE})`
  const el = orbRef.current
  const rtl = isRtl()
  if (guideSpot && el) {
    const cs = getComputedStyle(el)
    const root = document.documentElement
    const homeBottom = root.clientHeight - parseFloat(cs.bottom)
    const tx = isRtl()
      ? guideSpot.x - parseFloat(cs.left) // x of the home box's left edge
      : guideSpot.x + GUIDE - (root.clientWidth - parseFloat(cs.right)) // x of the home box's right edge
    transform = `translate(${tx}px, ${guideSpot.y + GUIDE - homeBottom}px) scale(${GUIDE / BASE})`
  }

  // "Open page" from the assistant: walk to the sidebar item, highlight it, click it. Anything unusual (phone, no sidebar, reduced motion): just open it.
  useEffect(() => {
    const direct = (page: string) => window.dispatchEvent(new CustomEvent('twin-shop:navigate', { detail: page }))
    const findItem = (page: string) => [...document.querySelectorAll<HTMLButtonElement>('nav[aria-label="ERP modules"] button')].find((b) => b.getAttribute('aria-label') === page)

    const onGuide = async (e: Event) => {
      const page = String((e as CustomEvent<string>).detail)
      const nav = document.querySelector('nav[aria-label="ERP modules"]')
      const aside = nav?.closest('aside')
      const item = findItem(page)
      if (guiding.current || !nav || !aside || !item || window.innerWidth < 1024 || item.getClientRects().length === 0 || reduced()) { direct(page); return }
      guiding.current = true
      const orbAt = (r: DOMRect): Spot => ({ x: isRtl() ? aside.getBoundingClientRect().left - GUIDE + 12 : aside.getBoundingClientRect().right - 12, y: r.top + r.height / 2 - GUIDE / 2 })
      try {
        // 1. fly toward the sidebar (side-on, looking left)
        setFacing(isRtl() ? 'right' : 'left')
        setGuideSpot(orbAt(item.getBoundingClientRect()))
        await wait(FLY_MS)
        // 2. the item is above/below what the sidebar shows: scroll it into view, the orb follows
        const n = nav.getBoundingClientRect(), r0 = item.getBoundingClientRect()
        if (r0.top < n.top || r0.bottom > n.bottom) {
          item.scrollIntoView({ block: 'center', behavior: 'smooth' })
          await wait(700)
          setGuideSpot(orbAt(item.getBoundingClientRect()))
          await wait(600)
        }
        // 3. circle it in dark purple
        setFacing(undefined)
        setBox(item.getBoundingClientRect())
        await wait(1000)
        // 4. click it
        setClick(true)
        await wait(350)
        item.click()
        await wait(350)
        // 5. it stays by the page it opened until you ask for something else (see 'twin-shop:answered' below)
        setClick(false); setBox(null)
      } catch {
        setGuideSpot(null)
      } finally {
        setClick(false); setBox(null); setFacing(undefined)
        guiding.current = false
      }
    }
    // An answer that did not open a page (a question about data, small talk...): the orb goes back to its place.
    const onAnswered = (e: Event) => { if (!(e as CustomEvent<{ navigated: boolean }>).detail.navigated && !guiding.current) void goHome() }
    window.addEventListener('twin-shop:guide', onGuide)
    window.addEventListener('twin-shop:answered', onAnswered)
    return () => { window.removeEventListener('twin-shop:guide', onGuide); window.removeEventListener('twin-shop:answered', onAnswered) }
  }, [goHome])

  return (
    <>
      <style>{`
        @keyframes ts-pulse { 0%,100% { box-shadow: 0 0 0 2px rgba(26,26,26,.16), 0 0 8px rgba(26,26,26,.28); } 50% { box-shadow: 0 0 0 4px rgba(26,26,26,.12), 0 0 12px rgba(26,26,26,.38); } }
        @keyframes ts-pop { from { opacity: 0; transform: scale(1.12); } to { opacity: 1; transform: scale(1); } }
        @keyframes ts-click { from { opacity: .7; transform: translate(-50%, -50%) scale(.2); } to { opacity: 0; transform: translate(-50%, -50%) scale(2.4); } }
        @media (prefers-reduced-motion: reduce) { .ts-orb { transition: none !important; } }
      `}</style>

      {/* the orb */}
      <div
        className={'ts-orb print:hidden ' + (open && !guideSpot ? 'max-sm:invisible' : '')}
        role={open ? undefined : 'button'} tabIndex={open ? -1 : 0} aria-label={open ? undefined : 'Open the assistant'}
        onClick={open ? undefined : () => setOpen(true)}
        onKeyDown={open ? undefined : (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true) } }}
        ref={orbRef}
        style={{
          position: 'fixed', width: BASE, height: BASE, zIndex: 40, transformOrigin: rtl ? '0% 100%' : '100% 100%', borderRadius: '50%',
          [rtl ? 'left' : 'right']: open ? 'calc(1rem + 25rem + 0.5rem)' : 16,
          bottom: open ? `calc(1rem + min(38rem, 100dvh - 2rem) - ${CORNER + 4}px)` : 12,
          transform,
          transition: `transform ${FLY_MS}ms cubic-bezier(.45,0,.2,1), ${rtl ? 'left' : 'right'} ${FLY_MS}ms cubic-bezier(.45,0,.2,1), bottom ${FLY_MS}ms cubic-bezier(.45,0,.2,1)`,
          pointerEvents: open || guideSpot ? 'none' : 'auto', cursor: open ? undefined : 'pointer',
        }}
      >
        <Orb mood={mood} size={BASE} facing={facing} />
      </div>

      {/* the dark purple box around the sidebar item, and the click ripple */}
      {box && (
        <div aria-hidden className="pointer-events-none fixed z-40 print:hidden" style={{ left: box.left - 3, top: box.top - 3, width: box.width + 6, height: box.height + 6 }}>
          <div className="absolute inset-0 rounded-xl border-[3px] border-[#1A1A1A]" style={{ animation: 'ts-pop .3s ease-out, ts-pulse 1.1s ease-in-out infinite' }} />
          {click && <span className="absolute top-1/2 left-1/2 size-12 rounded-full bg-[#1A1A1A]/50" style={{ animation: 'ts-click .35s ease-out forwards' }} />}
        </div>
      )}

      {open && <ChatPanel onClose={close} onMood={setMood} />}
    </>
  )
}
