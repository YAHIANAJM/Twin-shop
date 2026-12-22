import { Icon } from './erpUI'
import { cash, type Entry } from './erpData'

/** The four numbers on top of the Products page: how many products, how many in stock, how many out, and what the stock is worth. */
export default function ProductTiles({ products }: { products: Entry[] }) {
  const inStock = products.filter((p) => Number(p.stock) > 0)
  const value = products.reduce((n, p) => n + (Number(p.stock) || 0) * (Number(p.price) || 0), 0)
  const tiles: [string, string, string, string, string, string][] = [
    ['Total products', String(products.length), 'Across your catalog', 'box', 'bg-[#f1f1f1] text-erp-muted', ''],
    ['Products in stock', String(inStock.length), 'At least one unit', 'check', 'bg-[#e6f6ee] text-[#1fa463]', ''],
    ['Out of stock products', String(products.length - inStock.length), 'No available units', 'minus', 'bg-[#fdeceb] text-[#d93a3a]', ''],
    ['Stock value', cash(value), 'Quantity × unit price', 'wallet', 'bg-[#e8f2fd] text-[#2f6fde]', ''],
  ]
  return <section aria-label="Product numbers" className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
    {tiles.map(([label, value, hint, icon, tone]) => <div key={label} className="rounded-xl border border-erp-line bg-white p-4">
      <div className="flex items-start justify-between gap-2"><span className="text-sm font-medium">{label}</span><span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tone}`}><Icon name={icon} className="size-4"/></span></div>
      <p className="mt-2 truncate text-[28px] leading-9 font-semibold tracking-[-0.03em]">{value}</p>
      <p className="text-sm text-erp-muted">{hint}</p>
    </div>)}
  </section>
}
