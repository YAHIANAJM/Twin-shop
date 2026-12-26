/** A product picture in a small rounded rectangle, the same everywhere, whatever the picture is (with its own background or none):
 *  the rectangle takes the colour of the surface it stands on, and gets a thin border that contrasts with that surface
 *  (white on the grey cards, grey on white). The picture is always shown whole. */
export function ProductPicture({ src, on = 'white', className = '' }: { src: string; on?: 'grey' | 'white'; className?: string }) {
  // on a grey card: the same white picture box as the stock cards, the light background of a picture melts into the white
  if (on === 'grey') return <span className={`block shrink-0 overflow-hidden rounded-xl bg-white p-1 ${className}`}><img src={src} alt="" draggable={false} className="size-full rounded-lg object-contain brightness-[1.08] mix-blend-multiply"/></span>
  return <span className={`block shrink-0 overflow-hidden rounded-xl border-[1.5px] border-[#d4d4d4] bg-white ${className}`}><img src={src} alt="" draggable={false} className="size-full object-contain"/></span>
}
