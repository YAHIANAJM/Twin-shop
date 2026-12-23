import { api } from './auth/AuthContext'

// Low-stock alerts (a product whose stock reached its minimum). read = true: "mark as read"; false: "later" (shown again at the next login).
export type StockAlert = { id: string; name: string; color?: string | null; sku: string; stock: number; minimum: number; read: boolean }
export const listStockAlerts = () => api<{ items: StockAlert[] }>('/api/alerts/stock').then((r) => r.items)
export const markStockRead = (products: string[]) => api<{ ok: boolean }>('/api/alerts/stock/read', { method: 'POST', body: JSON.stringify({ products }) })
