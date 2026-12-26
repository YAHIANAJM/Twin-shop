/** A black-and-white drawing for each kind of material: what a material shows when no picture was uploaded for it. */
export type Kind = 'roll' | 'spool' | 'button' | 'zipper' | 'tag' | 'ribbon' | 'box'
const kinds: [Kind, RegExp][] = [
  ['spool', /thread|yarn|\bfil\b|fils|spool|bobine/i],
  ['button', /button|bouton/i],
  ['zipper', /zip|fermeture|glissi/i],
  ['tag', /label|tag|etiquet|étiquet/i],
  ['ribbon', /elastic|élastique|ribbon|ruban|band|lace|dentelle|cord/i],
  ['roll', /fabric|cloth|cotton|denim|linen|silk|wool|satin|velvet|polyester|leather|jean|tissu|coton|lin\b|soie|laine|cuir|tulle|jersey|viscose|nylon|lycra/i],
]
export const kindOf = (name: string): Kind => kinds.find(([, re]) => re.test(name))?.[0] ?? 'box'

/** Simple line drawings (black outline, light grey fill): one per kind of material. */
export function MaterialArt({ kind, className = '' }: { kind: Kind; className?: string }) {
  const line = { stroke: '#1c1c1a', strokeWidth: 2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
  return <svg viewBox="0 0 96 96" fill="none" aria-hidden="true" className={className} {...line}>
    {kind === 'roll' && <><path d="M26 24h46v50H26z" fill="#e4e3df" /><ellipse cx="26" cy="49" rx="13" ry="25" fill="#f7f6f3" /><ellipse cx="26" cy="49" rx="4.5" ry="9" fill="#bdbbb5" /><path d="M72 24v50l10 8V32z" fill="#cfcec9" /><path d="M36 36h24M36 49h24M36 62h24" strokeWidth="1.4" opacity=".5" /></>}
    {kind === 'spool' && <><rect x="22" y="14" width="52" height="10" rx="3" fill="#f7f6f3" /><rect x="22" y="72" width="52" height="10" rx="3" fill="#f7f6f3" /><path d="M30 24h36v48H30z" fill="#d9d8d3" /><path d="M30 33h36M30 42h36M30 51h36M30 60h36" strokeWidth="1.4" opacity=".55" /><path d="M66 56c10 2 14 8 14 16" /></>}
    {kind === 'button' && <><circle cx="48" cy="48" r="30" fill="#f7f6f3" /><circle cx="48" cy="48" r="20" fill="#e4e3df" /><circle cx="40" cy="41" r="3.2" fill="#1c1c1a" /><circle cx="56" cy="41" r="3.2" fill="#1c1c1a" /><circle cx="40" cy="55" r="3.2" fill="#1c1c1a" /><circle cx="56" cy="55" r="3.2" fill="#1c1c1a" /></>}
    {kind === 'zipper' && <><path d="M30 10h36v14H30z" fill="#e4e3df" /><path d="M48 24v62" /><path d="M36 34h24M36 44h24M36 54h24M36 64h24M36 74h24" strokeWidth="2.6" /><rect x="39" y="22" width="18" height="22" rx="5" fill="#f7f6f3" /><circle cx="48" cy="38" r="3" fill="#1c1c1a" /></>}
    {kind === 'tag' && <><path d="M18 40 44 14h34v34L52 74 18 40z" fill="#f7f6f3" transform="translate(0 4)" /><circle cx="62" cy="30" r="5" fill="#e4e3df" /><path d="M32 52l18 18M40 44l18 18" strokeWidth="1.4" opacity=".5" /></>}
    {kind === 'ribbon' && <><path d="M12 36c14-10 22 10 36 0s22 10 36 0v22c-14 10-22-10-36 0s-22-10-36 0z" fill="#e4e3df" /><path d="M12 47c14-10 22 10 36 0s22 10 36 0" strokeWidth="1.4" opacity=".5" /></>}
    {kind === 'box' && <><path d="M14 34 48 20l34 14v36L48 84 14 70z" fill="#e4e3df" /><path d="M14 34l34 14 34-14M48 48v36" /><path d="M31 27l34 14v11" strokeWidth="1.4" opacity=".6" /></>}
  </svg>
}

