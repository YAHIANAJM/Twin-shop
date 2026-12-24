// Two small illustrations for the delivery details: a delivery truck (the delivery) and a carton (the products).
/** The delivery truck (a real picture). Its white background disappears with code (multiply), so it takes the colour of whatever it stands on.
 *  The picture looks left; it is turned to the right in English (the truck drives towards the end of the line) and stays as it is in Arabic. */
export function TruckArt({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <img src={`${import.meta.env.BASE_URL}truck-car.jpg`} alt="" aria-hidden="true" draggable={false} className={`${className} select-none object-contain mix-blend-multiply -scale-x-100 rtl:scale-x-100`} style={style}/>
}

export function BoxArt({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <svg viewBox="0 0 120 120" aria-hidden="true" className={className} style={style}>
    <ellipse cx="60" cy="110" rx="40" ry="6" fill="#000" opacity=".08"/>
    <path d="M60 18 104 40 60 62 16 40Z" fill="#F4D49B"/>
    <path d="M16 40 60 62 60 108 16 86Z" fill="#DCA55E"/>
    <path d="M60 62 104 40 104 86 60 108Z" fill="#C98E48"/>
    <path d="M77.6 26.8 86.4 31.2 42.4 53.2 33.6 48.8Z" fill="#E7B76B"/>
    <path d="M68 70 92 58 92 74 68 86Z" fill="#fff"/>
    <path d="M72 74 88 66M72 79 84 73" stroke="#4A90D9" strokeWidth="2" strokeLinecap="round"/>
  </svg>
}
