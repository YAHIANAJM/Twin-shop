import KpiTiles from './KpiTiles'
import { cash, type Entry } from './erpData'

/** The four numbers on top of the Products page: how many products, how many in stock, how many out, and what the stock is worth. */
export default function ProductTiles({ products }: { products: Entry[] }) {
  const inStock = products.filter((p) => Number(p.stock) > 0)
  const value = products.reduce((n, p) => n + (Number(p.stock) || 0) * (Number(p.price) || 0), 0)
  return <KpiTiles name="Product" tiles={[
    ['Total products', String(products.length), 'Across your catalog', 'box', 'neutral'],
    ['Products in stock', String(inStock.length), 'At least one unit', 'check', 'green'],
    ['Out of stock products', String(products.length - inStock.length), 'No available units', 'minus', 'red'],
    ['Stock value', cash(value), 'Quantity × unit price', 'wallet', 'blue'],
  ]}/>
}
