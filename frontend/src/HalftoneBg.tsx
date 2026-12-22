const dots = { backgroundImage: 'radial-gradient(circle at center, rgba(8,16,12,.42) 0 2.1px, transparent 2.7px)', backgroundSize: '9px 9px' }

/** The green halftone picture of the login page. The colour picture is smooth and the dot grid is drawn by the browser, so the dots stay sharp at any size.
 *  `tile`: for a wide, low box (the dashboard banner) the picture keeps its normal login size, the next copy is mirrored beside it, and the box simply hides what sticks out.
 *  `top` is how far down the tall picture the visible band starts. */
export default function HalftoneBg({ tile = false, top = 0 }: { tile?: boolean; top?: number }) {
  const src = `${import.meta.env.BASE_URL}login-bg.jpg`
  return <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
    {tile
      ? <div className="flex" style={{ marginTop: -top }}>{[0, 1, 2].map((i) => <img key={i} src={src} alt="" className="h-auto w-[736px] max-w-none shrink-0" style={{ transform: i % 2 ? 'scaleX(-1)' : undefined }}/>)}</div>
      : <img src={src} alt="" className="size-full object-cover"/>}
    <div className="absolute inset-0" style={dots}/>
  </div>
}
