import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { api, ApiError } from './auth/AuthContext'
import type { Store } from './erpData'

// Invoices, payments, expenses, attendance, payroll, categories and the activity log are saved on the server (one record each).
// The page keeps working on its in-memory copy; every change is sent to the server a moment later, and the server copy is read back
// when the page opens, when the tab gets focus again and every 30 seconds (so the Director and the Assistants see each other's work).
export const SYNCED = ['invoices', 'payments', 'expenses', 'attendance', 'payroll', 'advances', 'categories', 'logs'] as const
type Kind = (typeof SYNCED)[number]
type Rec = { id: string; [key: string]: unknown }
const FILE_FIELDS = ['attachment', 'fileUrl']
const MAX_FILE = 2_200_000 // bytes: one attached picture or PDF
const TYPES = /^data:(image\/(png|jpeg|webp|gif)|application\/pdf);base64,/

const same = (r: unknown) => JSON.stringify(r)
const empty = (): Record<Kind, Map<string, string>> => ({ invoices: new Map(), payments: new Map(), expenses: new Map(), attendance: new Map(), payroll: new Map(), advances: new Map(), categories: new Map(), logs: new Map() })

/** Opens a file saved on the server (its marker looks like erp-file:invoices:INV-001:attachment) in a new tab. */
export async function openSavedFile(marker: string) {
  const [, kind, id, field] = marker.split(':')
  const tab = window.open('', '_blank') // opened first so the browser's pop-up blocker lets it through
  try {
    const { dataUrl } = await api<{ dataUrl: string }>(`/api/erp/files/${kind}/${encodeURIComponent(id)}/${field}`)
    const blob = await (await fetch(dataUrl)).blob()
    const url = URL.createObjectURL(blob)
    if (tab) tab.location.href = url; else window.open(url, '_blank')
    window.setTimeout(() => URL.revokeObjectURL(url), 120_000)
  } catch { tab?.close(); throw new Error('Could not open the file.') }
}

async function toDataUrl(blobUrl: string): Promise<string | null> {
  try {
    const blob = await (await fetch(blobUrl)).blob()
    if (blob.size > MAX_FILE) return null
    const url = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(blob) })
    return TYPES.test(url) ? url : null
  } catch { return null }
}

export function useErpSync(store: Store, setStore: Dispatch<SetStateAction<Store>>, tell: (text: string) => void) {
  const saved = useRef(empty()) // what the server holds, per kind: id -> JSON of the record
  const loaded = useRef(new Set<Kind>()) // the kinds this person may read (and so may save)
  const latest = useRef(store)
  latest.current = store
  const busy = useRef(false)
  const timer = useRef(0)
  const lastWarning = useRef(0)
  const parked = useRef(new Set<string>()) // records the server refused for good (not a connection problem): not sent again until they change
  const warn = (text: string) => { if (Date.now() - lastWarning.current > 8000) { lastWarning.current = Date.now(); tell(text) } }

  const pending = () => {
    const upserts: { kind: Kind; rec: Rec; isNew: boolean }[] = []
    const deletes: { kind: Kind; id: string }[] = []
    for (const kind of loaded.current) {
      const have = saved.current[kind]
      const rows = (latest.current[kind] ?? []) as Rec[]
      const ids = new Set<string>()
      for (const rec of rows) {
        ids.add(rec.id)
        const before = have.get(rec.id)
        if (parked.current.has(`${kind}:${rec.id}:${same(rec)}`)) continue
        if (before === undefined) upserts.push({ kind, rec, isNew: true })
        else if (before !== same(rec)) upserts.push({ kind, rec, isNew: false })
      }
      for (const id of have.keys()) if (!ids.has(id)) deletes.push({ kind, id })
    }
    return { upserts, deletes }
  }

  async function load() {
    if (busy.current) return
    const p = pending()
    if (p.upserts.length || p.deletes.length) return // never overwrite what has not been saved yet
    const before = SYNCED.map((k) => latest.current[k])
    try {
      const { records } = await api<{ records: Record<string, Rec[]> }>('/api/erp/records')
      // something was added or changed while the answer travelled: keep it, read again a little later
      const q = pending()
      if (busy.current || q.upserts.length || q.deletes.length || SYNCED.some((k, i) => latest.current[k] !== before[i])) { window.setTimeout(() => void load(), 2500); return }
      setStore((s) => {
        const next = { ...s } as Store
        for (const kind of SYNCED) {
          const rows = records[kind]
          if (!rows) continue
          saved.current[kind] = new Map(rows.map((r) => [r.id, same(r)]))
          loaded.current.add(kind)
          ;(next as unknown as Record<string, unknown>)[kind] = rows
        }
        return next
      })
    } catch { /* the pages keep what they have; the next try is soon */ }
  }

  async function flush() {
    if (busy.current) return
    const all = pending()
    if (!all.upserts.length && !all.deletes.length) return
    // small batches: one request never carries more than a few files
    const p = { upserts: all.upserts.slice(0, 25), deletes: all.deletes.slice(0, 100) }
    busy.current = true
    try {
      const sent = await Promise.all(p.upserts.map(async ({ kind, rec, isNew }) => {
        const files: Record<string, string> = {}
        for (const f of FILE_FIELDS) {
          const v = rec[f]
          if (typeof v === 'string' && v.startsWith('blob:')) {
            const url = await toDataUrl(v)
            if (url) files[f] = url; else warn('The attached file is too big or not a picture / PDF (2 MB max). The record was saved without it.')
          }
        }
        return { kind, id: rec.id, isNew, data: rec, files }
      }))
      const res = await api<{ conflicts: { kind: Kind; id: string }[] }>('/api/erp/sync', { method: 'POST', body: JSON.stringify({ upserts: sent, deletes: p.deletes }) })
      for (const u of p.upserts) saved.current[u.kind].set(u.rec.id, same(u.rec))
      for (const d of p.deletes) saved.current[d.kind].delete(d.id)
      if (res.conflicts.length) {
        // somebody else saved a record with the same number a moment earlier: show what the server holds
        for (const c of res.conflicts) saved.current[c.kind].delete(c.id)
        warn(`Someone else saved at the same time (${res.conflicts.map((c) => c.id).join(', ')}). Your last entry was not saved, please add it again.`)
        setStore((s) => { const n = { ...s } as unknown as Record<string, Rec[]>; for (const c of res.conflicts) n[c.kind] = (n[c.kind] ?? []).filter((r) => r.id !== c.id); return n as unknown as Store })
      }
      busy.current = false
      if (res.conflicts.length) void load(); else void flush()
    } catch (e) {
      busy.current = false
      if (e instanceof ApiError && [400, 403, 413].includes(e.status)) {
        // the server will never accept this batch: park it so the rest keeps saving
        for (const u of p.upserts) parked.current.add(`${u.kind}:${u.rec.id}:${same(u.rec)}`)
        warn(e.status === 403 ? 'You are not allowed to save this.' : 'The server refused to save one of the last entries (too big or not valid).')
        if (p.deletes.length) for (const d of p.deletes) saved.current[d.kind].delete(d.id)
        void flush(); return
      }
      warn('Could not save to the server. Check the connection: it will try again.')
      window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void flush(), 6000)
    }
  }

  // read what the server holds: now, when the tab gets focus, and every 30 s
  useEffect(() => {
    void load()
    const again = () => { if (document.visibilityState === 'visible') void load() }
    const every = window.setInterval(again, 30_000)
    document.addEventListener('visibilitychange', again)
    return () => { window.clearInterval(every); document.removeEventListener('visibilitychange', again) }
  }, [])

  // send every change half a second after the last one
  useEffect(() => {
    if (!loaded.current.size) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void flush(), 500)
    return () => window.clearTimeout(timer.current)
  }, [store])

  // closing the tab with something unsaved: ask first
  useEffect(() => {
    const warnClose = (e: BeforeUnloadEvent) => { const p = pending(); if (p.upserts.length || p.deletes.length || busy.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', warnClose); return () => window.removeEventListener('beforeunload', warnClose)
  }, [])
}
