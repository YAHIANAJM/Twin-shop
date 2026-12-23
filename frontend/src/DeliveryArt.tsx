// Two small illustrations for the delivery details: a delivery truck (the delivery) and a carton (the products).
export function TruckArt({ className = '' }: { className?: string }) {
  return <svg viewBox="0 0 180 120" aria-hidden="true" className={className}>
    <ellipse cx="92" cy="106" rx="76" ry="7" fill="#000" opacity=".08"/>
    {/* cargo boxes */}
    <path d="M30 40 52 30 74 40 52 50Z" fill="#F1C98A"/><path d="M30 40 52 50 52 76 30 66Z" fill="#DCA55E"/><path d="M52 50 74 40 74 66 52 76Z" fill="#C98E48"/>
    <path d="M62 24 82 15 102 24 82 33Z" fill="#F1C98A"/><path d="M62 24 82 33 82 54 62 45Z" fill="#DCA55E"/><path d="M82 33 102 24 102 45 82 54Z" fill="#C98E48"/>
    {/* body */}
    <rect x="14" y="58" width="104" height="34" rx="6" fill="#F0613F"/>
    <rect x="14" y="82" width="104" height="10" rx="3" fill="#C94A2B"/>
    <path d="M118 66h22c4 0 7 2 9 6l8 12c1 2 2 4 2 7v3h-41Z" fill="#F0613F"/>
    <path d="M124 70h14c2 0 4 1 5 3l6 9h-25Z" fill="#CFE4F2"/>
    <rect x="156" y="92" width="6" height="5" rx="1.5" fill="#FFD36B"/>
    {/* wheels */}
    <circle cx="44" cy="96" r="13" fill="#262626"/><circle cx="44" cy="96" r="6" fill="#B9BDC2"/>
    <circle cx="136" cy="96" r="13" fill="#262626"/><circle cx="136" cy="96" r="6" fill="#B9BDC2"/>
  </svg>
}

export function BoxArt({ className = '' }: { className?: string }) {
  return <svg viewBox="0 0 120 120" aria-hidden="true" className={className}>
    <ellipse cx="60" cy="110" rx="40" ry="6" fill="#000" opacity=".08"/>
    <path d="M60 18 104 40 60 62 16 40Z" fill="#F4D49B"/>
    <path d="M16 40 60 62 60 108 16 86Z" fill="#DCA55E"/>
    <path d="M60 62 104 40 104 86 60 108Z" fill="#C98E48"/>
    <path d="M77.6 26.8 86.4 31.2 42.4 53.2 33.6 48.8Z" fill="#E7B76B"/>
    <path d="M68 70 92 58 92 74 68 86Z" fill="#fff"/>
    <path d="M72 74 88 66M72 79 84 73" stroke="#4A90D9" strokeWidth="2" strokeLinecap="round"/>
  </svg>
}
