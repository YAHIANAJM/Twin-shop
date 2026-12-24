import { Icon } from './erpUI'

const tones = {
  neutral: 'bg-[#f1f1f1] text-erp-muted',
  green: 'bg-[#e6f6ee] text-[#1fa463]',
  red: 'bg-[#fdeceb] text-[#d93a3a]',
  blue: 'bg-[#e8f2fd] text-[#2f6fde]',
  amber: 'bg-[#fff3dc] text-[#b7791f]',
}
/** label, big value, small hint, icon, colour of the icon box */
export type Kpi = [label: string, value: string | number, hint: string, icon: string, tone: keyof typeof tones]

/** The numbers on top of every page: the same boxes everywhere, each page brings its own figures. */
export default function KpiTiles({ name, tiles }: { name: string; tiles: Kpi[] }) {
  return <section aria-label={`${name} numbers`} className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
    {tiles.map(([label, value, hint, icon, tone]) => <div key={label} className="rounded-xl border border-erp-line bg-white p-4">
      <div className="flex items-start justify-between gap-2"><span className="text-sm font-medium">{label}</span><span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tones[tone]}`}><Icon name={icon} className="size-4"/></span></div>
      <p className="mt-2 truncate text-[28px] leading-9 font-semibold tracking-[-0.03em]">{value}</p>
      <p className="text-sm text-erp-muted">{hint}</p>
    </div>)}
  </section>
}
