import { api } from './auth/AuthContext'
import type { Delivery, Entry } from './erpData'

// Deliveries and stock movements come from the real API (database). Delivering a delivery lowers the stock on the server.
export type DeliveryRow = Delivery & { partyName?: string; total?: number }
type Page = { items: DeliveryRow[]; total: number; page: number; pageSize: number; pages: number }
export type DeliveryInput = { client: string; date: string; time: string; discount: number; notes: string; lines: { product: string; qty: number; price: number }[] }
export type StockLevel = { id: string; stock: number }

export const listDeliveries = (p: { page: number; pageSize: number; q: string; status: string; from?: string; to?: string; client?: string; product?: string }) =>
  api<Page>(`/api/deliveries?${new URLSearchParams({ page: String(p.page), pageSize: String(p.pageSize), q: p.q, status: p.status, from: p.from ?? '', to: p.to ?? '', client: p.client ?? '', product: p.product ?? '' })}`)
/** One delivery by its number (a page opened straight from its address may not have it yet): the search finds it by code. */
export const fetchDelivery = (id: string) => listDeliveries({ page: 1, pageSize: 8, q: id, status: '' }).then((r) => r.items.find((d) => d.id === id))
/** The last 120 days, with lines: feeds the dashboard, client profiles and invoice linking. */
export const recentDeliveries = () => api<{ items: DeliveryRow[] }>('/api/deliveries/recent').then((r) => r.items)
export const createDelivery = (input: DeliveryInput) => api<{ row: DeliveryRow }>('/api/deliveries', { method: 'POST', body: JSON.stringify(input) }).then((r) => r.row)
export const updateDelivery = (id: string, input: DeliveryInput & { version: number }) => api<{ row: DeliveryRow }>(`/api/deliveries/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }).then((r) => r.row)
export const deleteDelivery = (id: string) => api<{ ok: boolean }>(`/api/deliveries/${encodeURIComponent(id)}`, { method: 'DELETE' })
export const deliverDelivery = (id: string) => api<{ row: DeliveryRow; stock: StockLevel[] }>(`/api/deliveries/${encodeURIComponent(id)}/deliver`, { method: 'POST' })

export type MovementInput = { product: string; type: string; qty: number; date: string; reference: string; party?: string }
export const listMovements = (product: string) => api<{ items: Entry[] }>(`/api/stock/movements?${new URLSearchParams({ product, limit: '100' })}`).then((r) => r.items)
export const createMovement = (input: MovementInput) => api<{ movement: Entry; stock: StockLevel }>('/api/stock/movements', { method: 'POST', body: JSON.stringify(input) })

/** Merge fresh rows (by id) into the ones already in the store. */
export function mergeDeliveries(current: Delivery[], incoming: DeliveryRow[]): Delivery[] {
  const byId = new Map(current.map((d) => [d.id, d]))
  for (const d of incoming) byId.set(d.id, d)
  return [...byId.values()]
}
