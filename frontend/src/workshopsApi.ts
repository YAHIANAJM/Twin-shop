import { api } from './auth/AuthContext'
import type { Entry } from './erpData'

// Workshops come from the real API (database), one page at a time: the work we send to outside workshops and the work we receive from outside.
type Page = { items: Entry[]; total: number; page: number; pageSize: number; pages: number }
export type WorkInput = { direction: 'Sending' | 'Receiving'; work: string; partner: string; workshopNo: string; address: string; qty: number; price: number; paid: number; date: string; status: string; note: string }
export type WorkshopInfo = { code: string; name: string; number: string; address: string; version: number }
export type WorkshopStats = { jobs: number; open: number; done: number; pendingPieces: number; totalValue: number; owe: number; collect: number; sending: number; receiving: number; works: string[] }
export type Summary = { jobs: number; open: number; pieces: number; owe: number; collect: number }

export const listJobs = (p: { page: number; pageSize: number; q: string; status: string; type?: string; workshop?: string; from?: string; to?: string }) =>
  api<Page>(`/api/workshops/jobs?${new URLSearchParams(Object.entries({ page: String(p.page), pageSize: String(p.pageSize), q: p.q, status: p.status, type: p.type ?? '', workshop: p.workshop ?? '', from: p.from ?? '', to: p.to ?? '' }).filter(([, v]) => v !== ''))}`)
export const workshopSummary = () => api<Summary>('/api/workshops/summary')
export const workshopSuggestions = () => api<{ works: string[]; workshops: { id: string; name: string; number: string; address: string }[] }>('/api/workshops/suggestions')
export const fetchWorkshop = (code: string) => api<{ workshop: WorkshopInfo; stats: WorkshopStats }>(`/api/workshops/${encodeURIComponent(code)}`)
export const createJob = (input: WorkInput) => api<{ row: Entry }>('/api/workshops/jobs', { method: 'POST', body: JSON.stringify(input) }).then((r) => r.row)
export const updateJob = (code: string, input: WorkInput & { version: number }) => api<{ row: Entry }>(`/api/workshops/jobs/${encodeURIComponent(code)}`, { method: 'PATCH', body: JSON.stringify(input) }).then((r) => r.row)
/** Soft delete: the row stays in the database marked as deleted. */
export const deleteJob = (code: string) => api<{ ok: boolean }>(`/api/workshops/jobs/${encodeURIComponent(code)}`, { method: 'DELETE' })
export const updateWorkshop = (code: string, input: { name: string; number: string; address: string; version: number }) => api<{ workshop: WorkshopInfo }>(`/api/workshops/${encodeURIComponent(code)}`, { method: 'PATCH', body: JSON.stringify(input) }).then((r) => r.workshop)
/** The work is finished. */
export const markDone = (code: string) => api<{ row: Entry }>(`/api/workshops/jobs/${encodeURIComponent(code)}/done`, { method: 'POST' }).then((r) => r.row)
/** A payment of this work (money we pay a workshop, or money a client pays us). The server refuses more than what is still to pay. */
export type PayPart = { method: string; amount: number; reference: string }
/** Work we receive: `parts` (one or several methods). Work we send out: `amount` and the `proof` file. */
export type PayInput = { date: string; note: string; amount?: number; parts?: PayPart[]; proof?: { name: string; data: string } }
export const addPayment = (code: string, input: PayInput) => api<{ row: Entry }>(`/api/workshops/jobs/${encodeURIComponent(code)}/payments`, { method: 'POST', body: JSON.stringify(input) }).then((r) => r.row)
export type WorkPayment = { id: string; amount: number; date: string; method: string; parts: PayPart[] | null; note: string; proofName: string; hasProof: boolean }
export const listPayments = (code: string) => api<{ items: WorkPayment[] }>(`/api/workshops/jobs/${encodeURIComponent(code)}/payments`).then((r) => r.items)
/** Opens the proof of a payment (PDF or picture) in a new tab. */
export async function openProof(payment: string) {
  const d = await api<{ name: string; data: string }>(`/api/workshops/payments/${encodeURIComponent(payment)}/proof`)
  const blob = await (await fetch(d.data)).blob()
  window.open(URL.createObjectURL(blob), '_blank', 'noopener')
}
