import { api } from './auth/AuthContext'
import type { Entry } from './erpData'

// Materials (what we buy from suppliers) and their purchases: the real API / database.
export type MaterialRow = Entry & { id: string; name: string; unit: string; stock: number; unitCost: number; value: number; supplier: string; lastPurchase: string; image?: string }
export type Purchase = { id: string; date: string; supplier: string; qty: number; unit: string; unitPrice: number; total: number; hasQuote: boolean; quoteName: string; notes: string; paid: number; status: string; docs?: number }
export type PurchaseInput = { material: string; unit: string; supplier?: string; qty: number; unitPrice: number; date: string; notes: string; paid?: number; image?: string; quoteName?: string; quoteData?: string }
type Page = { items: MaterialRow[]; total: number; page: number; pageSize: number; pages: number }

export const listMaterials = (p: { page: number; pageSize: number; q: string; filters?: Record<string, string> }) => api<Page>(`/api/materials?${new URLSearchParams({ page: String(p.page), pageSize: String(p.pageSize), q: p.q, ...Object.fromEntries(Object.entries(p.filters ?? {}).filter(([, v]) => v !== '')) })}`)
export type MaterialsSummary = { count: number; value: number; empty: number; purchases: number }
/** The big numbers of the Stock Overview (all materials, not only the page on screen). */
export const materialsSummary = () => api<MaterialsSummary>('/api/materials/summary')
export const lookupMaterials = () => api<{ items: { id: string; name: string; unit: string }[] }>('/api/materials/lookup').then((r) => r.items)
export const listPurchases = (code: string) => api<{ items: Purchase[] }>(`/api/materials/${encodeURIComponent(code)}/purchases`).then((r) => r.items)
export type PurchaseLine = { id: string; materialId: string; material: string; date: string; supplier: string; qty: number; unit: string; unitPrice: number; total: number; paid: number; status: string }
/** The latest purchases of every material, for the Expenses page. */
export const listAllPurchases = () => api<{ items: PurchaseLine[] }>('/api/materials/purchases').then((r) => r.items)
export const deleteMaterial = (code: string) => api<{ ok: boolean }>(`/api/materials/${encodeURIComponent(code)}`, { method: 'DELETE' })
export const deletePurchase = (code: string) => api<{ ok: boolean }>(`/api/materials/purchases/${encodeURIComponent(code)}`, { method: 'DELETE' })
/** One more payment to the supplier on a purchase. */
export const payPurchase = (code: string, amount: number) => api<{ ok: boolean; paid: number }>(`/api/materials/purchases/${encodeURIComponent(code)}/pay`, { method: 'POST', body: JSON.stringify({ amount }) })
export const getQuote = (code: string) => api<{ name: string; data: string }>(`/api/materials/purchases/${encodeURIComponent(code)}/quote`)
export const createPurchase = (input: PurchaseInput) => api<{ purchase: { id: string; material: string } }>('/api/materials/purchases', { method: 'POST', body: JSON.stringify(input) }).then((r) => r.purchase)

/** The papers kept with a purchase: delivery notes (BL), quotes (devis), invoices (facture) or other. */
export type DocKind = 'BL' | 'Devis' | 'Facture' | 'Other'
export type PurchaseDoc = { id: string; kind: DocKind; name: string; mime: string; size: number; date: string }
export const listDocuments = (purchase: string) => api<{ items: PurchaseDoc[] }>(`/api/materials/purchases/${encodeURIComponent(purchase)}/documents`).then((r) => r.items)
export const addDocument = (purchase: string, input: { kind: DocKind; name: string; data: string }) => api<{ document: PurchaseDoc }>(`/api/materials/purchases/${encodeURIComponent(purchase)}/documents`, { method: 'POST', body: JSON.stringify(input) }).then((r) => r.document)
/** Opens a paper in a new tab (the old quote of a purchase has the id "quote"). */
export async function openDocument(purchase: string, id: string) {
  if (id === 'quote') return openQuote(purchase)
  const d = await api<{ name: string; data: string }>(`/api/materials/documents/${encodeURIComponent(id)}`)
  const blob = await (await fetch(d.data)).blob()
  window.open(URL.createObjectURL(blob), '_blank', 'noopener')
}

/** Reads a file as a data URL (what the server stores for the supplier's quote). */
export const readAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.onerror = () => reject(new Error('The file could not be read.'))
  reader.readAsDataURL(file)
})

/** Opens a stored quote in a new tab. */
export async function openQuote(code: string) {
  const q = await getQuote(code)
  const blob = await (await fetch(q.data)).blob()
  window.open(URL.createObjectURL(blob), '_blank', 'noopener')
}
