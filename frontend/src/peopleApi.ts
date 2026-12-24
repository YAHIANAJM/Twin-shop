import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './auth/AuthContext'
import type { Entry } from './erpData'

// Clients, Suppliers and Employees come from the real API (database), one page at a time. `id` is the code (CL-001, SUP-001, EMP-001), the same id the other pages use.
export type PersonKind = 'clients' | 'suppliers' | 'employees' | 'products'
export type PersonRow = Entry & { id: string; name: string; status: string; avatarSeed?: string | null; avatarImage?: string | null; version?: number }
type Page = { items: PersonRow[]; total: number; page: number; pageSize: number; pages: number }

// the colours of a product arrive as a list: inside the row they travel as JSON text (variantList)
const withVariants = (r: PersonRow): PersonRow => { const { variants, ...rest } = r as PersonRow & { variants?: unknown }; return Array.isArray(variants) ? { ...rest, variantList: variants.length ? JSON.stringify(variants) : '' } as PersonRow : r }
// a colour picked with the colour wheel is named by its code (#BBB4A2): the name of the product never shows that code
const tidy = (rows: PersonRow[]): PersonRow[] => rows.map((r): PersonRow => withVariants(r)).map((r): PersonRow => typeof r.name === 'string' && /\s·\s#[0-9a-f]{3,8}$/i.test(r.name) ? ({ ...r, name: r.name.replace(/\s·\s#[0-9a-f]{3,8}$/i, '') } as PersonRow) : r)
/** The extra filters (phone: yes, colour: Red, from: 2026-01-01 ...) go to the server as they are; empty ones are left out. */
export const filterParams = (extra: Record<string, string> = {}) => Object.entries(extra).filter(([, v]) => v !== '')
export const listPeople = (kind: PersonKind, p: { page: number; pageSize: number; q: string; status: string; filters?: Record<string, string> }) =>
  api<Page>(`/api/${kind}?${new URLSearchParams({ page: String(p.page), pageSize: String(p.pageSize), q: p.q, status: p.status, ...Object.fromEntries(filterParams(p.filters)) })}`).then((r) => ({ ...r, items: tidy(r.items) }))
export const lookupPeople = (kind: PersonKind) => api<{ items: PersonRow[] }>(`/api/${kind}/lookup`).then((r) => tidy(r.items))
export type SupplierPurchase = { id: string; date: string; material: string; qty: number; unit: string; unitPrice: number; total: number; paid: number; status: string }
/** What we bought from one supplier (material purchases). */
export const supplierPurchases = (code: string) => api<{ items: SupplierPurchase[] }>(`/api/suppliers/${encodeURIComponent(code)}/purchases`).then((r) => r.items)
export const fetchPerson = (kind: PersonKind, id: string) => listPeople(kind, { page: 1, pageSize: 1, q: id, status: '', filters: { flat: '1' } }).then((r) => r.items.find((c) => c.id === id))
/** One product in several colours: every colour is its own row with its own price, stock and minimum; all saved together. */
export const createProducts = (input: Record<string, unknown>) => api<{ rows: PersonRow[] }>('/api/products/batch', { method: 'POST', body: JSON.stringify(input) }).then((r) => r.rows)
export const createPerson = (kind: PersonKind, input: Record<string, unknown>) => api<{ row: PersonRow }>(`/api/${kind}`, { method: 'POST', body: JSON.stringify(input) }).then((r) => r.row)
/** Soft delete: the row stays in the database marked as deleted and leaves every list. */
export const deletePerson = (kind: PersonKind, id: string) => api<{ ok: boolean }>(`/api/${kind}/${encodeURIComponent(id)}`, { method: 'DELETE' })
export const updatePerson = (kind: PersonKind, id: string, input: Record<string, unknown>) => api<{ row: PersonRow }>(`/api/${kind}/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }).then((r) => r.row)

/** A product is assigned to exactly these suppliers (an empty list = none). */
export const assignSuppliers = (productId: string, suppliers: string[]) => api<{ row: PersonRow }>(`/api/products/${encodeURIComponent(productId)}/suppliers`, { method: 'PUT', body: JSON.stringify({ suppliers }) }).then((r) => r.row)

/** Full rows (with a version) win over the short rows of the lookup. */
export function mergeRows(current: Entry[], incoming: PersonRow[]): Entry[] {
  const byId = new Map(current.map((c) => [c.id, c]))
  for (const c of incoming) if (c.version != null || !byId.has(c.id)) byId.set(c.id, c)
  return [...byId.values()]
}

/** Grey skeleton boxes show only while the first data is really on its way: no artificial minimum time any more. */
const MIN_SKELETON_MS = 0
type PageOf<T> = { items: T[]; total: number; page: number; pageSize: number; pages: number }

/** One list page: current page, search and status filter. Search is sent to the server after a short pause. `extra` (a string that changes when other filters change, e.g. a date range) refetches. */
export function usePaged<T>(fetchPage: (p: { page: number; pageSize: number; q: string; status: string }) => Promise<PageOf<T>>, enabled: boolean, onLoaded: (rows: T[]) => void, extra = '') {
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(8)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [data, setData] = useState<PageOf<T>>({ items: [], total: 0, page: 1, pageSize: 8, pages: 1 })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const [loadedOnce, setLoadedOnce] = useState(false)
  const [ready, setReady] = useState(false)
  const openedAt = useRef(0)
  const timer = useRef<number>(undefined)
  const lastQ = useRef('')
  const loaded = useRef(onLoaded)
  loaded.current = onLoaded
  const fetcher = useRef(fetchPage)
  fetcher.current = fetchPage

  useEffect(() => {
    if (!enabled) return
    let stale = false
    const run = () => {
      setLoading(true)
      fetcher.current({ page, pageSize: size, q, status })
        .then((d) => { if (stale) return; setData(d); setError(''); if (d.page !== page) setPage(d.page); loaded.current(d.items); setLoadedOnce(true) })
        .catch((e: Error) => { if (!stale) { setError(e.message); setLoadedOnce(true) } })
        .finally(() => { if (!stale) setLoading(false) })
    }
    const typing = q !== lastQ.current // typing: wait a moment; paging / filter: go now
    lastQ.current = q
    timer.current = window.setTimeout(run, typing ? 250 : 0)
    return () => { stale = true; window.clearTimeout(timer.current) }
  }, [enabled, page, size, q, status, tick, extra])

  // the page was just opened: boxes stand in for the data until it has arrived and the minimum time has passed
  useEffect(() => { if (enabled) openedAt.current = Date.now(); else { setLoadedOnce(false); setReady(false) } }, [enabled])
  useEffect(() => {
    if (!enabled || !loadedOnce) return
    const t = window.setTimeout(() => setReady(true), Math.max(0, MIN_SKELETON_MS - (Date.now() - openedAt.current)))
    return () => window.clearTimeout(t)
  }, [enabled, loadedOnce])

  return {
    ...data, loading, error, size, q, status, skeleton: enabled && !ready,
    reload: useCallback(() => setTick((n) => n + 1), []),
    onPage: setPage,
    onSize: (n: number) => { setSize(n); setPage(1) },
    onQuery: (v: string) => { setQ(v.trim()); setPage(1) },
    onFilter: (v: string) => { setStatus(v); setPage(1) },
  }
}

export const usePeopleList = (kind: PersonKind, enabled: boolean, onLoaded: (rows: PersonRow[]) => void, filters: Record<string, string> = {}) => usePaged<PersonRow>((p) => listPeople(kind, { ...p, filters }), enabled, onLoaded, `${kind}|${JSON.stringify(filterParams(filters))}`)
/** What exists in the database (the choices of the Position / Colour / Category / Unit filters). */
export const employeeFacets = () => api<{ positions: string[] }>('/api/employees/facets')
export const productFacets = () => api<{ colors: string[]; categories: string[]; units: string[] }>('/api/products/facets')
