import { useEffect, useRef, useState, type ReactNode } from 'react'
import { amount, cash, day, linked, nameOf, next, none, noteLeft, noteShare, offset, paid, payerOf, pretty, remaining, roles, round, seed, status, stock, weekStart, type Entry, type Key, type Store } from './erpData'
import type { ServerPaging, TableFilter } from './erpUI'
import { Dashboard, RangePicker, useRange } from './erpDashboard'
import FinancialReports, { buildReport, reportChoices, type ReportKind } from './FinancialReports'
import Editor, { type EditState } from './erpEditor'
import DeliveryWizard from './DeliveryWizard'
import { materialColumns, modules, navigation, pageForPath, pagePaths, rowsFor } from './erpModules'
import { useLocation, useNavigate } from 'react-router-dom'
import Logo from './Logo'
import UserMenu from './UserMenu'
import { useAuth } from './auth/AuthContext'
import { LanguageSwitch } from './i18n/LangContext'
import { locale } from './i18n/translate'
import ChangePassword from './auth/ChangePassword'
import UsersAdmin from './UsersAdmin'
import KpiTiles, { type Kpi } from './KpiTiles'
import ProductTiles from './ProductTiles'
import DeliveryCards from './DeliveryCards'
import InvoiceCards from './InvoiceCards'
import InvoicePage from './InvoicePage'
import PartyPage from './PartyPage'
import DeliveryPage from './DeliveryPage'
import StockCards, { MaterialCards, StockOverview } from './StockCards'
import { WorkshopCards, WorkshopModal, WorkshopOverview, WorkshopPayModal, WorkshopPaymentsModal } from './Workshops'
import WorkshopPage from './WorkshopPage'
import { deleteJob, listJobs, markDone, workshopSummary, type Summary as WorkSummary } from './workshopsApi'
import RefillStock from './RefillStock'
import PeopleCards, { type PeopleKind } from './PeopleCards'
import PeopleModal from './PeopleModal'
import AdvanceModal from './AdvanceModal'
import PaymentReceipt from './PaymentReceipt'
import InvoiceSheet, { sheetOfBill } from './InvoicePreview'
import { personPicture } from './avatar'
import { createMovement, deleteDelivery, deliverDelivery, fetchDelivery, listDeliveries, listMovements, mergeDeliveries, recentDeliveries, type DeliveryRow } from './deliveriesApi'
import { deletePerson, employeeFacets, fetchPerson, productFacets, lookupPeople, mergeRows, supplierPurchases, usePaged, usePeopleList, type PersonKind, type PersonRow, type SupplierPurchase } from './peopleApi'
import { ExportMenu, InvoiceMenu, PageHeader, QuickMenu, dark } from './erpToolbar'
import Toast, { toast } from './erpToast'
import { PurchaseModal, PurchasePayment, PurchasesModal } from './MaterialPurchase'
import { deleteMaterial, listAllPurchases, listMaterials, materialsSummary, type MaterialRow, type MaterialsSummary, type PurchaseLine } from './materialsApi'
import { BoxArt, TruckArt } from './DeliveryArt'
import { openSavedFile, useErpSync } from './erpSync'
import { listStockAlerts, markStockRead, type StockAlert } from './alertsApi'
import { Badge, Drawer, Icon, Initials, Modal, Pager, Table, button, card, control, download, flat, primary } from './erpUI'
import { ProductPicture } from './ProductPicture'

const everyPage = navigation.flatMap((group) => group.items)
const sectionFor = (page: string) => navigation.find((g) => g.items.some(([name]) => name === page))?.label ?? 'Overview'
const keyFor = (page: string) => everyPage.find(([name]) => page === name)?.[2] as Key | undefined
// What the activity log keeps of an action: every field of the record that was written (empty ones too), as short text.
const HIDDEN_FIELDS = new Set(['avatarImage', 'avatarSeed', 'version', 'createdAt', 'file', 'quoteData'])
const flatText = (v: unknown): string => v == null ? '' : typeof v === 'string' ? (v.startsWith('data:') ? 'File' : v.slice(0, 300)) : Array.isArray(v) ? v.map(flatText).join(' ; ') : typeof v === 'object' ? Object.entries(v as Record<string, unknown>).filter(([k]) => !HIDDEN_FIELDS.has(k)).map(([k, x]) => `${k} ${flatText(x)}`).join(', ') : String(v)
const describe = (rec: object): Record<string, string> => Object.fromEntries(Object.entries(rec).filter(([k]) => !HIDDEN_FIELDS.has(k)).slice(0, 40).map(([k, v]) => [k, flatText(v)]))
const RECORD_KINDS = ['clients', 'suppliers', 'products', 'deliveries', 'invoices', 'payments', 'movements', 'expenses', 'employees', 'attendance', 'categories', 'payroll', 'advances'] as const
function whatChanged(before: Store, after: Store): string {
  const changed: object[] = [], removed: string[] = []
  for (const k of RECORD_KINDS) {
    const was = new Map((before[k] as { id: string }[]).map((r) => [r.id, r]))
    const now = new Set((after[k] as { id: string }[]).map((r) => r.id))
    for (const r of after[k] as { id: string }[]) if (was.get(r.id) !== r) changed.push(r)
    for (const id of was.keys()) if (!now.has(id)) removed.push(id)
  }
  const out: Record<string, string> = changed.length === 1 ? describe(changed[0]) : changed.length > 1 ? { Records: `${changed.length} records`, IDs: changed.slice(0, 12).map((r) => (r as { id: string }).id).join(', ') } : {}
  if (removed.length) out.Removed = removed.slice(0, 12).join(', ')
  return JSON.stringify(out)
}
const finance = ['Invoices','Payments','Expenses','Financial Reports']
const workforce = ['Employees','Attendance','Weekly Payroll']
const adminOnly = ['Users & Permissions', 'Settings']
// Director / Admin sees everything. Assistants see everything except user management and settings (Director can change this in Users & Permissions).
const defaultAccess: Record<string, string[]> = { [roles[0]]: everyPage.map(([p]) => p), [roles[1]]: everyPage.map(([p]) => p).filter((p) => !adminOnly.includes(p)) }
type Detail = { key: Key; id: string; from?: Detail }
const navSelected = 'rounded-lg bg-erp-action font-semibold text-erp-on-action shadow-sm'
const selectedClass = 'rounded-lg bg-white font-medium text-erp-text shadow-[0_1px_2px_rgba(0,0,0,.07)] ring-1 ring-black/[.04]'
const detailTab = 'min-h-11 rounded-md px-2.5 text-sm font-medium hover:bg-erp-bg'
export default function GarmentOS() {
  const [store, setStore] = useState(seed)
  // invoices, payments, expenses, attendance, payroll, categories and the activity log are saved on the server
  useErpSync(store, setStore, (text) => window.dispatchEvent(new CustomEvent('twin-shop:toast', { detail: { text, error: true } })))
  // The open page lives in the address bar: /clients, /employees ... (an unknown address shows the Dashboard).
  const location = useLocation()
  const navigate = useNavigate()
  const page = pageForPath(location.pathname) ?? 'Dashboard'
  const setPage = (name: string, replace = false) => navigate(pagePaths[name] ?? '/dashboard', { replace })
  const { user: signedIn, logout: signOut } = useAuth()
  const [changingPassword, setChangingPassword] = useState(false)
  const [access, setAccess] = useState(defaultAccess)
  const [permissionRole, setPermissionRole] = useState(roles[1])
  const [collapsed, setCollapsed] = useState(false)
  const narrow = collapsed // the sidebar opens and closes only with the button at its top
  const [mobile, setMobile] = useState(false)
  const [view, setView] = useState<'list' | 'cards'>('cards') // Clients / Suppliers / Employees: every page opens on the cards
  useEffect(() => { setView('cards') }, [page])
  const [closedGroups, setClosedGroups] = useState<string[]>([]) // sidebar sections the user folded
  const [edit, setEdit] = useState<EditState | null>(null)
  const [workPreset, setWorkPreset] = useState<{ partner: string; workshopNo: string; address: string } | null>(null) // Workshops: "Assign New Work" opens the form for that workshop
  const [workRow, setWorkRow] = useState<Entry | null>(null) // the job being edited from a workshop's own page
  const [payHistory, setPayHistory] = useState<Entry | null>(null) // the job whose payments are listed
  const [payFor, setPayFor] = useState<Entry | null>(null) // the job a payment is being registered for
  useEffect(() => { setPayFor(null); setPayHistory(null) }, [location.pathname]) // a workshop window never stays open on another page
  const [workTick, setWorkTick] = useState(0) // changes when work was added, changed or deleted: the open workshop page loads again
  const [workSummary, setWorkSummary] = useState<WorkSummary | null>(null)
  const [advanceFor, setAdvanceFor] = useState<{ employee: string; date?: string } | null>(null) // advance payment: the employee (and the day of the record) it opens for
  const [detail, setDetail] = useState<Detail | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [noticeError, setNoticeError] = useState(false) // a red message (e.g. not enough stock)
  const [noticeStamp, setNoticeStamp] = useState(0)
  const [notification, setNotification] = useState(false)
  const [reportKey, setReportKey] = useState<ReportKind>('global')
  const [type, setType] = useState('')
  // Stock Overview holds two things: our products and the materials bought from suppliers; one toggle switches the view
  const [stockView, setStockView] = useState<'products' | 'materials'>('products')
  const [purchase, setPurchase] = useState(false)
  const [matEdit, setMatEdit] = useState<MaterialRow | null>(null) // Stock Overview: the material whose stock is being changed (same form as recording a purchase)
  const [refillOf, setRefillOf] = useState('') // Stock Overview: the product whose stock is being refilled
  const [purchasesOf, setPurchasesOf] = useState<{ id: string; name: string } | null>(null)
  // Expenses page: the material purchases bought from suppliers are listed beside the other expenses
  const [buys, setBuys] = useState<PurchaseLine[]>([])
  const reloadBuys = () => { listAllPurchases().then(setBuys).catch(() => undefined) }
  useEffect(() => { if ((keyFor(page) === 'expenses' && allowed('Expenses')) || (page === 'Financial Reports' && (allowed('Expenses') || allowed('Stock Overview')))) reloadBuys() }, [page])
  // the big Materials numbers of Stock Overview come from the server (all materials, not only the page on screen)
  const [matSummary, setMatSummary] = useState<MaterialsSummary | null>(null)
  const reloadSummary = () => { materialsSummary().then(setMatSummary).catch(() => undefined) }
  useEffect(() => { if (keyFor(page) === 'stock' && allowed('Stock Overview')) reloadSummary() }, [page])
  const [attDate, setAttDate] = useState(day())
  const [week, setWeek] = useState(weekStart())
  const [confirm, setConfirm] = useState<{ title: string; body: string; run: () => void }>()
  const [workspace, setWorkspace] = useState('Twin Shop')
  // low-stock alerts: unread ones open the bell's box on the Dashboard at login; "Later" keeps them (the bell grows and shakes), "Mark as read" hides them
  const [alerts, setAlerts] = useState<StockAlert[] | null>(null)
  const reloadAlerts = () => { listStockAlerts().then(setAlerts).catch(() => { /* the bell keeps what it has */ }) }
  const autoOpened = useRef(false)
  const unread = (alerts ?? []).filter((a) => !a.read)
  const reportRange = useRange()
  const pageRange = useRange('All Time')
  const main = useRef<HTMLElement>(null)
  const key = keyFor(page)
  // The signed-in account (real, from the server). Module data below is still demo data.
  const me = { id: signedIn!.code, name: signedIn!.name, email: signedIn!.email, role: signedIn!.role === 'director' ? roles[0] : roles[1], status: 'Active' }
  const role = String(me.role)
  const meName = String(me.name ?? '')
  const preview = role !== roles[0]
  // A personal list from the server (chosen at invitation / in Users & Permissions) wins; otherwise the role default.
  const allowed = (name: string) => (signedIn!.role === 'assistant' && signedIn!.pages ? signedIn!.pages.includes(name) : access[role]?.includes(name))
  // Clients live in the database: the page loads one page at a time from the API; the short list (id + name) feeds the other pages' drop-downs.
  const onRows = (k: PersonKind) => (rows: PersonRow[]) => setStore((s) => ({ ...s, [k]: mergeRows(s[k], rows) }))
  // The extra filters of each list (phone, colour, position, client ...): kept per page and sent to the server with the period, which narrows the list in the database.
  const [facetsBy, setFacetsBy] = useState<Record<string, Record<string, string>>>({})
  const facets = facetsBy[key ?? ''] ?? {}
  const setFacet = (k: string, v: string) => setFacetsBy((f) => ({ ...f, [key ?? '']: { ...f[key ?? ''], [k]: v } }))
  const when: Record<string, string> = pageRange.range === 'All Time' ? {} : { from: pageRange.from, to: pageRange.to }
  const [positions, setPositions] = useState<string[]>([])
  const [productChoices, setProductChoices] = useState<{ colors: string[]; categories: string[]; units: string[] }>({ colors: [], categories: [], units: [] })
  useEffect(() => {
    if (key === 'employees' && allowed('Employees')) employeeFacets().then((r) => setPositions(r.positions)).catch(() => undefined)
    if (key === 'products' && allowed('Products')) productFacets().then(setProductChoices).catch(() => undefined)
  }, [key, store.employees.length, store.products.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const remote = {
    clients: usePeopleList('clients', keyFor(page) === 'clients' && allowed('Clients'), onRows('clients'), { ...(facetsBy.clients ?? {}), ...when }),
    suppliers: usePeopleList('suppliers', keyFor(page) === 'suppliers' && allowed('Suppliers'), onRows('suppliers'), { ...(facetsBy.suppliers ?? {}), ...when }),
    employees: usePeopleList('employees', keyFor(page) === 'employees' && allowed('Employees'), onRows('employees'), { ...(facetsBy.employees ?? {}), ...when }),
    products: usePeopleList('products', keyFor(page) === 'products' && allowed('Products'), onRows('products'), { ...(facetsBy.products ?? {}), ...when }),
  }
  const materialsList = usePaged<MaterialRow>((p) => listMaterials({ ...p, filters: { ...(facetsBy.stock ?? {}), ...when } }), keyFor(page) === 'stock' && stockView === 'materials' && allowed('Stock Overview'), () => undefined, JSON.stringify({ ...(facetsBy.stock ?? {}), ...when }))
  const deliveriesList = usePaged<DeliveryRow>(
    (p) => listDeliveries({ ...p, client: facetsBy.deliveries?.client ?? '', product: facetsBy.deliveries?.product ?? '', from: when.from ?? '', to: when.to ?? '' }),
    keyFor(page) === 'deliveries' && allowed('Deliveries'),
    (rows) => setStore((s) => ({ ...s, deliveries: mergeDeliveries(s.deliveries, rows) })),
    `${pageRange.range}|${pageRange.from}|${pageRange.to}|${facetsBy.deliveries?.client ?? ''}|${facetsBy.deliveries?.product ?? ''}`)
  /** Workshops: a workshop is a page of its own (/workshops/WS-001); the work register is paged by the server (tables workshops and workshop_jobs). */
  const invoiceSlug = page === 'Invoices' ? decodeURIComponent(location.pathname.split('/')[2] ?? '') : ''
  const partySlug = page === 'Clients' || page === 'Suppliers' ? decodeURIComponent(location.pathname.split('/')[2] ?? '') : '' // a client or a supplier opens as a page of its own (/clients/CLI-001)
  const deliverySlug = page === 'Deliveries' ? decodeURIComponent(location.pathname.split('/')[2] ?? '') : ''
  const [deliveryLoading, setDeliveryLoading] = useState(false)
  // a delivery page opened straight from its address: the delivery is fetched by its number when the store does not have it yet
  useEffect(() => {
    if (!deliverySlug || !allowed('Deliveries') || store.deliveries.some((d) => d.id === deliverySlug)) return
    let live = true
    setDeliveryLoading(true)
    fetchDelivery(deliverySlug).then((row) => { if (live && row) setStore((s) => ({ ...s, deliveries: mergeDeliveries(s.deliveries, [row]) })) }).catch(() => undefined).finally(() => { if (live) setDeliveryLoading(false) })
    return () => { live = false }
  }, [deliverySlug]) // eslint-disable-line react-hooks/exhaustive-deps
  const workshopSlug = page === 'Workshops' ? decodeURIComponent(location.pathname.split('/')[2] ?? '') : ''
  const workshopsList = usePaged<Entry>((p) => listJobs({ ...p, type, from: when.from ?? '', to: when.to ?? '' }), page === 'Workshops' && !workshopSlug && allowed('Workshops'), () => undefined, `${type}|${pageRange.range}|${pageRange.from}|${pageRange.to}`)
  const reloadSummaryWork = () => { workshopSummary().then(setWorkSummary).catch(() => undefined) }
  useEffect(() => { if (page === 'Workshops' && !workshopSlug && allowed('Workshops')) reloadSummaryWork() }, [page, workshopSlug]) // eslint-disable-line react-hooks/exhaustive-deps
  // the recent deliveries (with their lines) feed the dashboard, client profiles and invoice linking
  useEffect(() => {
    if (['Deliveries', 'Invoices', 'Payments', 'Clients', 'Dashboard', 'Financial Reports'].some(allowed)) recentDeliveries().then((rows) => setStore((s) => ({ ...s, deliveries: mergeDeliveries(s.deliveries, rows) }))).catch(() => { /* the page shows its own error */ })
  }, [])
  useEffect(() => {
    if (!['Dashboard', 'Products', 'Stock Overview', 'Stock Movements', 'Deliveries'].some(allowed)) return
    reloadAlerts()
    const every = window.setInterval(reloadAlerts, 60_000)
    return () => window.clearInterval(every)
  }, [])
  // signed in and on the Dashboard with something unread: the box opens by itself, once
  useEffect(() => {
    if (!autoOpened.current && alerts && unread.length && page === 'Dashboard') { autoOpened.current = true; setNotification(true) }
  }, [alerts, page])
  function readAlerts(codes: string[]) {
    setAlerts((a) => a?.map((x) => codes.includes(x.id) ? { ...x, read: true } : x) ?? a)
    markStockRead(codes).catch(() => { announce('Could not save this. Try again.', true); reloadAlerts() })
  }
  // the stock history (newest 100 movements) comes from the server each time the Stock pages open
  useEffect(() => {
    if (!['Stock Overview', 'Stock Movements'].includes(page) || !allowed(page)) return
    listMovements('').then((items) => setStore((s) => ({ ...s, movements: items }))).catch(() => { /* the page keeps what it has */ })
  }, [page])
  // the short lists (id + name) feed the drop-downs of the other pages; the people pages load their own pages
  useEffect(() => {
    const pagesFor: Record<PersonKind, string[]> = {
      clients: ['Clients', 'Deliveries', 'Invoices', 'Payments', 'Dashboard', 'Financial Reports'],
      suppliers: ['Suppliers', 'Products', 'Invoices', 'Payments', 'Stock Overview', 'Dashboard', 'Financial Reports'],
      employees: ['Employees', 'Attendance', 'Weekly Payroll', 'Dashboard', 'Financial Reports'],
      products: ['Products', 'Deliveries', 'Invoices', 'Stock Overview', 'Stock Movements', 'Dashboard', 'Financial Reports'],
    }
    for (const k of Object.keys(pagesFor) as PersonKind[]) if (pagesFor[k].some(allowed)) lookupPeople(k).then(onRows(k)).catch(() => { /* the page shows its own error */ })
  }, [])
  // Land on the first page this person may open (e.g. an Assistant invited without Dashboard).
  useEffect(() => {
    if (allowed(page)) return
    const first = everyPage.find(([n]) => allowed(n))
    if (first) setPage(first[0], true)
  })
  // "/" or a wrong address becomes a real page address.
  useEffect(() => { setDetail(null) }, [page]) // the browser's back / forward buttons also close an open profile
  useEffect(() => { if (!pageForPath(location.pathname)) navigate(pagePaths[page], { replace: true }) }, [location.pathname])
  function go(name: string) {
    if (!allowed(name)) return
    setClosedGroups((c) => c.filter((g) => g !== sectionFor(name))) // opening a page unfolds its section
    setPage(name); setType(''); pageRange.setRange('All Time'); setMobile(false); setSearchOpen(false); setSearch(''); setDetail(null); setNotification(false)
    window.scrollTo(0, 0)
  }
  // The assistant asks the workspace to open a page (the same permission check as the sidebar applies inside go()).
  const goRef = useRef(go)
  goRef.current = go
  useEffect(() => {
    const open = (e: Event) => goRef.current(String((e as CustomEvent<string>).detail))
    window.addEventListener('twin-shop:navigate', open); return () => window.removeEventListener('twin-shop:navigate', open)
  }, [])
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !edit && !detail && !confirm) { e.preventDefault(); setSearchOpen((v) => !v) } }
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler)
  }, [edit, detail, confirm])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 4700)
    return () => window.clearTimeout(timer)
  }, [notice, noticeStamp])
  function announce(text: string, error = false) { setNotice(text); setNoticeError(error); setNoticeStamp((n) => n + 1) }
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<{ text: string; error: boolean }>).detail; setNotice(d.text); setNoticeError(d.error); setNoticeStamp((n) => n + 1) }
    window.addEventListener('twin-shop:toast', on); return () => window.removeEventListener('twin-shop:toast', on)
  }, [])
  function commit(updated: Store, event: string, detail: string) {
    setStore({ ...updated, logs: [{ id: next(updated.logs, 'LOG'), name: event, detail, by: `${meName} (${me.id})`, date: day(), time: new Date().toTimeString().slice(0, 5), data: whatChanged(store, updated) }, ...updated.logs] })
    setEdit(null)
    if (event.startsWith('Delivery')) deliveriesList.reload() // the list page shows what the server now holds
    if (/^(Delivery|Stock|Product)/.test(event)) window.setTimeout(reloadAlerts, 600)
    announce(`${event} · ${detail}`)
  }
  /** Adds pieces to the stock of a product (a stock movement saved on the server) and returns the new stock. */
  async function refillStock(id: string, qty: number) {
    const r = await createMovement({ product: id, type: 'Adjustment in', qty, date: day(), reference: 'Refill from Stock Overview' })
    commit({ ...store, movements: [r.movement, ...store.movements], products: store.products.map((p) => p.id === r.stock.id ? { ...p, stock: r.stock.stock } : p) }, 'Stock movement confirmed', String(r.movement.id))
    return r.stock.stock
  }
  function personSaved(kind: PersonKind, row: PersonRow, created: boolean) {
    const noun = { clients: 'Client', suppliers: 'Supplier', employees: 'Employee', products: 'Product' }[kind]
    const event = `${noun} ${created ? 'created' : 'updated'}`
    setStore((s) => ({ ...s, [kind]: mergeRows(s[kind], [row]), logs: [{ id: next(s.logs, 'LOG'), name: event, detail: row.name, by: `${meName} (${me.id})`, date: day(), time: new Date().toTimeString().slice(0, 5), data: JSON.stringify(describe(row)) }, ...s.logs] }))
    setEdit(null); remote[kind].reload(); announce(`${event} · ${row.name}`)
  }
  async function viewDetail(k: Key, id: string) {
    if (k === 'workshops') { const code = workshopsList.items.find((w) => w.id === id)?.workshopId; if (code) navigate(`/workshops/${encodeURIComponent(String(code))}`); return } // a workshop opens as a page of its own
    if (!allowed(modules[k].title)) return
    if (k === 'invoices') { navigate(`/invoices/${encodeURIComponent(id)}`); return } // an invoice opens as a page of its own
    if (k === 'clients' || k === 'suppliers') { navigate(`/${k}/${encodeURIComponent(id)}`); return } // a client / supplier opens as a page of its own (the page loads the complete record)
    if (k === 'deliveries') { navigate(`/deliveries/${encodeURIComponent(id)}`); return } // a delivery opens as a page of its own
    // the short list has no details: load the full record before opening it
    if (k in remote && (store[k as PersonKind].find((c) => c.id === id) as PersonRow | undefined)?.version == null) {
      const full = await fetchPerson(k as PersonKind, id).catch(() => undefined)
      if (full) setStore((s) => ({ ...s, [k]: mergeRows(s[k as PersonKind], [full]) }))
    }
    setSearchOpen(false); setDetail((d) => d && d.id !== '__report' && (d.key !== k || d.id !== id) ? { key: k, id, from: d } : { key: k, id })
  }
  /** Stock Overview card -> the same product form as the Products page (quantity, colour, new colours...). */
  async function editProduct(id: string) {
    const full = await fetchPerson('products', id).catch(() => undefined) // the complete row (version, picture) is what the form saves over
    if (full) setStore((s) => ({ ...s, products: mergeRows(s.products, [full]) }))
    setEdit({ key: 'products', id })
  }
  /** From a product card: the small + next to its colours opens the product form to add one more colour to it. */
  async function addColour(id: string) {
    const full = await fetchPerson('products', id).catch(() => undefined) // the complete row (with its picture) is what the new colours copy
    if (full) setStore((s) => ({ ...s, products: mergeRows(s.products, [full]) }))
    setEdit({ key: 'products', colourOf: id })
  }
  function editFromDetail(value: EditState) { setDetail(null); setEdit(value) }
  function confirmDelivery(id: string) {
    const d = store.deliveries.find((n) => n.id === id)
    if (!d || d.confirmed) return
    setDetail(null)
    // products that fall under their minimum once these goods leave: said here, before the deal is closed
    const low = [...new Set(d.lines.map((l) => l.product))].map((pid) => {
      const p = store.products.find((x) => x.id === pid), qty = d.lines.filter((l) => l.product === pid).reduce((n, l) => n + l.qty, 0)
      return p && Number(p.minimum) > 0 && stock(store, pid) - qty < Number(p.minimum) ? `${p.name}: ${stock(store, pid) - qty} left (minimum ${p.minimum})` : ''
    }).filter(Boolean)
    setConfirm({ title: `Mark delivery ${id} as delivered?`, body: `The goods are handed over: the quantities leave stock now. A delivered delivery cannot be edited, and its payment status still follows the linked invoice.${low.length ? ` Low stock after this delivery — ${low.join('; ')}.` : ''}`, run: async () => {
      try {
        const r = await deliverDelivery(id)
        const levels = new Map(r.stock.map((x) => [x.id, x.stock]))
        commit({ ...store, products: store.products.map((p) => levels.has(p.id) ? { ...p, stock: levels.get(p.id)! } : p), deliveries: store.deliveries.map((n) => n.id === id ? r.row : n) }, 'Delivery confirmed', id)
        deliveriesList.reload() // the status changes in place and the toast says so: no side panel opens
      } catch (e) { announce(e instanceof Error ? e.message : 'The delivery could not be confirmed.', true) }
    } })
  }
  // Delete = soft delete: the record stays in the database marked deleted and leaves every list. Records that other records depend on are kept (with a message saying why).
  const deletable = ['clients', 'suppliers', 'employees', 'products', 'deliveries', 'invoices', 'payments', 'expenses', 'attendance', 'categories', 'workshops']
  const noun: Partial<Record<Key, string>> = { clients: 'Client', suppliers: 'Supplier', employees: 'Employee', products: 'Product', deliveries: 'Delivery', invoices: 'Invoice', payments: 'Payment', expenses: 'Expense', attendance: 'Attendance record', categories: 'Category', workshops: 'Work' }
  function whyKept(k: Key, id: string): string {
    if (k === 'invoices' && store.payments.some((p) => p.invoice === id)) return 'This invoice has payments. Delete its payments first.'
    if (k === 'deliveries') {
      const d = store.deliveries.find((n) => n.id === id)
      if (d?.confirmed) return 'A delivered delivery cannot be deleted: its goods already left the stock.'
      if (store.payments.some((p) => p.delivery === id)) return 'This delivery has payments. Delete its payments first.'
      const bill = linked(store, id)
      if (bill) return `This delivery is on invoice ${bill.id}. Delete that invoice first.`
    }
    if (k === 'attendance') {
      const date = String(store.attendance.find((a) => a.id === id)?.date ?? '')
      if (store.payroll.some((p) => ['Approved', 'Locked'].includes(String(p.status)) && date >= String(p.week) && date <= offset(6, String(p.week)))) return 'This payroll week is already approved or locked.'
    }
    return ''
  }
  function removeRecord(k: Key, id: string) {
    if (!deletable.includes(k)) return
    if (!allowed(modules[k].title)) { announce('This action is not available for the current role.', true); return }
    const why = whyKept(k, id)
    if (why) { announce(why, true); return }
    const word = noun[k] ?? 'Record'
    setDetail(null)
    setConfirm({ title: `Delete ${id}?`, body: 'It disappears from every list. The record is not erased: it stays in the database marked as deleted.', run: async () => {
      try {
        if (k === 'clients' || k === 'suppliers' || k === 'employees' || k === 'products') await deletePerson(k, id)
        else if (k === 'deliveries') await deleteDelivery(id)
        else if (k === 'workshops') {
          await deleteJob(id)
          setStore((s) => ({ ...s, logs: [{ id: next(s.logs, 'LOG'), name: 'Work deleted', detail: id, by: `${meName} (${me.id})`, date: day(), time: new Date().toTimeString().slice(0, 5), data: JSON.stringify({ ID: id }) }, ...s.logs] }))
          workChanged(); announce(`Work deleted · ${id}`); return
        }
        commit({ ...store, [k]: (store[k as keyof Store] as { id: string }[]).filter((r) => r.id !== id) } as Store, `${word} deleted`, id)
        if (k === 'clients' || k === 'suppliers' || k === 'employees' || k === 'products') remote[k].reload()
      } catch (e) { announce(e instanceof Error ? e.message : 'It could not be deleted.', true) }
    } })
  }
  function removeMaterial(id: string, name: string) {
    setConfirm({ title: `Delete ${name}?`, body: 'It disappears from the list. The material and its purchases stay in the database marked as deleted.', run: async () => {
      try { await deleteMaterial(id); materialsList.reload(); reloadSummary(); announce(`Material deleted · ${name}`) } catch (e) { announce(e instanceof Error ? e.message : 'It could not be deleted.', true) }
    } })
  }
  const payroll = store.payroll.filter((p) => p.week === week)
  const payrollState = !payroll.length ? 'Not calculated' : payroll.every((p) => p.status === 'Locked') ? 'Locked' : payroll.every((p) => ['Approved', 'Locked'].includes(String(p.status))) ? 'Approved' : payroll.some((p) => ['Approved', 'Locked'].includes(String(p.status))) ? 'Partly approved' : 'Draft'
  const weekAttendance = store.attendance.filter((a) => String(a.date) >= week && String(a.date) <= offset(6,week))
  function calculate() {
    if (!weekAttendance.length) {
      // the picker starts on the current week: jump to the latest week that has approved attendance
      const weeks = store.attendance.map((a) => offset(-((new Date(`${a.date}T12:00:00`).getDay() + 6) % 7), String(a.date))).sort()
      const latest = weeks[weeks.length - 1]
      if (latest) { setWeek(latest); announce(`No attendance in this week. Switched to the week of ${pretty(latest)}, which has some: press Calculate again.`, true) }
      else announce('No attendance yet. Register the days on the Attendance page first.', true)
      return
    }
    if (payroll.some((p) => ['Approved', 'Locked'].includes(String(p.status)))) return
    const rows: Entry[] = [...store.payroll.filter((p) => p.week !== week)]
    for (const employee of store.employees.filter((p) => p.status === 'Active')) {
      const records = weekAttendance.filter((a) => a.employee === employee.id)
      const days = records.filter((a) => ['Present','Late'].includes(String(a.status))).length
      const base = round(days * Number(employee.rate))
      const hourly = Number(employee.hasOvertime) && Number(employee.overtimeRate) > 0 ? Number(employee.overtimeRate) : Number(employee.rate) / 8 * 1.5 // the cost per overtime hour set on the employee
      // each overtime day is paid at the cost of one hour typed on that day (when none was typed: the rate set on the employee, or 1.5 x the hourly wage)
      const overtime = round(records.reduce((n, a) => n + Number(a.overtime) * (Number(a.overtimeRate) > 0 ? Number(a.overtimeRate) : hourly), 0))
      // the hours missed by arriving late (the lunch pause is already left out of them) are taken off at the hourly rate of an 8-hour day
      const late = round(records.reduce((n, a) => n + (String(a.status) === 'Late' ? Number(a.late) || 0 : 0), 0))
      const lateCut = round(late * Number(employee.rate) / 8)
      // the advances he took during the week are taken off his net salary
      const advance = round(store.advances.filter((a) => a.employee === employee.id && String(a.date) >= week && String(a.date) <= offset(6, week)).reduce((n, a) => n + Number(a.amount || 0), 0))
      const prior = payroll.find((p) => p.employee === employee.id)
      const bonus = Number(prior?.bonus ?? 0), deduction = Number(prior?.deduction ?? 0)
      rows.push({ id: next(rows,'PRL'), week, employee: employee.id, name: employee.name, days, base, overtime, bonus, deduction, late, lateCut, advance, net: round(base + overtime + bonus - deduction - lateCut - advance), status: 'Draft' })
    }
    commit({ ...store, payroll: rows },'Payroll calculated',pretty(week))
  }
  /** Workshops: work was saved by the server: show it everywhere (list, numbers on top, the open workshop page) and keep a line in the activity log. */
  function workChanged() { workshopsList.reload(); reloadSummaryWork(); setWorkTick((n) => n + 1) }
  function workSaved(row: Entry, created: boolean) {
    const event = created ? 'Work added' : 'Work updated'
    setStore((s) => ({ ...s, logs: [{ id: next(s.logs, 'LOG'), name: event, detail: `${row.work} · ${row.partner}`, by: `${meName} (${me.id})`, date: day(), time: new Date().toTimeString().slice(0, 5), data: JSON.stringify(describe(row)) }, ...s.logs] }))
    setEdit(null); setWorkRow(null); setWorkPreset(null); workChanged(); announce(`${event} · ${row.work} · ${row.partner}`)
  }
  /** Workshops: log what happened to a job (finished, paid) and show it everywhere. */
  function workEvent(event: string, row: Entry) {
    setStore((s) => ({ ...s, logs: [{ id: next(s.logs, 'LOG'), name: event, detail: `${row.id} · ${row.work} · ${row.partner}`, by: `${meName} (${me.id})`, date: day(), time: new Date().toTimeString().slice(0, 5), data: JSON.stringify(describe(row)) }, ...s.logs] }))
    workChanged(); announce(`${event} · ${row.id}`)
  }
  async function finishWork(row: Entry) {
    try { workEvent('Work finished', await markDone(String(row.id))) } catch (e) { announce(e instanceof Error ? e.message : 'Could not save.', true) }
  }
  /** Advance payment (tasbee9): saved as a record; a draft payroll of that week is updated at once, the next Calculate counts it too. */
  function saveAdvance(input: { employee: string; date: string; amount: number; note: string }): string {
    if (store.payroll.some((p) => ['Approved', 'Locked'].includes(String(p.status)) && input.date >= String(p.week) && input.date <= offset(6, String(p.week)))) return 'This payroll week is already approved or locked.'
    const record = { id: next(store.advances, 'ADV'), employee: input.employee, name: nameOf(store, input.employee), date: input.date, amount: round(input.amount), note: input.note }
    const payroll = store.payroll.map((p) => p.employee === input.employee && p.status === 'Draft' && input.date >= String(p.week) && input.date <= offset(6, String(p.week)) ? { ...p, advance: round(Number(p.advance ?? 0) + record.amount), net: round(Number(p.net) - record.amount) } : p)
    commit({ ...store, advances: [record, ...store.advances], payroll }, 'Advance payment', `${record.name} · ${cash(record.amount)}`)
    setAdvanceFor(null)
    return ''
  }
  /** Weekly Payroll: approve one employee's line (Draft -> Approved). */
  function approveLine(r: Entry) {
    if (Number(r.net) < 0) { announce('Review the deductions before approving this line.', true); return }
    if (weekAttendance.some((a) => a.employee === r.employee && a.approval !== 'Approved')) { announce('Approve the attendance records of this employee first.', true); return }
    setConfirm({ title: `Approve payroll of ${String(r.name)}?`, body: `Net salary ${cash(Number(r.net))} for the week of ${pretty(week)}. An approved line can no longer be edited.`, run: () => commit({ ...store, payroll: store.payroll.map((p) => p.id === r.id ? { ...p, status: 'Approved' } : p) }, 'Payroll approved', `${String(r.name)} · ${pretty(week)}`) })
  }
  function payrollTransition(target: 'Approved' | 'Locked') {
    if (target === 'Approved' && payroll.some((p) => Number(p.net) < 0)) { announce('Review deductions before approving payroll.', true); return }
    if (target === 'Approved' && weekAttendance.some((a) => a.approval !== 'Approved')) { announce('Approve all attendance records for this week before approving payroll.', true); return }
    setConfirm({title:`${target === 'Approved' ? 'Approve' : 'Lock'} weekly payroll?`, body: target === 'Locked' ? 'The payroll and attendance records for this week will no longer be editable.' : 'Review each employee’s net salary before approval.',run: () => commit({...store,payroll:store.payroll.map((p) => p.week === week ? {...p,status:target} : p)},`Payroll ${target.toLowerCase()}`,pretty(week))})
  }
  // The time filter works on pages whose table has a date column (not Attendance / Payroll, which have their own date pickers).
  const dateKey = key && !['attendance', 'payroll', 'users', 'logs'].includes(key) ? modules[key].columns.find((c) => c.type === 'date')?.key : undefined
  const people = key === 'clients' || key === 'suppliers' || key === 'employees' || key === 'products' ? key as PeopleKind : undefined
  const remoteKind = key === 'products' ? 'products' as const : people
  const list = key === 'deliveries' ? deliveriesList : key === 'workshops' ? workshopsList : remoteKind ? remote[remoteKind] : undefined
  // an expense row is either an operating expense (rent, electricity...) or a material purchase from a supplier
  const buyRows: Entry[] = buys.map((b) => ({ id: b.id, type: 'Material', category: 'Materials', description: `${b.material} · ${b.qty} ${b.unit} × ${cash(b.unitPrice)}${b.supplier ? ` · ${b.supplier}` : ''}`, total: b.total, paidAmt: Math.min(b.paid, b.total), date: b.date, method: '', status: b.status, file: '', materialId: b.materialId, material: b.material }))
  const expenseRows: Entry[] = [...store.expenses.map((e): Entry => ({ ...e, type: 'Expense', paidAmt: e.status === 'Paid' ? Number(e.total) : 0 })), ...buyRows].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))
  const mainRows = key ? (key === 'expenses' ? expenseRows : key === 'workshops' ? workshopsList.items : list ? rowsFor({ ...store, [key]: list.items }, key) : rowsFor(store,key)).filter((r) => key === 'attendance' ? type === 'Calendar' || r.date === attDate : key === 'payroll' ? r.week === week : (!type || r.type === type) && (!dateKey || pageRange.includes(r[dateKey]))) : []
  // the four reports: everything together, only the expenses, only the income, only the employees
  const reportsAllowed = reportChoices.filter(([k]) => k === 'global' ? ['Invoices', 'Expenses', 'Weekly Payroll'].every(allowed) : k === 'expenses' ? allowed('Expenses') : k === 'income' ? allowed('Invoices') : allowed('Weekly Payroll'))
  const activeReport = reportsAllowed.some(([k]) => k === reportKey) ? reportKey : reportsAllowed[0]?.[0]
  const report = page === 'Financial Reports' && activeReport ? buildReport(activeReport, store, buys, reportRange.from, reportRange.to) : undefined
  const searchPages = everyPage.filter(([n]) => allowed(n) && n.toLowerCase().includes(search.toLowerCase().trim()))
  const hits = search.trim() ? (['clients','suppliers','products','deliveries','invoices','employees'] as Key[]).filter((k) => allowed(modules[k].title)).flatMap((k) => rowsFor(store,k).filter((r) => `${r.id} ${r.name ?? r.client ?? r.party ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())).map((r) => ({ k, r }))).slice(0, 9) : []
  const onMaterials = key === 'stock' && stockView === 'materials'
  // the numbers on top of each page (same boxes everywhere; each page has its own figures)
  const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((n, r) => n + (f(r) || 0), 0)
  const countBy = <T,>(rows: T[], f: (r: T) => boolean) => rows.filter(f).length
  const peopleTiles = (label: string, rows: Entry[], extra: Kpi): Kpi[] => [[`Total ${label}`, rows.length, 'In your records', 'users', 'neutral'], [`Active ${label}`, countBy(rows, (r) => r.status === 'Active'), 'Currently working with us', 'check', 'green'], [`Inactive ${label}`, countBy(rows, (r) => r.status === 'Inactive'), 'Paused', 'minus', 'red'], extra]
  const tilesByPage: Partial<Record<string, Kpi[]>> = {
    products: undefined,
    clients: peopleTiles('clients', store.clients, ['Clients with deliveries', new Set(store.deliveries.map((d) => d.party)).size, 'Last 120 days', 'truck', 'blue']),
    suppliers: peopleTiles('suppliers', store.suppliers, ['Still to pay', cash(sum(buys, (b) => b.total - Math.min(b.paid, b.total))), `Of ${cash(sum(buys, (b) => b.total))} purchased`, 'warning', 'amber']),
    employees: peopleTiles('employees', store.employees, ['Daily payroll', cash(sum(store.employees.filter((e) => e.status === 'Active'), (e) => Number(e.rate))), 'Active day rates', 'wallet', 'blue']),
    deliveries: [['Total deliveries', deliveriesList.total, 'Matching your filters', 'box', 'neutral'], ['On the way', countBy(store.deliveries, (d) => !d.confirmed), 'Last 120 days', 'clock', 'amber'], ['Delivered', countBy(store.deliveries, (d) => !!d.confirmed), 'Last 120 days', 'check', 'green'], ['Delivery value', cash(sum(store.deliveries, (d) => amount(d))), 'Last 120 days', 'wallet', 'blue']],
    invoices: [['Invoices', mainRows.length, 'In this period', 'invoice', 'neutral'], ['Invoice value', cash(sum(mainRows, (r) => Number(r.total))), 'Total billed', 'money', 'blue'], ['Payments received', cash(sum(mainRows, (r) => Number(r.paid))), 'Allocated to invoices', 'check', 'green'], ['Outstanding balance', cash(sum(mainRows, (r) => Number(r.balance))), 'Still to collect', 'warning', 'red']],
    payments: [['Payments recorded', mainRows.length, 'In this period', 'wallet', 'neutral'], ['Total received', cash(sum(mainRows.filter((p) => p.type === 'Sales'), (r) => Number(r.total))), 'From clients', 'check', 'green'], ['Paid to suppliers', cash(sum(mainRows.filter((p) => p.type === 'Purchase'), (r) => Number(r.total))), 'To suppliers', 'minus', 'red'], ['Net cash', cash(sum(mainRows.filter((p) => p.type === 'Sales'), (r) => Number(r.total)) - sum(mainRows.filter((p) => p.type === 'Purchase'), (r) => Number(r.total))), 'Received minus paid', 'money', 'blue']],
    expenses: [['Month to date', cash(sum(expenseRows.filter((e) => String(e.date).slice(0,7) === day().slice(0,7)), (e) => Number(e.total))), 'This month', 'calendar', 'neutral'], ['Operating expenses', cash(sum(mainRows.filter((e) => e.type === 'Expense'), (e) => Number(e.total))), 'Rent, electricity...', 'wallet', 'blue'], ['Material purchases', cash(sum(mainRows.filter((e) => e.type === 'Material'), (e) => Number(e.total))), 'From suppliers', 'box', 'green'], ['Still to pay', cash(sum(mainRows, (e) => Number(e.total) - Number(e.paidAmt))), 'Unpaid amounts', 'warning', 'red']],
    movements: [['Movements', mainRows.length, 'In this period', 'arrows', 'neutral'], ['Stock received', sum(mainRows.filter((m) => ['Purchase receipt', 'Adjustment in'].includes(String(m.type))), (m) => Math.abs(Number(m.qty))), 'Units in', 'check', 'green'], ['Stock out', sum(mainRows.filter((m) => ['Stock out', 'Adjustment out'].includes(String(m.type))), (m) => Math.abs(Number(m.qty))), 'Units out', 'minus', 'red'], ['Net change', sum(mainRows.filter((m) => ['Purchase receipt', 'Adjustment in'].includes(String(m.type))), (m) => Math.abs(Number(m.qty))) - sum(mainRows.filter((m) => ['Stock out', 'Adjustment out'].includes(String(m.type))), (m) => Math.abs(Number(m.qty))), 'Units in minus out', 'layers', 'blue']],
    categories: [['Categories', mainRows.length, 'In the catalog', 'tag', 'neutral'], ['Active', countBy(mainRows, (r) => r.status === 'Active'), 'In use', 'check', 'green'], ['Inactive', countBy(mainRows, (r) => r.status === 'Inactive'), 'Not used', 'minus', 'red']],
    attendance: [['Present', countBy(mainRows, (r) => r.status === 'Present'), type === 'Calendar' ? 'In the shown days' : `On ${pretty(attDate)}`, 'check', 'green'], ['Late', countBy(mainRows, (r) => r.status === 'Late'), 'Arrived after 08:00', 'clock', 'amber'], ['Absent', countBy(mainRows, (r) => r.status === 'Absent'), 'Did not come', 'minus', 'red'], ['On leave', countBy(mainRows, (r) => r.status === 'On Leave'), 'Away with leave', 'calendar', 'blue']],
    payroll: [['Workflow state', payrollState, 'This week', 'clock', 'neutral'], ['Attendance records', weekAttendance.length, 'This week', 'list', 'blue'], ['Employees paid', payroll.length, 'In this payroll', 'users', 'green'], ['Net pay', cash(sum(payroll, (r) => Number(r.net))), 'After deductions', 'wallet', 'blue']],
    logs: [['Events', mainRows.length, 'In the log', 'list', 'neutral'], ['Today', countBy(mainRows, (r) => r.date === day()), 'Events today', 'clock', 'blue'], ['People', new Set(mainRows.map((r) => r.by)).size, 'Who made changes', 'users', 'green'], ['Latest', mainRows.length ? pretty(String(mainRows[0].date)) : '–', 'Last change', 'calendar', 'neutral']],
  }
  const tiles = key === 'stock' ? undefined
    : key === 'products' ? undefined : key ? tilesByPage[key] : undefined
  const moduleHeading = key ? modules[key] : undefined
  const viewToggle = people || key === 'deliveries' || key === 'invoices' || key === 'stock' || key === 'workshops' ? <div role="group" aria-label="View" className="inline-flex shrink-0 rounded-lg bg-[#f1f1f1] p-0.5">{([['list','list','List'],['cards','cards','Cards']] as const).map(([v,icon,label]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium ${view === v ? 'bg-white text-erp-text shadow-sm ring-1 ring-black/5' : 'text-erp-muted hover:text-erp-text'}`}><Icon name={icon} className="size-4"/>{label}</button>)}</div> : undefined
  // the document-type switch (All / Client / Supplier, Daily / Calendar) sits in the table's search row, styled like Cards / List
  const typeOptions: [string, string][] | undefined = key === 'payments' ? [['','All'],['Sales','Client Payments'],['Purchase','Supplier Payments']] : key === 'expenses' ? [['','All'],['Expense','Expenses'],['Material','Material purchases']] : key === 'workshops' ? [['','All'],['Sending','Sending Work'],['Receiving','Receiving Work']] : undefined
  const typeToggle = typeOptions ? <div role="group" aria-label="Document type" className="inline-flex shrink-0 rounded-lg border border-erp-line bg-white p-0.5">{typeOptions.map(([v,label]) => <button key={label} type="button" aria-pressed={type === v} onClick={() => setType(v)} className={`inline-flex min-h-8 items-center rounded-md px-2.5 text-sm font-medium ${type === v ? 'bg-[#2B2B2B] text-white' : 'text-erp-muted hover:bg-erp-bg'}`}>{label}</button>)}</div> : undefined
  const server: ServerPaging | undefined = list ? { query: list.q, filter: list.status, total: list.total, page: list.page, size: list.size, choices: key === 'deliveries' ? ['On the way', 'Delivered'] : key === 'workshops' ? ['In progress', 'Done'] : key === 'products' ? ['In stock', 'Out of stock', 'Active', 'Inactive'] : ['Active', 'Inactive'], allLabel: key === 'deliveries' ? 'All delivery status' : key === 'products' ? 'All stock status' : undefined, loading: list.loading, skeleton: list.skeleton, onPage: list.onPage, onSize: list.onSize, onQuery: list.onQuery, onFilter: list.onFilter } : undefined
  // the extra ways to narrow each list (the status is always there): what each page stores decides which ones it has
  const fv = (k: string, label: string, options: [string, string][] = [], kind?: 'number'): TableFilter => ({ key: k, label, options, kind, value: facets[k] ?? '', onChange: (v) => setFacet(k, v) })
  const has = (what: string): [string, string][] => [['yes', `Has ${what}`], ['no', `No ${what}`]]
  const pick = (list: string[]): [string, string][] => list.map((v) => [v, v])
  // the time filter lives in the Filter panel of every list that has dates (its own date column, or the date the record was created / hired)
  const period = dateKey || people || onMaterials ? pageRange : undefined
  const tableFilters: TableFilter[] = ({
    clients: [fv('phone', 'Phone', has('phone')), fv('address', 'Address', has('address')), fv('email', 'Email', has('email')), fv('activity', 'Deliveries', [['yes', 'With deliveries'], ['no', 'No delivery yet']])],
    suppliers: [fv('phone', 'Phone', has('phone')), fv('address', 'Address', has('address')), fv('email', 'Email', has('email')), fv('activity', 'Purchases', [['yes', 'With purchases'], ['no', 'No purchase yet']])],
    products: [fv('color', 'Colour', pick(productChoices.colors)), fv('category', 'Category', pick(productChoices.categories)), fv('unit', 'Unit', pick(productChoices.units)), fv('level', 'Stock level', [['ok', 'Above the minimum'], ['low', 'Low (at or under the minimum)'], ['out', 'Out of stock']]), fv('min', 'Price from', [], 'number'), fv('max', 'Price up to', [], 'number')],
    employees: [fv('position', 'Position', pick(positions)), fv('overtime', 'Overtime', [['yes', 'Works overtime'], ['no', 'No overtime']]), fv('phone', 'Phone', has('phone')), fv('min', 'Day rate from', [], 'number'), fv('max', 'Day rate up to', [], 'number')],
    deliveries: [fv('client', 'Client', store.clients.map((c) => [c.id, String(c.name)] as [string, string])), fv('product', 'Product', store.products.map((p) => [p.id, `${p.name}${p.sku ? ` · ${p.sku}` : ''}`] as [string, string]))],
    stock: onMaterials ? [fv('supplier', 'Supplier', store.suppliers.map((c) => [c.id, String(c.name)] as [string, string])), fv('level', 'Stock', [['ok', 'Available'], ['out', 'Empty']])] : [],
    invoices: [{ key: 'party', label: 'Client' }, { key: 'type', label: 'Type' }],
    payments: [{ key: 'party', label: 'Client / Supplier' }, { key: 'type', label: 'Type' }, { key: 'method', label: 'Payment method' }],
    expenses: [{ key: 'type', label: 'Kind' }, { key: 'category', label: 'Category' }, { key: 'method', label: 'Payment method' }],
    movements: [{ key: 'product', label: 'Product' }, { key: 'type', label: 'Movement type' }, { key: 'party', label: 'Client / Supplier' }],
    attendance: [{ key: 'name', label: 'Employee' }],
    payroll: [{ key: 'name', label: 'Employee' }],
    logs: [{ key: 'by', label: 'Done by' }, { key: 'name', label: 'Event' }],
  } as Partial<Record<Key, TableFilter[]>>)[key as Key] ?? []
  const materialsServer: ServerPaging = { query: materialsList.q, filter: '', total: materialsList.total, page: materialsList.page, size: materialsList.size, choices: [], loading: materialsList.loading, skeleton: materialsList.skeleton, onPage: materialsList.onPage, onSize: materialsList.onSize, onQuery: materialsList.onQuery, onFilter: () => undefined }
  const stockToggle = <div role="group" aria-label="Inventory" className="inline-flex shrink-0 rounded-lg border border-erp-line bg-white p-0.5">{(['products', 'materials'] as const).map((v) => <button key={v} type="button" aria-pressed={stockView === v} onClick={() => setStockView(v)} className={`inline-flex min-h-8 items-center rounded-md px-2.5 text-sm font-medium ${stockView === v ? 'bg-[#2B2B2B] text-white' : 'text-erp-muted hover:bg-erp-bg'}`}>{v === 'products' ? 'Products' : 'Materials'}</button>)}</div>
  const today = new Intl.DateTimeFormat(locale(),{weekday:'short',month:'short',day:'numeric'}).format(new Date())

  return <div className="min-h-dvh bg-shell text-erp-text">
    <div id="erp-workspace" className={`bg-shell lg:grid lg:min-h-dvh lg:gap-3 lg:p-3 lg:transition-[grid-template-columns] lg:duration-200 ${narrow ? 'lg:grid-cols-[72px_minmax(0,1fr)]' : 'lg:grid-cols-[244px_minmax(0,1fr)]'}`}>
      <aside className={`sticky top-0 z-30 flex flex-col bg-shell max-lg:border-b max-lg:border-erp-line lg:top-3 lg:h-[calc(100dvh-1.5rem)]`} aria-label="Twin Shop workspace">
        <div className="shrink-0 p-2 lg:p-0">
          <div className={`relative flex items-center gap-2 overflow-hidden rounded-xl border border-erp-line bg-white p-1.5 text-erp-text ${narrow ? 'lg:flex-col' : ''}`}>
            <button type="button" aria-label="Twin Shop home" className="relative flex min-h-10 min-w-0 items-center gap-2.5 rounded-lg text-start" onClick={() => go('Dashboard')}><span className="grid h-9 w-[3.25rem] shrink-0 place-items-center rounded-lg bg-erp-primary"><img src={`${import.meta.env.BASE_URL}twinshop-logo.png`} alt="" className="h-6 w-auto"/></span><span className={narrow ? 'lg:hidden' : 'min-w-0'}><strong className="block text-base leading-5 tracking-[-0.03em]">Twin Shop</strong></span></button>
            <button type="button" className="relative ms-auto grid size-9 shrink-0 place-items-center rounded-full bg-erp-action text-erp-on-action shadow-sm transition-colors hover:bg-erp-action-hover lg:hidden" aria-label={mobile ? 'Close navigation' : 'Open navigation'} aria-expanded={mobile} onClick={() => setMobile(!mobile)}><Icon name={mobile ? 'close' : 'panel'}/></button>
            <button type="button" aria-label={narrow ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!narrow} className={`relative hidden size-8 shrink-0 place-items-center rounded-full bg-erp-action text-erp-on-action shadow-sm transition-colors hover:bg-erp-action-hover lg:grid ${narrow ? '' : 'ms-auto'}`} onClick={() => setCollapsed(!collapsed)}><Icon name="panel" className="size-4"/></button>
          </div>
          <button type="button" aria-label="Search workspace" title={narrow ? 'Search workspace' : undefined} className={`mt-2 hidden min-h-9 w-full items-center gap-2 rounded-xl bg-[#E9E7E3]/70 px-3 text-sm text-erp-muted transition-colors hover:bg-[#E9E7E3] lg:flex ${narrow ? 'justify-center px-0' : ''}`} onClick={() => { setSearch('');setSearchOpen(true) }}><Icon name="search" className="size-4"/>{!narrow && <><span>Search workspace</span><kbd className="ms-auto rounded border border-erp-line bg-white/70 px-1.5 font-sans text-xs">Ctrl K</kbd></>}</button>
        </div>
        <nav aria-label="ERP modules" className={`${mobile ? 'block max-h-[65dvh]' : 'hidden'} min-h-0 grow overflow-y-auto px-2 pt-1 pb-3 lg:block lg:max-h-none lg:px-0.5 ${narrow ? 'lg:px-0' : ''}`}>
          {navigation.map((group) => {
            const items = group.items.filter(([n]) => allowed(n))
            const foldable = items.length > 1 && !narrow
            const folded = foldable && closedGroups.includes(group.label)
            return items.length > 0 && <div key={group.label} className="mb-1.5 last:mb-0">
              {foldable
                ? <button type="button" aria-expanded={!folded} onClick={() => setClosedGroups((c) => folded ? c.filter((g) => g !== group.label) : [...c, group.label])} className="flex min-h-9 w-full items-center gap-1.5 rounded-lg px-2 pt-2 text-start text-[15px] font-bold tracking-[-0.01em] text-erp-primary hover:bg-white/60"><Icon name="down" className={`size-4 transition-transform ${folded ? '-rotate-90 rtl:rotate-90' : ''}`}/>{group.label}</button>
                : <p className={`px-2 pt-3 pb-1 text-[15px] leading-5 font-bold tracking-[-0.01em] text-erp-primary ${narrow ? 'lg:sr-only' : ''}`}>{group.label}</p>}
              <div className={folded ? 'hidden' : ''}>
              {items.map(([name, icon]) => <button type="button" key={name} title={narrow ? name : undefined} aria-label={name} onClick={() => go(name)} aria-current={page === name ? 'page' : undefined} className={`flex min-h-10 w-full items-center gap-2.5 px-2.5 text-start text-sm transition-colors ${narrow ? 'lg:justify-center lg:px-0' : ''} ${page === name ? navSelected : 'rounded-lg text-erp-muted hover:bg-white/70 hover:text-erp-text'}`}>
                <Icon name={icon} className={`size-[17px] ${page === name ? 'text-erp-on-action' : ''}`}/><span className={narrow ? 'lg:hidden' : ''}>{name}</span>
              </button>)}
              </div>
            </div>
          })}
        </nav>
      </aside>
      <div className="min-w-0 bg-white lg:rounded-2xl">
        <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 pt-3 sm:px-8 lg:pt-4">
          <div className="flex items-center gap-2 text-sm text-erp-muted"><span className="hidden sm:inline">{sectionFor(page)}</span><Icon name="right" className="hidden size-3.5 sm:block"/><span className="font-medium text-erp-text">{page}</span></div>
          <div className="flex items-center gap-1 sm:gap-2">
            <button type="button" className={`${flat} lg:hidden`} aria-label="Search workspace" onClick={() => { setSearch('');setSearchOpen(true) }}><Icon name="search"/></button>
            <LanguageSwitch className="hidden sm:inline-flex" />
            <div className="relative"><button type="button" className={`${flat} ${unread.length && !notification ? 'bell-alert' : ''}`} aria-label="Notifications" aria-expanded={notification} onClick={() => setNotification(!notification)}><span className="relative"><Icon name="bell"/>{unread.length > 0 && <span className="absolute -top-1.5 -end-2 grid min-w-4 place-items-center rounded-full border border-white bg-[#d93a3a] px-1 text-[10px] font-bold leading-4 text-white">{unread.length}</span>}</span></button>
              {notification && <div role="dialog" aria-label="Stock alerts" className={`absolute top-full end-0 z-30 w-[22rem] max-w-[calc(100vw-1.5rem)] p-3 ${card} shadow-lg`}>
                <h2 className="mb-2 text-sm font-semibold">Stock alerts</h2>
                {unread.length ? <>
                  <ul className="grid max-h-72 gap-2 overflow-y-auto">{unread.map((a) => <li key={a.id} className="flex items-center gap-3 rounded-xl border border-erp-line bg-[#F7F6F4] p-2.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#fff2de] text-[#794b13]"><Icon name="box" className="size-[17px]"/></span>
                    <span className="min-w-0 grow"><strong className="block truncate text-sm">{a.name}{a.color && !String(a.color).startsWith('#') ? ` · ${a.color}` : ''}</strong><span className="block truncate text-xs text-erp-muted">{a.stock} left · minimum {a.minimum}</span></span>
                    <button type="button" className={`${button} !min-h-8 shrink-0 !px-2.5 text-xs`} onClick={() => readAlerts([a.id])}>Mark as read</button>
                  </li>)}</ul>
                  <div className="mt-3 flex flex-wrap justify-end gap-2"><button type="button" className={button} onClick={() => setNotification(false)}>Later</button><button type="button" className={primary} onClick={() => readAlerts(unread.map((a) => a.id))}><Icon name="check"/>Mark all as read</button></div>
                </> : <><p className="text-sm text-erp-muted">No stock alerts.</p><button type="button" className={`${button} mt-2`} onClick={() => go('Stock Overview')}>Review stock</button></>}
              </div>}
            </div>
            <UserMenu name={meName} code={me.id} roleLabel={role} onChangePassword={() => setChangingPassword(true)} onSignOut={() => void signOut()}/>
          </div>
        </header>
        <main ref={main} className="mx-auto max-w-[1660px] px-3 pt-3 pb-6 sm:px-8">
          {page === 'Dashboard' && allowed(page) ? <Dashboard store={preview ? { ...store, clients: allowed('Clients') ? store.clients : [], suppliers: allowed('Suppliers') ? store.suppliers : [], products: allowed('Products') && allowed('Stock Overview') ? store.products : [], invoices: allowed('Invoices') ? store.invoices : [], payments: allowed('Payments') ? store.payments : [], deliveries: allowed('Deliveries') ? store.deliveries : [], expenses: allowed('Expenses') ? store.expenses : [], logs: allowed('Activity Logs') ? store.logs : [] } : store} userName={meName} go={go} actions={<QuickMenu className={dark} label="Quick actions" items={[
            ...(allowed('Clients') ? [{ label: modules.clients.add ?? 'Add Client', icon: 'plus', run: () => setEdit({ key: 'clients' }) }] : []),
            ...(allowed('Employees') ? [{ label: modules.employees.add ?? 'Add Employee', icon: 'plus', run: () => setEdit({ key: 'employees' }) }] : []),
            ...(allowed('Deliveries') ? [{ label: modules.deliveries.add ?? 'Open Delivery', icon: 'doc', run: () => setEdit({ key: 'deliveries' }) }] : []),
            ...(allowed('Payments') ? [{ label: 'Register Payment', icon: 'wallet', run: () => setEdit({ key: 'payments' }) }] : []),
          ]}/>} create={(k) => allowed(modules[k].title) ? setEdit({key:k}) : announce('This action is not available for the current role.', true)} open={viewDetail}/>
          : key === 'invoices' && invoiceSlug && allowed(page) ? <InvoicePage id={invoiceSlug} store={store} workspace={workspace} back={() => navigate('/invoices')} edit={() => setEdit({ key: 'invoices', id: invoiceSlug })} open={(k, rid) => viewDetail(k, rid)} pay={() => setEdit({ key: 'payments', invoice: invoiceSlug })} canPay={allowed('Payments')} canEdit canDeliveries={allowed('Deliveries')} canPayments={allowed('Payments')} deliver={allowed('Deliveries') ? (rid) => confirmDelivery(rid) : undefined} remove={() => removeRecord('invoices', invoiceSlug)}/>
          : key === 'deliveries' && deliverySlug && allowed(page) ? <DeliveryPage id={deliverySlug} store={store} loading={deliveryLoading} workspace={workspace} back={() => navigate('/deliveries')} edit={() => setEdit({ key: 'deliveries', id: deliverySlug })} deliver={() => confirmDelivery(deliverySlug)} pay={() => setEdit({ key: 'payments', invoice: linked(store, deliverySlug)?.id ?? deliverySlug })} open={(k, rid) => viewDetail(k, rid)} remove={() => removeRecord('deliveries', deliverySlug)} canPay={allowed('Payments')} canEdit canInvoices={allowed('Invoices')} canPayments={allowed('Payments')}/>
          : (key === 'clients' || key === 'suppliers') && partySlug && allowed(page) ? <PartyPage key={`${key}-${partySlug}`} kind={key} id={partySlug} store={store} can={allowed} back={() => navigate(`/${key}`)} edit={setEdit} open={viewDetail} remove={() => removeRecord(key, partySlug)} loaded={(row) => setStore((s) => ({ ...s, [key]: mergeRows(s[key], [row]) }))} paidPurchase={(code) => { fetchPerson('suppliers', code).then((full) => { if (full) setStore((s) => ({ ...s, suppliers: mergeRows(s.suppliers, [full]) })) }).catch(() => undefined) }}/>
          : key === 'workshops' && workshopSlug && allowed(page) ? <WorkshopPage code={workshopSlug} tick={workTick} back={() => navigate('/workshops')} assign={(info) => { setWorkPreset(info); setWorkRow(null); setEdit({ key: 'workshops' }) }} editWork={(row) => { setWorkRow(row); setEdit({ key: 'workshops', id: String(row.id) }) }} removeWork={(row) => removeRecord('workshops', String(row.id))} markDone={finishWork} pay={setPayFor} history={setPayHistory} changed={() => { workshopsList.reload(); reloadSummaryWork() }} canEdit={allowed('Workshops')}/>
          : moduleHeading && key && allowed(page) ? <div className="grid gap-4">
            <PageHeader title={moduleHeading.title} description={moduleHeading.description} actions={<>
              {key === 'stock' && stockToggle}
              {key === 'payroll' && <input type="date" aria-label="Payroll week starting" title="Week starting" className={`${control} !w-auto`} value={week} onChange={(e) => { if (e.target.value) { const date = new Date(`${e.target.value}T12:00:00`); setWeek(offset(-((date.getDay()+6)%7),e.target.value)) } }}/>}
              {key !== 'users' && (onMaterials ? <ExportMenu name="Materials" rows={materialsList.items} columns={materialColumns}/> : <ExportMenu name={moduleHeading.title} rows={mainRows} columns={moduleHeading.columns}/>)}
              {key === 'payroll' && <button type="button" className={dark} onClick={calculate} disabled={payroll.some((p) => ['Approved','Locked'].includes(String(p.status)))}>Calculate</button>}
              {moduleHeading.add && key === 'invoices' && <InvoiceMenu className={dark} label={moduleHeading.add} onPick={(scan) => setEdit({ key, scan })}/>}
              {moduleHeading.add && key === 'stock' && <button type="button" className={dark} onClick={() => onMaterials ? setPurchase(true) : setEdit({ key: 'products', adjust: true })}><Icon name="plus" className="size-4"/>{onMaterials ? 'Record purchase' : 'Add product'}</button>}
              {moduleHeading.add && key !== 'users' && key !== 'invoices' && key !== 'stock' && <button type="button" className={dark} onClick={() => setEdit({ key, date: key === 'attendance' ? attDate : undefined, bulk: key === 'attendance' })}><Icon name="plus" className="size-4"/>{moduleHeading.add}</button>}
            </>}/>
            {list?.error && <p role="alert" className="rounded-lg bg-[#fcebed] p-3 text-sm font-medium text-[#903546]">{list.error}</p>}
            {key === 'products' && <ProductTiles products={store.products}/>}
            {tiles && <KpiTiles name={moduleHeading.title} tiles={tiles}/>}
            {key === 'workshops' && <WorkshopOverview summary={workSummary}/>}
            {key === 'stock' && <StockOverview view={stockView}
              products={{ title: 'Products', value: cash(sum(mainRows, (r) => Number(r.valuation))), caption: 'Stock valuation', facts: [['Products tracked', mainRows.length], ['In stock', countBy(mainRows, (r) => r.status !== 'Out of stock')], ['Out of stock', countBy(mainRows, (r) => r.status === 'Out of stock')]] }}
              materials={matSummary ? { title: 'Materials', value: cash(matSummary.value), caption: 'Stock value', facts: [['Materials', matSummary.count], ['Empty', matSummary.empty], ['Purchases', matSummary.purchases]] } : { title: 'Materials', value: '…', caption: 'Stock value', facts: [['Materials', '–'], ['Empty', '–'], ['Purchases', '–']] }}/>}
            {key === 'attendance' && <div role="group" aria-label="Days" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">{(() => { const end = attDate < offset(-6, day()) ? offset(6, attDate) : attDate > day() ? attDate : day(); return Array.from({length:7},(_,i) => offset(i-6,end)) })().map((d) => <button type="button" aria-pressed={d === attDate} className={`${card} min-h-16 px-3 text-start text-sm ${d === attDate ? '!border-2 !border-[#2B2B2B]' : 'hover:border-erp-primary'}`} key={d} onClick={() => setAttDate(d)}><strong>{pretty(d)}</strong><span className="block text-erp-muted">{store.attendance.filter((a) => a.date === d).length} records</span></button>)}</div>}
            {key === 'workshops' && view === 'cards' ? <WorkshopCards name={moduleHeading.title} rows={mainRows} server={server!} direction={type} setDirection={setType} open={(job) => viewDetail('workshops', String(job.id))} toolbar={viewToggle}/> : onMaterials && view === 'cards' ? <MaterialCards name="Materials" rows={materialsList.items} server={materialsServer} filters={tableFilters} period={period} open={(r) => setPurchasesOf({ id: r.id, name: String(r.name) })} edit={(r) => setMatEdit(r)} toolbar={viewToggle}/> : onMaterials ? <Table key="materials" filters={tableFilters} period={period} name="Materials" rows={materialsList.items} columns={materialColumns} server={materialsServer} toolbar={viewToggle} menu={(r) => [{ label: 'Edit', icon: 'edit', run: () => setMatEdit(r as MaterialRow) }, { label: 'View purchases', icon: 'eye', run: () => setPurchasesOf({ id: r.id, name: String(r.name) }) }]} action={(r) => setPurchasesOf({ id: r.id, name: String(r.name) })}/> : key === 'users' ? <UsersAdmin currentCode={me.id} logs={store.logs}/> : key === 'stock' && view === 'cards' ? <StockCards name={moduleHeading.title} rows={mainRows} period={period} open={(id) => allowed('Products') ? void editProduct(id) : setRefillOf(id)} edit={allowed('Products')} addColour={allowed('Products') ? (id) => void addColour(id) : undefined} toolbar={viewToggle}/> : key === 'invoices' && view === 'cards' ? <InvoiceCards name={moduleHeading.title} rows={mainRows} filters={tableFilters} period={period} sheetOf={(id) => { const b = store.invoices.find((x) => x.id === id); return b ? sheetOfBill(store, workspace, b) : undefined }} open={(id) => viewDetail(key,id)} pay={allowed('Payments') ? (id) => setEdit({ key: 'payments', invoice: id }) : undefined} toolbar={viewToggle}/> : key === 'deliveries' && view === 'cards' && server ? <DeliveryCards name={moduleHeading.title} rows={mainRows} filters={tableFilters} period={period} open={(id) => viewDetail(key,id)} deliver={(id) => confirmDelivery(id)} server={server} toolbar={viewToggle}/> : people && view === 'cards' ? <PeopleCards key={key} filters={tableFilters} period={period} kind={people} name={moduleHeading.title} rows={mainRows} open={(id) => viewDetail(key,id)} addColour={people === 'products' && allowed('Products') ? (id) => void addColour(id) : undefined} server={server} toolbar={viewToggle}/> : <Table key={`${key}-${type}`} filters={tableFilters} period={period} name={moduleHeading.title} rows={mainRows} columns={moduleHeading.columns} avatar={remoteKind} rowButton={key === 'payroll' && allowed('Weekly Payroll') ? (r) => r.status === 'Draft' ? <button type="button" className={`${button} !min-h-8 me-1 !px-3`} onClick={() => approveLine(r)}><Icon name="check" className="size-4"/>Approve</button> : null : undefined} menu={key === 'stock' && allowed('Products') ? (r) => [{ label: 'Edit', icon: 'edit', run: () => void editProduct(String(r.id)) }, { label: 'Add colour', icon: 'plus', run: () => void addColour(String(r.id)) }] : deletable.includes(key) ? (r) => r.type === 'Material' ? [{ label: 'View purchase and payments', icon: 'eye', run: () => setPurchasesOf({ id: String(r.materialId), name: String(r.material) }) }] : [{ label: 'See details', icon: 'eye', run: () => viewDetail(key, r.id) }, ...(key === 'deliveries' && store.deliveries.find((d) => d.id === r.id)?.confirmed === false ? [{ label: 'Mark as delivered', icon: 'check', run: () => confirmDelivery(r.id) }] : []), ...(key !== 'payments' && !(key === 'deliveries' && store.deliveries.find((d) => d.id === r.id)?.confirmed) ? [{ label: 'Modify', icon: 'edit', run: () => setEdit({ key, id: r.id }) }] : []), ...(key === 'attendance' && allowed('Attendance') ? [{ label: 'Advance payment', icon: 'wallet', run: () => setAdvanceFor({ employee: String(r.employee ?? ''), date: String(r.date ?? '') }) }] : [])] : undefined} server={server} toolbar={key === 'workshops' ? <>{typeToggle}{viewToggle}</> : viewToggle ?? typeToggle} action={(r) => r.type === 'Material' ? setPurchasesOf({ id: String(r.materialId), name: String(r.material) }) : viewDetail(key,r.id)}/>}
          </div> : page === 'Financial Reports' && allowed(page) ? <div className="grid gap-4">
            <PageHeader title="Financial Reports" description="Income, expenses, and what we pay our employees." actions={<><RangePicker state={reportRange}/>{report && <ExportMenu name={report.title} rows={report.rows} columns={report.columns}/>}</>}/>
            <div className="flex flex-wrap gap-2"><select aria-label="Report type" value={activeReport || ''} className={`${control} !w-auto`} onChange={(e) => setReportKey(e.target.value as ReportKind)}>{reportsAllowed.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>{report && <button type="button" className={button} onClick={() => setDetail({key:'invoices',id:'__report'})}><Icon name="print"/>PDF Preview</button>}</div>
            {report ? <FinancialReports report={report}/> : <p className={`${card} p-4 text-sm`}>No report modules are available for this role.</p>}
          </div> : page === 'Settings' && allowed(page) ? <div className="grid gap-4"><PageHeader title="Settings" description="Manage workspace preferences for this preview."/><form className={`${card} grid max-w-xl gap-3 p-4`} onSubmit={(e) => {e.preventDefault();const value=String(new FormData(e.currentTarget).get('workspace') ?? '').trim();if(value){setWorkspace(value);commit(store,'Workspace updated',value)}}}><label className="grid gap-1 text-sm font-medium">Workspace name<input name="workspace" defaultValue={workspace} required className={control}/></label><p className="text-sm text-erp-muted">Currency: DH · Standard workweek: five days. Sample records and edits reset on reload.</p><button className={`${primary} w-fit`} type="submit">Save preferences</button></form></div>
          : <><PageHeader title="No module access" description="Ask the Director / Admin to grant you access to a module."/></>}
          <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-erp-line pt-3 text-sm text-erp-muted"><span>{today} · {meName}</span><div id="footer-pager" className="ms-auto pe-[5.5rem] transition-[padding] duration-300 empty:hidden sm:[html[data-assistant=open]_&]:pe-[25rem]"/></footer>
        </main>
      </div>
    </div>
    {searchOpen && <Modal title="Search workspace" close={() => setSearchOpen(false)}><input autoFocus aria-label="Search pages and records" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a page, client, invoice, or product…" className={control}/><div className="mt-2 max-h-72 overflow-y-auto">{hits.map(({k,r}) => <button type="button" key={`${k}-${r.id}`} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-start text-sm hover:bg-erp-bg" onClick={() => viewDetail(k,r.id)}><Icon name="doc"/>{r.id} · {r.name ?? r.client ?? r.party ?? modules[k].title}</button>)}{searchPages.slice(0,9).map(([name,icon]) => <button type="button" key={name} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-start text-sm hover:bg-erp-bg" onClick={() => go(name)}><Icon name={icon}/>{name}</button>)}{!searchPages.length && !hits.length && <p className="px-2 py-4 text-sm text-erp-muted">No results found.</p>}</div></Modal>}
    {changingPassword && <ChangePassword close={() => setChangingPassword(false)}/>}
    {payHistory && <WorkshopPaymentsModal row={payHistory} close={() => setPayHistory(null)}/>}
    {payFor && <WorkshopPayModal key={String(payFor.id)} row={payFor} close={() => setPayFor(null)} saved={(row) => { setPayFor(null); workEvent('Payment registered', row) }}/>}
    {edit && edit.key === 'workshops' && <WorkshopModal key={edit.id ?? 'new'} row={edit.id ? workRow ?? workshopsList.items.find((w) => w.id === edit.id) : undefined} preset={edit.id ? undefined : workPreset ?? undefined} close={() => { setEdit(null); setWorkRow(null); setWorkPreset(null) }} saved={workSaved}/>}
    {edit && edit.key !== 'workshops' && (edit.key === 'clients' || edit.key === 'suppliers' || edit.key === 'employees' || edit.key === 'products' ? <PeopleModal key={`${edit.key}-${edit.id ?? 'new'}`} kind={edit.key} adjust={edit.adjust} products={store.products} colourOf={edit.colourOf ? store.products.find((c) => c.id === edit.colourOf) as PersonRow | undefined : undefined} row={edit.id ? store[edit.key].find((c) => c.id === edit.id) as PersonRow | undefined : undefined} close={() => setEdit(null)} saved={(r, created) => personSaved(edit.key as PersonKind, r, created)}/> : edit.key === 'deliveries' && !edit.id ? <DeliveryWizard key={`wizard-${edit.party ?? ''}-${edit.product ?? ''}`} store={store} edit={edit} close={() => setEdit(null)} commit={commit}/> : <Editor key={`${edit.key}-${edit.id ?? 'new'}-${edit.party ?? ''}-${(edit.links ?? []).join()}`} notify={(t) => announce(t, true)} store={store} edit={edit} workspace={workspace} close={() => setEdit(null)} commit={commit}/>)}
    {advanceFor !== null && <AdvanceModal employees={store.employees} advances={store.advances} payroll={store.payroll} employee={advanceFor.employee} date={advanceFor.date} close={() => setAdvanceFor(null)} save={saveAdvance}/>}
    {detail && (detail.id === '__report' && report ? <Modal print title={report.title} close={() => setDetail(null)}><p className="mb-3 text-sm">{reportRange.range === 'All Time' ? 'All time' : `${pretty(reportRange.from)} – ${pretty(reportRange.to)}`} · {workspace}</p>{report.kpis.length > 0 && <p className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">{report.kpis.map(([label, value]) => <span key={label}><span className="text-erp-muted">{label}: </span><strong>{value}</strong></span>)}</p>}<Table compact name="Print report" rows={report.rows} columns={report.columns}/><button className={`${primary} mt-3 print:hidden`} type="button" onClick={() => window.print()}><Icon name="print"/>Print / Save PDF</button></Modal> : <RecordDetail key={`${detail.key}-${detail.id}`} goPage={go} paidPurchase={(code) => { fetchPerson('suppliers', code).then((full) => { if (full) setStore((s) => ({ ...s, suppliers: mergeRows(s.suppliers, [full]) })) }).catch(() => undefined) }} detail={detail} store={store} workspace={workspace} can={allowed} close={() => setDetail(null)} back={detail.from ? () => setDetail(detail.from!) : undefined} edit={editFromDetail} open={viewDetail} confirmDelivery={confirmDelivery} advance={allowed('Attendance') ? (employee, date) => { setDetail(null); setAdvanceFor({ employee, date }) } : undefined}/>)}
    {confirm && <Modal title={confirm.title} close={() => setConfirm(undefined)}><p className="text-sm text-erp-muted">{confirm.body}</p><div className="mt-4 flex justify-end gap-2"><button type="button" className={button} onClick={() => setConfirm(undefined)}>Cancel</button><button type="button" className={primary} onClick={() => { const run = confirm.run;setConfirm(undefined);run() }}>Confirm</button></div></Modal>}
    {refillOf && <RefillStock rows={mainRows} id={refillOf} close={() => setRefillOf('')} refill={refillStock}/>}
    {matEdit && <PurchaseModal key={matEdit.id} material={{ name: matEdit.name, image: matEdit.image }} suppliers={store.suppliers} close={() => setMatEdit(null)} saved={(code, material) => { setMatEdit(null); materialsList.reload(); reloadBuys(); reloadSummary(); announce(`Stock updated · ${code} · ${material}`) }}/>}
    {purchase && <PurchaseModal suppliers={store.suppliers} close={() => setPurchase(false)} saved={(code, material) => { setPurchase(false); materialsList.reload(); reloadBuys(); reloadSummary(); announce(`Purchase recorded · ${code} · ${material}`) }}/>}
    {purchasesOf && <PurchasesModal code={purchasesOf.id} name={purchasesOf.name} close={() => setPurchasesOf(null)} changed={() => { materialsList.reload(); reloadBuys(); reloadSummary() }}/>}
    <Toast text={notice} error={noticeError} stamp={noticeStamp} close={() => setNotice('')}/>
  </div>
}

function Heading({ title, description }: { title: string; description: string }) {
  return <div><h1 className="text-[30px] leading-tight font-semibold tracking-[-0.055em] sm:text-[34px]">{title}</h1><p className="mt-1.5 text-sm text-erp-muted">{description}</p></div>
}
function Summary({ entries, narrow = false }: { entries: [string, ReactNode][]; narrow?: boolean }) {
  return <div className={`grid gap-2.5 sm:grid-cols-2 ${narrow ? '' : 'xl:grid-cols-4'}`}>{entries.map(([label,value]) => <section key={label} className={`${card} p-3.5`}><h3 className="text-sm text-erp-muted">{label}</h3><p className="mt-1 text-lg font-semibold tracking-tight">{value}</p></section>)}</div>
}

function RecordDetail({ detail, store, workspace, close, back, edit, open, confirmDelivery, remove, can, goPage, paidPurchase, advance }: {
  advance?: (employee: string, date?: string) => void
  paidPurchase?: (supplier: string) => void; back?: () => void; goPage: (name: string) => void; detail: Detail; store: Store; workspace: string; close: () => void; edit: (e: EditState) => void; open: (key: Key, id: string) => void; confirmDelivery: (id: string) => void; remove?: (key: Key, id: string) => void; can: (page: string) => boolean
}) {
  const { key, id } = detail
  const [print, setPrint] = useState(false)
  const [tab, setTab] = useState('')
  const [tabPage, setTabPage] = useState<Record<string, number>>({})
  const [view, setView] = useState<'delivery' | 'products'>('delivery') // delivery details: the truck tile (the delivery) or the package tile (its products)
  const [bought, setBought] = useState<SupplierPurchase[] | null>(null) // supplier profile: what we bought from it
  useEffect(() => { if (key === 'suppliers' && can('Stock Overview')) supplierPurchases(id).then(setBought).catch(() => setBought([])) }, [key, id])
  // supplier profile: what was bought and paid for, taken from the purchases themselves so a payment shows at once
  const storeBought = Number(rowsFor(store, key).find((r) => r.id === id)?.materialsTotal ?? 0), storePaid = Number(rowsFor(store, key).find((r) => r.id === id)?.materialsPaid ?? 0)
  const boughtTotal = bought ? round(bought.reduce((n, b) => n + b.total, 0)) : storeBought, boughtPaid = bought ? round(bought.reduce((n, b) => n + Math.min(b.paid, b.total), 0)) : storePaid
  const [showInfo, setShowInfo] = useState(false) // the details card beside the panel stays closed until "Details" is clicked
  const entry = rowsFor(store,key).find((r) => r.id === id)
  const original = ((store as unknown as Record<string, Entry[]>)[key === 'stock' ? 'products' : key] ?? []).find((r) => r.id === id)
  if (!entry) return <Modal title="Record not found" close={close}><p className="text-sm text-erp-muted">This record is no longer available.</p></Modal>
  const delivery = key === 'deliveries' ? store.deliveries.find((d) => d.id === id) : undefined
  const bill = key === 'invoices' ? store.invoices.find((b) => b.id === id) : undefined
  const payment = key === 'payments' ? store.payments.find((p) => p.id === id) : undefined
  const payroll = key === 'payroll'
  const party = key === 'clients' || key === 'suppliers'
  const profileBill = party ? store.invoices.filter((b) => b.party === id) : []
  const profileDocs = party ? store.deliveries.filter((d) => d.party === id) : []
  const deliveryBill = delivery ? linked(store, id) : undefined
  const deliveryPayments = delivery ? rowsFor(store,'payments').filter((r) => store.payments.some((p) => p.id === r.id && (p.delivery === id || (deliveryBill && p.invoice === deliveryBill.id)))) : []
  const deliveryShare = delivery ? noteShare(store, delivery) : undefined // the part of its invoice this delivery note has received
  const deliveryPaid = delivery ? (deliveryShare ? deliveryShare.paid : round(amount(delivery) - noteLeft(store, delivery))) : 0
  const deliveryLeft = delivery ? (deliveryShare ? deliveryShare.left : noteLeft(store, delivery)) : 0
  const accountPaid = round(profileBill.reduce((n,b) => n+paid(store,b),0) + profileDocs.filter((d) => !linked(store, d.id)).reduce((n,d) => n + (amount(d) - noteLeft(store, d)),0))
  const title = String(entry.name ?? entry.description ?? id)
  const docTitle = delivery ? 'Delivery' : bill ? `${bill.type} Invoice` : 'Employee Payslip'
  const tabs = key === 'clients' ? ['Overview', ...(can('Deliveries') ? ['Deliveries'] : []), ...(can('Invoices') ? ['Invoices','Documents'] : []), ...(can('Payments') ? ['Payments'] : []), ...(can('Activity Logs') ? ['Activity History'] : [])]
    : key === 'suppliers' ? ['Overview', ...(can('Stock Overview') ? ['Purchase History'] : []), ...(can('Invoices') ? ['Purchase Invoices'] : []), ...(can('Payments') ? ['Payments'] : [])]
    : key === 'employees' ? ['Overview', ...(can('Attendance') ? ['Attendance'] : []), ...(can('Weekly Payroll') ? ['Payslips'] : []), 'Documents'] : ['Overview']
  const info = (entries: [string, ReactNode][]) => <dl className="grid gap-3 rounded-xl border border-erp-line bg-[#fafbfd] p-4 sm:grid-cols-2">{entries.map(([label,value]) => <div key={label} className="min-w-0"><dt className="text-sm text-erp-muted">{label}</dt><dd className="mt-0.5 break-words text-sm font-medium">{none(value)}</dd></div>)}</dl>
  const attachment = (url: string, label = 'Open attachment') => url.startsWith('erp-file:')
    ? <button type="button" className={button} onClick={() => openSavedFile(url).catch(() => toast('Could not open the file.', true))}><Icon name="doc"/>{label}</button>
    : <a className={button} href={url} target="_blank" rel="noreferrer"><Icon name="doc"/>{label}</a>
  const lineTable = (d: NonNullable<typeof delivery>) => <Table compact name="Delivery products" rows={d.lines.map((l, i) => ({id:`${i+1}`,product:nameOf(store,l.product),sku:store.products.find((p) => p.id === l.product)?.sku,qty:l.qty,price:l.price,total:round(l.qty*l.price)}))} columns={[{key:'sku',label:'REF'},{key:'product',label:'Product'},{key:'qty',label:'Quantity'},{key:'price',label:'Unit price',type:'cash'},{key:'total',label:'Line total',type:'cash'}]}/>
  if (print && bill) return <Modal key="print" wide print title={`${docTitle} · ${id}`} close={() => setPrint(false)}><InvoiceSheet data={sheetOfBill(store, workspace, bill)}/></Modal>
  if (print) return <Modal key="print" title={`${docTitle} · ${id}`} close={() => setPrint(false)} print>
    <div className="grid gap-4"><div className="flex items-center gap-2.5"><Logo/><div><p className="font-semibold text-erp-primary">{workspace}</p><p className="text-sm text-erp-muted">Twin Shop</p></div></div>
      {delivery ? <>{info([['Client',nameOf(store,delivery.party)],['Delivery date',pretty(delivery.date)],['Delivery no.',delivery.id],['Delivery status',delivery.confirmed ? 'Delivered' : 'On the way']])}{lineTable(delivery)}{info([['Discount',`${delivery.discount}%`],['Delivery total',cash(amount(delivery))],['Related invoice',linked(store,id)?.id]])}<p className="text-sm text-erp-muted">A delivery is not proof of payment.</p></>
        : bill ? info([['Account',nameOf(store,bill.party)],['Invoice date',pretty(bill.date)],['Due date',pretty(bill.due)],['Linked delivery notes',bill.links.join(', ')],['Invoice total',cash(bill.total)],['Amount paid',cash(paid(store,bill))],['Outstanding balance',cash(remaining(store,bill))],['Payment status',status(store,bill)]])
        : info(modules.payroll.columns.map((c) => [c.label,c.type === 'cash' ? cash(Number(entry[c.key])) : entry[c.key]]))}
      <button type="button" className={`${primary} w-fit print:hidden`} onClick={() => window.print()}><Icon name="print"/>Print / Save PDF</button>
    </div>
  </Modal>

  const mutable = !['logs','payments','movements','stock'].includes(key) && (!delivery || !delivery.confirmed) && (!payroll || entry.status === 'Draft')
  const iconFor = (label: string) => /phone/i.test(label) ? 'phone' : /e-?mail/i.test(label) ? 'mail' : /address/i.test(label) ? 'pin' : /time/i.test(label) ? 'clock' : /date|week|due/i.test(label) ? 'calendar' : /status/i.test(label) ? 'check' : /total|amount|price|paid|balance|salary|rate|value|cost|valuation|bonus|deduction|net|base|overtime/i.test(label) ? 'money' : /company|contact|client|supplier|account|employee|name|position|department|user/i.test(label) ? 'users' : /product|sku|stock|quantity|qty|unit|category|reserved|minimum|available|current/i.test(label) ? 'box' : /invoice|delivery|reference|no\./i.test(label) ? 'invoice' : 'doc'
  // label on the left with a small icon, value on the right
  const rows = (entries: [string, ReactNode][]) => <dl className="grid divide-y divide-erp-line/70">{entries.map(([label, value]) => <div key={label} className="flex items-start gap-3 py-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-erp-bg text-erp-muted"><Icon name={iconFor(label)} className="size-4"/></span><dt className="w-32 shrink-0 pt-1.5 text-sm text-erp-muted">{label}</dt><dd className="min-w-0 grow break-words pt-1.5 text-end text-sm font-medium">{none(value)}</dd></div>)}</dl>
  // a payment opens as its receipt (printed from a small printer), not as the side panel
  if (payment) {
    const inv = store.invoices.find((b) => b.id === payment.invoice)
    const note = inv ? undefined : store.deliveries.find((d) => d.id === payment.delivery)
    const left = inv ? remaining(store, inv) : note ? Math.max(0, noteLeft(store, note)) : 0
    return <PaymentReceipt close={close} back={back} data={{ storeName: workspace, number: payment.id, date: pretty(payment.date), client: nameOf(store, inv?.party ?? note?.party), invoice: inv ? payment.invoice : payment.delivery ?? '—', kind: note ? 'delivery' : undefined, method: payment.method, reference: payment.reference, parts: payment.parts?.map((x) => ({ method: x.method, amount: cash(x.amount), reference: x.reference })), amount: cash(payment.total), invoiceTotal: inv ? cash(inv.total) : note ? cash(amount(note)) : '—', balance: cash(left), settled: left <= 0, proofUrl: payment.fileUrl, notes: payment.notes }}/>
  }
  const genericEntries: [string, ReactNode][] = modules[key].columns.map((c) => [c.label,c.type === 'cash' ? cash(Number(entry[c.key])) : c.type === 'date' ? pretty(String(entry[c.key] ?? '')) : c.type === 'badge' ? <Badge value={String(entry[c.key])}/> : entry[c.key]])
  const mainEntries: [string, ReactNode][] = party ? [['Company',entry.name],['Contact person',entry.contact],['Phone',entry.phone],['Address',entry.address],['Status',<Badge value={String(entry.status)}/>]] : genericEntries
  // wide screens: these rows live in a card beside the panel; narrower screens keep them inside it
  // profiles with tabs (clients, suppliers, employees) keep them hidden until "Details" is clicked (below xl there is no side card, so they then show here)
  const hideInfo = tabs.length > 1 || !!delivery || !!bill || key === 'stock'
  const inline = hideInfo && !showInfo ? null : <div className={showInfo ? 'xl:hidden' : ''}>{rows(mainEntries)}</div>
  const plainCard = <div className="w-72 rounded-2xl bg-white p-4 shadow-2xl"><dl className="grid gap-3">{mainEntries.map(([label, value]) => <div key={label} className="flex items-start gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-erp-bg text-erp-muted"><Icon name={iconFor(label)} className="size-4"/></span><div className="min-w-0"><dt className="text-xs text-erp-muted">{label}</dt><dd className="break-words text-sm font-medium">{none(value)}</dd></div></div>)}</dl></div>
  // clients / suppliers: the person on top with the status, then contact info and the address, each in its own box
  const dot = <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-[#2B2B2B]"/>
  const fold = (name: string, body: ReactNode) => <details open className="group rounded-2xl bg-white py-4 shadow-2xl"><summary className="mx-4 flex cursor-pointer list-none items-center gap-2 border-b border-erp-line pb-1.5 text-[15px] font-bold text-black [&::-webkit-details-marker]:hidden">{name}<Icon name="down" className="ms-auto size-4 text-black transition-transform group-open:rotate-180"/></summary><div className="mt-3 px-4">{body}</div></details>
  const mapMock = <svg viewBox="0 0 320 150" role="img" aria-label="Map preview" className="block h-36 w-full rounded-xl bg-[#262626]"><g fill="none" strokeLinecap="round"><path d="M-10 40 C60 55 110 20 190 45 S290 70 340 50" stroke="#3A3A3A" strokeWidth="14"/><path d="M-10 118 C70 100 130 130 210 108 S300 96 340 112" stroke="#333" strokeWidth="9"/><path d="M70 -10 L90 70 L60 160" stroke="#3A3A3A" strokeWidth="10"/><path d="M215 -10 L200 80 L235 160" stroke="#333" strokeWidth="8"/><path d="M-10 40 C60 55 110 20 190 45 S290 70 340 50" stroke="#fff" strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="7 7"/><path d="M70 -10 L90 70 L60 160" stroke="#fff" strokeOpacity=".4" strokeWidth="1.2"/><path d="M140 -10 L150 160M-10 82 L340 74" stroke="#444" strokeWidth="3"/></g><g fill="#3E3E3E"><rect x="102" y="86" width="34" height="22" rx="3"/><rect x="238" y="14" width="40" height="24" rx="3"/><rect x="18" y="62" width="30" height="18" rx="3"/><rect x="160" y="112" width="36" height="20" rx="3"/><rect x="246" y="92" width="34" height="20" rx="3"/></g><g transform="translate(160 62)"><ellipse cx="0" cy="22" rx="9" ry="3" fill="#000" opacity=".35"/><path d="M0 22 C-12 6 -14 -2 -14 -8 a14 14 0 0 1 28 0 c0 6 -2 14 -14 30Z" fill="#fff"/><circle cx="0" cy="-8" r="5" fill="#262626"/></g></svg>
  const person = party ? entry : undefined
  const deliveryEntries: [string, ReactNode][] = delivery ? [['Client',nameOf(store,delivery.party)],['Delivery Date',pretty(delivery.date)],['Time',delivery.time || 'None'],['Discount',`${delivery.discount}%`],['Related Invoice',linked(store,id)?.id ?? 'None']] : []
  const deliveryCard = delivery ? <div className="grid w-80 gap-3">
    <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-2xl"><strong className="min-w-0 grow break-words text-base leading-5">{id}</strong><Badge value={delivery.confirmed ? 'Delivered' : 'On the way'}/></div>
    <div className="grid grid-cols-2 gap-3">
      {([['delivery', 'Delivery', delivery.confirmed ? 'Delivered' : 'On the way', <TruckArt className="absolute -bottom-0.5 -end-2 h-14 w-auto"/>], ['products', 'Products', `${delivery.lines.length} ${delivery.lines.length === 1 ? 'item' : 'items'}`, <BoxArt className="absolute -bottom-2 -end-2 h-20 w-auto"/>]] as const).map(([k, name, sub, art]) =>
        <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={`relative h-28 overflow-hidden rounded-2xl p-3.5 text-start shadow-2xl transition ${view === k ? 'bg-erp-action' : 'bg-white hover:bg-[#f7f7f5]'}`}>
          <span className={`block text-[15px] font-semibold leading-5 ${view === k ? 'text-erp-on-action' : ''}`}>{name}</span><span className={`mt-0.5 block text-xs ${view === k ? 'text-erp-on-action/70' : 'text-erp-muted'}`}>{sub}</span>{art}
        </button>)}
    </div>
    {view === 'delivery' ? <>
      <div className="rounded-2xl bg-white p-4 shadow-2xl">
        <ol className="flex items-start">{[['Opened', pretty(delivery.date), true], ['Delivered', delivery.confirmed ? 'Delivered' : 'Waiting', delivery.confirmed], ['Paid', deliveryLeft <= 0 ? 'Paid' : `${cash(deliveryLeft)} due`, deliveryLeft <= 0]].map(([name, sub, done], i, all) => <li key={String(name)} className="flex min-w-0 flex-1 flex-col items-center text-center">
          <div className="flex w-full items-center"><span className={`h-0.5 grow ${i === 0 ? 'opacity-0' : done ? 'bg-erp-action' : 'bg-erp-line'}`}/><span className={`grid size-6 shrink-0 place-items-center rounded-full ${done ? 'bg-erp-action text-erp-on-action' : 'bg-erp-bg text-erp-muted'}`}>{done ? <Icon name="check" className="size-3.5"/> : <span className="size-1.5 rounded-full bg-current"/>}</span><span className={`h-0.5 grow ${i === all.length - 1 ? 'opacity-0' : all[i + 1][2] ? 'bg-erp-action' : 'bg-erp-line'}`}/></div>
          <p className="mt-1.5 text-xs font-semibold">{String(name)}</p><p className="max-w-full truncate text-[11px] text-erp-muted">{String(sub)}</p>
        </li>)}</ol>
      </div>
      {fold('Delivery info', <dl className="grid gap-3.5">{deliveryEntries.map(([label, value]) => <div key={label} className="grid gap-0.5"><dt className="text-xs text-erp-muted">{label}</dt><dd className="break-words text-sm font-medium">{none(value)}</dd></div>)}</dl>)}
    </> : fold('Products', <ul className="grid gap-3">{delivery.lines.map((l, i) => { const pr = store.products.find((x) => x.id === l.product); return <li key={i} className="flex items-center gap-3"><ProductPicture src={personPicture(pr ?? { id: l.product, name: nameOf(store, l.product) }, 'products')} className="size-11"/><div className="min-w-0 grow"><p className="truncate text-sm font-semibold">{nameOf(store, l.product)}</p><p className="truncate text-xs text-erp-muted">{l.qty} × {cash(l.price)}</p></div><strong className="shrink-0 text-sm">{cash(round(l.qty * l.price))}</strong></li> })}</ul>)}
  </div> : undefined
  const sideCard = deliveryCard ?? (person ? <div className="grid w-80 gap-3">
    <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-2xl"><div className="min-w-0 grow"><strong className="block break-words text-base leading-5">{String(person.name)}</strong><span className="text-xs text-erp-muted">{key === 'clients' ? 'Client ID' : 'Supplier ID'} · {person.id}</span></div><Badge value={String(person.status)}/></div>
    {fold('Contact info', <dl className="grid gap-3 text-sm"><div className="grid gap-0.5"><dt className="text-xs text-erp-muted">Contact person</dt><dd className="break-words font-medium">{String(person.contact || 'None')}</dd></div><div className="grid gap-0.5"><dt className="text-xs text-erp-muted">Phone</dt><dd className="break-words font-medium" dir="ltr">{String(person.phone || 'None')}</dd></div></dl>)}
    {fold('Address', <div className="grid gap-3"><p className="text-sm font-medium">{String(person.address || 'None')}</p>{mapMock}</div>)}
  </div> : plainCard)
  const section = (name: string, count: number | undefined, body: ReactNode, open = false) => <details key={name} open={open} className="group border-t border-erp-line"><summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">{name}{count != null && <span className="rounded-full bg-erp-bg px-2 py-0.5 text-xs font-medium text-erp-muted">{count}</span>}<Icon name="down" className="ms-auto size-4 text-erp-muted transition-transform group-open:rotate-180"/></summary><div className="grid gap-2 pb-4">{body}</div></details>
  const listIcon: Partial<Record<Key, string>> = { deliveries: 'truck', invoices: 'invoice', payments: 'money', products: 'box', movements: 'arrows', attendance: 'calendar', payroll: 'wallet', logs: 'clock' }
  const itemCard = (k: string, title: ReactNode, meta: string, right?: ReactNode, run?: () => void) => { const body = <><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-erp-muted"><Icon name={listIcon[k as Key] ?? 'doc'} className="size-[17px]"/></span><span className="min-w-0 grow"><strong className="block truncate text-sm">{title}</strong><span className="block truncate text-xs text-erp-muted">{meta}</span></span>{right}</>; const cls = 'flex items-center gap-3 rounded-xl border border-erp-line bg-[#F7F6F4] p-3 text-start'; return run ? <button type="button" key={String(title) + meta} onClick={run} className={`${cls} hover:border-erp-primary`}>{body}</button> : <div key={String(title) + meta} className={cls}>{body}</div> }
  const relatedList = (k: Key, rs: Entry[]) => rs.length ? rs.map((r) => {
    const cols = modules[k].columns, badge = cols.find((c) => c.type === 'badge')
    const meta = cols.slice(1).filter((c) => c !== badge).slice(0, 3).map((c) => c.type === 'cash' ? cash(Number(r[c.key])) : c.type === 'date' ? pretty(String(r[c.key] ?? '')) : String(r[c.key] || 'None')).join(' · ')
    return itemCard(k, r.id, meta, badge ? <Badge value={String(r[badge.key] || 'None')}/> : undefined, () => open(k, r.id))
  }) : <p className="rounded-xl border border-dashed border-erp-line px-3 py-4 text-center text-sm text-erp-muted">Nothing here yet.</p>
  const lines = (d: NonNullable<typeof delivery>) => d.lines.map((l, i) => {
    const p = store.products.find((x) => x.id === l.product)
    const cell = (label: string, value: ReactNode, wide = false) => <div className={`min-w-0 ${wide ? 'col-span-2' : ''}`}><p className="text-xs text-erp-muted">{label}</p><p className="mt-0.5 break-words text-sm font-semibold">{value}</p></div>
    return <div key={i} className="flex items-center gap-4 rounded-xl bg-erp-bg p-4">
      <ProductPicture src={personPicture(p ?? { id: l.product, name: nameOf(store, l.product) }, 'products')} className="size-24"/>
      <div className="grid min-w-0 grow grid-cols-3 gap-x-4 gap-y-3.5">
        {cell('Name', nameOf(store, l.product), true)}{cell('REF', String(p?.sku || 'None'))}
        {cell('Quantity', l.qty)}{cell('Unit price', cash(l.price))}{cell('Total', cash(round(l.qty * l.price)))}
      </div>
    </div>
  })
  const relatedRows = (t: string): [Key, Entry[]] | undefined =>
    t === 'Deliveries' ? ['deliveries', rowsFor(store,'deliveries').filter((r) => profileDocs.some((d) => d.id === r.id))]
    : t === 'Invoices' || t === 'Purchase Invoices' ? ['invoices', rowsFor(store,'invoices').filter((r) => profileBill.some((b) => b.id === r.id))]
    : t === 'Payments' ? ['payments', rowsFor(store,'payments').filter((r) => store.payments.some((p) => p.id === r.id && payerOf(store, p) === id))]
    : t === 'Products Supplied' ? ['products', rowsFor(store,'products').filter((r) => Array.isArray(r.supplierIds) && r.supplierIds.includes(id))]
    : t === 'Attendance' ? ['attendance', rowsFor(store,'attendance').filter((r) => r.employee === id)]
    : t === 'Payslips' ? ['payroll', rowsFor(store,'payroll').filter((r) => r.employee === id)]
    : t === 'Activity History' ? ['logs', rowsFor(store,'logs').filter((r) => [id, String(entry.name), ...profileDocs.map((d) => d.id), ...profileBill.map((b) => b.id)].some((token) => String(r.detail).includes(token)))]
    : undefined
  const hasDocs = !!original?.fileUrl || profileBill.some((b) => b.attachment)
  const documents = hasDocs ? <div className="flex flex-wrap gap-2">{original?.fileUrl && attachment(String(original.fileUrl),String(original.file ?? 'Open document'))}{profileBill.filter((b) => b.attachment).map((b) => <span key={b.id}>{attachment(String(b.attachment),b.id)}</span>)}</div> : <div className="grid grow place-items-center self-stretch rounded-xl border border-dashed border-erp-line text-sm text-erp-muted">No attachments for this profile.</div>

  const pageOfTab: Record<string, string> = { Deliveries: 'Deliveries', Invoices: 'Invoices', 'Purchase Invoices': 'Invoices', Payments: 'Payments', 'Products Supplied': 'Products', 'Purchase History': 'Stock Overview', Attendance: 'Attendance', Payslips: 'Weekly Payroll', 'Activity History': 'Activity Logs' }
  const activityTabs = key === 'clients' ? [...tabs.slice(1)].sort((a, b) => ['Deliveries','Payments','Invoices','Documents'].indexOf(a) - ['Deliveries','Payments','Invoices','Documents'].indexOf(b)) : tabs.slice(1)
  const activeTab = activityTabs.includes(tab) ? tab : activityTabs[0]
  const rel = activeTab ? relatedRows(activeTab) : undefined
  const PAGE = 4
  const currentPage = Math.min(tabPage[activeTab] ?? 1, Math.max(1, Math.ceil((activeTab === 'Purchase History' ? bought?.length ?? 0 : rel?.[1].length ?? 0) / PAGE)))
  const target = pageOfTab[activeTab]
  // the main button at the bottom follows the tab that is open, so every activity can be started from here
  const tabActions: Record<string, { label: string; icon: string; page: string; run: () => void; scan?: () => void }> = {
    ...(key === 'clients' ? { Deliveries: { label: 'Open Delivery', icon: 'plus', page: 'Deliveries', run: () => edit({ key: 'deliveries', party: id }) }, Invoices: { label: 'Create Invoice', icon: 'invoice', page: 'Invoices', run: () => edit({ key: 'invoices', party: id }), scan: () => edit({ key: 'invoices', party: id, scan: true }) } } : {}),
    ...(party ? { Payments: { label: 'Register Payment', icon: 'plus', page: 'Payments', run: () => edit({ key: 'payments', party: id }) } } : {}),
    ...(key === 'employees' ? { Attendance: { label: 'Record Attendance', icon: 'plus', page: 'Attendance', run: () => edit({ key: 'attendance', party: id, bulk: true }) } } : {}),
  }
  const tabAction = tabs.length > 1 ? tabActions[activeTab] ?? (key === 'clients' ? tabActions.Deliveries : undefined) : undefined
  const peopleKey = key === 'clients' || key === 'suppliers' || key === 'employees' || key === 'products' ? key : undefined
  const picture = peopleKey && original ? personPicture(original, peopleKey) : undefined
  const header = <>
    {back && <button type="button" className={`${flat} shrink-0`} aria-label="Back" title="Back" onClick={back}><Icon name="left"/></button>}
    {peopleKey === 'clients' ? <Initials name={original?.name} className="size-12 text-base"/> : picture ? <img src={picture} alt="" className="size-12 shrink-0 rounded-full object-cover"/> : <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-erp-bg text-erp-muted"><Icon name={listIcon[key] ?? 'doc'} className="size-5"/></span>}
    <div className="min-w-0 grow"><h2 className="truncate text-lg font-semibold leading-6 tracking-tight">{title === id ? `${modules[key].title} · ${id}` : title}</h2><p className="truncate text-sm text-erp-muted">{[title === id ? '' : id, (party ? '' : entry.email) ?? entry.sku ?? ''].filter(Boolean).join(' · ')}</p></div>
    {key !== 'products' && !['attendance', 'payroll', 'expenses', 'workshops', 'movements', 'categories'].includes(key) && <button type="button" className={`${button} !min-h-8 shrink-0 !rounded-full !px-3.5`} aria-pressed={showInfo} onClick={() => setShowInfo((v) => !v)}>Personal info</button>}
  </>
  const footer = <>
    <button type="button" className={button} onClick={close}>Close</button>
    <span className="ms-auto flex flex-wrap items-center justify-end gap-2">
      {(delivery || bill || payroll) && <button type="button" className={button} onClick={() => setPrint(true)}><Icon name="print"/> {payroll ? 'Payslip' : 'PDF Preview'}</button>}
      {mutable && <button type="button" className={button} onClick={() => edit({key,id})}><Icon name="edit" className="size-4"/>Edit {key === 'payroll' ? 'payroll line' : 'record'}</button>}
      {key === 'attendance' && advance && entry.employee ? <button type="button" className={button} onClick={() => advance(String(entry.employee), String(entry.date ?? ''))}><Icon name="wallet" className="size-4"/>Advance payment</button> : null}
      {key === 'products' && can('Deliveries') && <button type="button" className={primary} onClick={() => edit({ key: 'deliveries', product: id })}><Icon name="truck"/>Open delivery</button>}
      {delivery && !delivery.confirmed && <button className={primary} type="button" onClick={() => confirmDelivery(id)}><Icon name="check"/>Mark as delivered</button>}
      {bill && remaining(store,bill) > 0 && can('Payments') && <button type="button" className={primary} onClick={() => edit({ key:'payments',invoice:id })}><Icon name="plus"/>Register payment</button>}
      {key === 'stock' && can('Stock Movements') && <button type="button" className={primary} onClick={() => edit({ key:'movements',party:id })}><Icon name="plus"/>Stock movement</button>}
      {tabAction && can(tabAction.page) && (tabAction.scan ? <InvoiceMenu up className={primary} label={tabAction.label} onPick={(scan) => scan ? tabAction.scan?.() : tabAction.run()}/> : <button type="button" className={primary} onClick={tabAction.run}><Icon name={tabAction.icon}/>{tabAction.label}</button>)}
    </span>
  </>
  // Activities: one title, a tab per kind of record, each with its own pages and a button that opens the full page
  const activity = <div className={`flex min-h-[18rem] grow flex-col gap-3 ${showInfo ? 'mt-4 border-t border-erp-line pt-4 xl:mt-1 xl:border-t-0 xl:pt-0' : 'mt-1'}`}>
    <h3 className="text-base font-semibold">Activities</h3>
    <div className="flex items-center gap-2">
      <div role="group" aria-label="Activities" className="flex min-w-0 grow gap-1 rounded-xl bg-erp-bg p-1">{activityTabs.map((t) => <button type="button" key={t} aria-pressed={t === activeTab} className={`${detailTab} group flex !min-h-9 min-w-0 flex-1 items-center justify-center gap-2 ${t === activeTab ? `${selectedClass} hover:!bg-white` : 'text-erp-muted'}`} onClick={() => setTab(t)}><span aria-hidden="true" className={`size-2 shrink-0 rounded-full transition-colors group-hover:bg-black ${t === activeTab ? 'bg-black' : 'bg-[#C4C4C4]'}`}/><span className="truncate">{t}</span></button>)}</div>
      {target && can(target) && <button type="button" className={`${button} shrink-0`} onClick={() => goPage(target)}><Icon name="upRight" className="size-4"/>Open Full Page</button>}
    </div>
    <div className="flex grow flex-col gap-2">
      {rel ? (rel[1].length
        ? <>{relatedList(rel[0], rel[1].slice((currentPage - 1) * PAGE, currentPage * PAGE))}<div className="mt-auto"><Pager total={rel[1].length} page={currentPage} size={PAGE} onPage={(n) => setTabPage((p) => ({ ...p, [activeTab]: n }))}/></div></>
        : <div className="grid grow place-items-center rounded-xl border border-dashed border-erp-line text-sm text-erp-muted">Nothing here yet.</div>)
        : activeTab === 'Purchase History' ? (bought === null ? <p className="text-sm text-erp-muted">Loading…</p> : bought.length
          ? <>{bought.slice((currentPage - 1) * PAGE, currentPage * PAGE).map((b) => itemCard('stock', b.material, `${pretty(b.date)} · ${b.qty} ${b.unit} × ${cash(b.unitPrice)}`, <span className="grid shrink-0 justify-items-end gap-1"><strong className="text-sm">{cash(b.total)}</strong><PurchasePayment compact id={b.id} total={b.total} paid={b.paid} status={b.status} changed={(paid) => { setBought((r) => r?.map((x) => x.id === b.id ? { ...x, paid, status: round(x.total - paid) <= 0 ? 'Paid' : 'Partially Paid' } : x) ?? r); paidPurchase?.(id) }}/></span>))}<div className="mt-auto"><Pager total={bought.length} page={currentPage} size={PAGE} onPage={(n) => setTabPage((p) => ({ ...p, [activeTab]: n }))}/></div></>
          : <div className="grid grow place-items-center rounded-xl border border-dashed border-erp-line text-sm text-erp-muted">Nothing here yet.</div>)
        : documents}
    </div>
  </div>
  // a product: four numbers on top, then its picture on one side and everything we know about it on the other (no side card)
  const productView = key === 'products' && original ? (() => {
    const inStock = Number(original.stock) || 0, price = Number(original.price) || 0
    const onTheWay = store.deliveries.filter((d) => !d.confirmed).reduce((n, d) => n + d.lines.filter((l) => l.product === id).reduce((m, l) => m + l.qty, 0), 0)
    const colour = original.color ? <span className="inline-flex items-center justify-end gap-2"><i className="size-4 shrink-0 rounded-full border border-black/15" style={{ background: String(original.colorHex || '#9AA0A6') }}/>{String(original.color).startsWith('#') ? null : String(original.color)}</span> : null
    return <>
      <div className="pb-3"><Summary narrow entries={[['In stock',`${inStock} units`],['Unit price',cash(price)],['Stock value',cash(round(inStock * price))],['On the way',`${onTheWay} units`]]}/></div>
      <div className="flex flex-col gap-4 sm:flex-row">
        <ProductPicture src={personPicture(original, 'products')} className="aspect-square w-full sm:size-64 sm:w-64"/>
        <div className="min-w-0 grow">
          {rows([['Product ID',id],['REF',original.sku],['Product',original.baseName || original.name],['Colour',colour],['Status',<Badge value={String(original.status ?? 'None')}/>],['Category',original.category],['Suppliers',original.suppliers]])}
        </div>
      </div>
    </>
  })() : null
  // records without a profile of their own: the picture of the page on the left (the card picture, or the page icon), the main facts on its right and the other facts below, read from left to right
  const plainKeys: Key[] = ['attendance', 'payroll', 'expenses', 'workshops', 'movements', 'categories']
  const plainView = plainKeys.includes(key) ? (() => {
    const cut = key === 'workshops' ? 6 : Math.min(5, Math.ceil(mainEntries.length / 2))
    const art = key === 'workshops'
      ? <img src={`${import.meta.env.BASE_URL}workshop-card.png`} alt="" draggable={false} className="size-full select-none object-contain" onError={(e) => { e.currentTarget.hidden = true }}/>
      : <Icon name={listIcon[key] ?? 'doc'} className="size-20 text-erp-muted"/>
    return <>
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-2xl bg-[#f7f6f4] p-2 sm:w-72 sm:shrink-0">{art}</div>
        <div className="min-w-0 grow">{rows(mainEntries.slice(0, cut))}</div>
      </div>
      {mainEntries.length > cut && <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{mainEntries.slice(cut).map(([label, value]) => <div key={label} className="min-w-0 rounded-xl border border-erp-line bg-[#fafbfd] px-3.5 py-3"><dt className="text-xs text-erp-muted">{label}</dt><dd className="mt-1 break-words text-base font-semibold">{none(value)}</dd></div>)}</dl>}
    </>
  })() : null
  return <Drawer close={close} header={header} footer={footer} aside={showInfo && key !== 'products' ? sideCard : undefined}>
    <div className="flex min-h-full flex-col">
      {party && <div className="pb-3"><Summary narrow entries={key === 'clients' ? [['Total delivered',cash(profileDocs.filter((d) => d.confirmed).reduce((n,d) => n+amount(d),0))],['Total paid',cash(accountPaid)],['Outstanding balance',cash(Number(entry.balance))],['Delivery notes',profileDocs.length]] : [['Total purchases',cash(Number(entry.purchases) - storeBought + boughtTotal)],['Total paid',cash(accountPaid + boughtPaid)],['Outstanding balance',cash(Number(entry.balance) - Math.max(0, storeBought - storePaid) + Math.max(0, boughtTotal - boughtPaid))]]}/></div>}
      {party ? inline
        : delivery ? <>
          <div className="pb-3"><Summary narrow entries={[['Total',cash(amount(delivery))],['Paid',cash(deliveryPaid)],['Left to pay',cash(deliveryLeft)],['Status',delivery.confirmed ? 'Delivered' : 'On the way']]}/></div>
          <details open className="group pb-4"><summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 pb-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">Products<span className="rounded-full bg-erp-bg px-2 py-0.5 text-xs font-medium text-erp-muted">{delivery.lines.length}</span><Icon name="down" className="ms-auto size-4 transition-transform group-open:rotate-180"/></summary><div className="grid gap-2">{lines(delivery)}</div></details>
          {can('Payments') && <div className="grid gap-2 pb-4"><h3 className="flex items-center gap-2 text-sm font-semibold">Payments received<span className="rounded-full bg-erp-bg px-2 py-0.5 text-xs font-medium text-erp-muted">{deliveryPayments.length}</span></h3>{relatedList('payments', deliveryPayments)}</div>}
          {showInfo && <div className="xl:hidden">{rows(deliveryEntries)}</div>}
        </>
        : bill ? <>{inline}{bill.attachment && <div className="py-2">{attachment(bill.attachment,'Open scanned invoice')}</div>}{bill.links.length > 0 && can('Deliveries') && section('Linked Deliveries', bill.links.length, relatedList('deliveries', rowsFor(store,'deliveries').filter((r) => bill.links.includes(r.id))), true)}{can('Payments') && section('Allocated Payments', undefined, relatedList('payments', rowsFor(store,'payments').filter((r) => r.invoice === bill.id)), true)}</>
        : productView ?? <>{plainView ?? inline}{original?.fileUrl && key !== 'products' && <div className="py-2">{attachment(String(original.fileUrl),String(original.file ?? 'Open attachment'))}</div>}{key === 'stock' && can('Stock Movements') && section('Movement history', undefined, relatedList('movements', rowsFor(store,'movements').filter((r) => store.movements.some((m) => m.id === r.id && m.product === id))), true)}</>}
      {tabs.length > 1 && activity}
    </div>
  </Drawer>
}
