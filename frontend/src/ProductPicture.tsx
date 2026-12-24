/** A product picture in a small rounded rectangle, the same everywhere, whatever the picture is (with its own background or none):
 *  the rectangle takes the colour of the surface it stands on, and gets a thin border that contrasts with that surface
 *  (white on the grey cards, grey on white). The picture is always shown whole. */
export function ProductPicture({ src, on = 'white', className = '' }: { src: string; on?: 'grey' | 'white'; className?: string }) {
  return <span className={`block shrink-0 overflow-hidden rounded-xl border-[1.5px] ${on === 'grey' ? 'border-white bg-[#f2f1ef]' : 'border-[#d4d4d4] bg-white'} ${className}`}><img src={src} alt="" draggable={false} className="size-full object-contain"/></span>
}
