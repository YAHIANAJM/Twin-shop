import { useEffect, useRef, useState, type ReactNode } from 'react'
import { amount, cash, day, linked, nameOf, next, noteLeft, offset, paid, payerOf, pretty, remaining, roles, round, seed, status, stock, weekStart, type Entry, type Key, type Store } from './erpData'
import type { ServerPaging } from './erpUI'
import { Dashboard, FinancialChart, RangePicker, useRange } from './erpDashboard'
import Editor, { type EditState } from './erpEditor'
import { materialColumns, modules, navigation, pageForPath, pagePaths, rowsFor } from './erpModules'
import { useLocation, useNavigate } from 'react-router-dom'
import Logo from './Logo'
import UserMenu from './UserMenu'
import { useAuth } from './auth/AuthContext'
import { LanguageSwitch } from './i18n/LangContext'
import { locale } from './i18n/translate'
import ChangePassword from './auth/ChangePassword'
import UsersAdmin from './UsersAdmin'
import ProductTiles from './ProductTiles'
import PeopleCards, { type PeopleKind } from './PeopleCards'
import PeopleModal from './PeopleModal'
import PaymentReceipt from './PaymentReceipt'
import InvoiceSheet, { sheetOfBill } from './InvoicePreview'
import { personPicture } from './avatar'
import { deliverDelivery, listDeliveries, listMovements, mergeDeliveries, recentDeliveries, type DeliveryRow } from './deliveriesApi'
import { fetchPerson, lookupPeople, mergeRows, usePaged, usePeopleList, type PersonKind, type PersonRow } from './peopleApi'
import { ExportMenu, InvoiceMenu, PageHeader, QuickMenu, dark } from './erpToolbar'
import Toast from './erpToast'
import { PurchaseModal, PurchasesModal } from './MaterialPurchase'
import { listMaterials, type MaterialRow } from './materialsApi'
import { Badge, Drawer, Icon, Modal, Pager, Table, button, card, control, download, flat, primary } from './erpUI'

const everyPage = navigation.flatMap((group) => group.items)
const sectionFor = (page: string) => navigation.find((g) => g.items.some(([name]) => name === page))?.label ?? 'Overview'
const keyFor = (page: string) => everyPage.find(([name]) => page === name)?.[2] as Key | undefined
const reportKeys: Key[] = ['clients','deliveries','payments','suppliers','invoices','stock','movements','expenses','employees','attendance','payroll']
const finance = ['Invoices','Payments','Expenses','Financial Reports']
const workforce = ['Employees','Attendance','Weekly Payroll']
const adminOnly = ['Users & Permissions', 'Settings']
// Director / Admin sees everything. Assistants see everything except user management and settings (Director can change this in Users & Permissions).
const defaultAccess: Record<string, string[]> = { [roles[0]]: everyPage.map(([p]) => p), [roles[1]]: everyPage.map(([p]) => p).filter((p) => !adminOnly.includes(p)) }
type Detail = { key: Key; id: string }
const navSelected = 'rounded-lg bg-erp-action font-semibold text-erp-on-action shadow-sm'
const selectedClass = 'rounded-lg bg-white font-medium text-erp-text shadow-[0_1px_2px_rgba(0,0,0,.07)] ring-1 ring-black/[.04]'
const detailTab = 'min-h-11 rounded-md px-2.5 text-sm font-medium hover:bg-erp-bg'
export default function GarmentOS() {
  const [store, setStore] = useState(seed)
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
  const [detail, setDetail] = useState<Detail | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [noticeError, setNoticeError] = useState(false) // a red message (e.g. not enough stock)
  const [noticeStamp, setNoticeStamp] = useState(0)
  const [notification, setNotification] = useState(false)
  const [reportKey, setReportKey] = useState<Key>('invoices')
  const [type, setType] = useState('')
  // Stock Overview holds two things: our products and the materials bought from suppliers; one toggle switches the view
  const [stockView, setStockView] = useState<'products' | 'materials'>('products')
  const [purchase, setPurchase] = useState(false)
  const [purchasesOf, setPurchasesOf] = useState<{ id: string; name: string } | null>(null)
  const [attDate, setAttDate] = useState(day())
  const [week, setWeek] = useState(weekStart())
  const [confirm, setConfirm] = useState<{ title: string; body: string; run: () => void }>()
  const [workspace, setWorkspace] = useState('Twin Shop')
  const [notificationsRead, setNotificationsRead] = useState(false)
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
  const remote = {
    clients: usePeopleList('clients', keyFor(page) === 'clients' && allowed('Clients'), onRows('clients')),
    suppliers: usePeopleList('suppliers', keyFor(page) === 'suppliers' && allowed('Suppliers'), onRows('suppliers')),
    employees: usePeopleList('employees', keyFor(page) === 'employees' && allowed('Employees'), onRows('employees')),
    products: usePeopleList('products', keyFor(page) === 'products' && allowed('Products'), onRows('products')),
  }
  const materialsList = usePaged<MaterialRow>((p) => listMaterials(p), keyFor(page) === 'stock' && stockView === 'materials' && allowed('Stock Overview'), () => undefined)
  const deliveriesList = usePaged<DeliveryRow>(
    (p) => listDeliveries({ ...p, from: pageRange.range === 'All Time' ? '' : pageRange.from, to: pageRange.range === 'All Time' ? '' : pageRange.to }),
    keyFor(page) === 'deliveries' && allowed('Deliveries'),
    (rows) => setStore((s) => ({ ...s, deliveries: mergeDeliveries(s.deliveries, rows) })),
    `${pageRange.range}|${pageRange.from}|${pageRange.to}`)
  // the recent deliveries (with their lines) feed the dashboard, client profiles and invoice linking
  useEffect(() => {
    if (['Deliveries', 'Invoices', 'Payments', 'Clients', 'Dashboard', 'Financial Reports'].some(allowed)) recentDeliveries().then((rows) => setStore((s) => ({ ...s, deliveries: mergeDeliveries(s.deliveries, rows) }))).catch(() => { /* the page shows its own error */ })
  }, [])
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
    setStore({ ...updated, logs: [{ id: next(updated.logs, 'LOG'), name: event, detail, by: `${meName} (${me.id})`, date: day() }, ...updated.logs] })
    setEdit(null)
    if (event.startsWith('Delivery')) deliveriesList.reload() // the list page shows what the server now holds
    announce(`${event} · ${detail}`)
  }
  function personSaved(kind: PersonKind, row: PersonRow, created: boolean) {
    const noun = { clients: 'Client', suppliers: 'Supplier', employees: 'Employee', products: 'Product' }[kind]
    const event = `${noun} ${created ? 'created' : 'updated'}`
    setStore((s) => ({ ...s, [kind]: mergeRows(s[kind], [row]), logs: [{ id: next(s.logs, 'LOG'), name: event, detail: row.name, by: `${meName} (${me.id})`, date: day() }, ...s.logs] }))
    setEdit(null); remote[kind].reload(); announce(`${event} · ${row.name}`)
  }
  async function viewDetail(k: Key, id: string) {
    if (!allowed(modules[k].title)) return
    // the short list has no details: load the full record before opening it
    if (k in remote && (store[k as PersonKind].find((c) => c.id === id) as PersonRow | undefined)?.version == null) {
      const full = await fetchPerson(k as PersonKind, id).catch(() => undefined)
      if (full) setStore((s) => ({ ...s, [k]: mergeRows(s[k as PersonKind], [full]) }))
    }
    setSearchOpen(false); setDetail({ key: k, id })
  }
  function editFromDetail(value: EditState) { setDetail(null); setEdit(value) }
  function confirmDelivery(id: string) {
    const d = store.deliveries.find((n) => n.id === id)
    if (!d || d.confirmed) return
    setDetail(null)
    setConfirm({ title: `Mark delivery ${id} as delivered?`, body: 'The goods are handed over: the quantities leave stock now. A delivered delivery cannot be edited, and its payment status still follows the linked invoice.', run: async () => {
      try {
        const r = await deliverDelivery(id)
        const levels = new Map(r.stock.map((x) => [x.id, x.stock]))
        commit({ ...store, products: store.products.map((p) => levels.has(p.id) ? { ...p, stock: levels.get(p.id)! } : p), deliveries: store.deliveries.map((n) => n.id === id ? r.row : n) }, 'Delivery confirmed', id)
        deliveriesList.reload()
        setDetail({ key: 'deliveries', id })
      } catch (e) { announce(e instanceof Error ? e.message : 'The delivery could not be confirmed.', true) }
    } })
  }
  const payroll = store.payroll.filter((p) => p.week === week)
  const payrollState = String(payroll[0]?.status ?? 'Not calculated')
  const weekAttendance = store.attendance.filter((a) => String(a.date) >= week && String(a.date) <= offset(6,week))
  function calculate() {
    if (!weekAttendance.some((a) => a.approval === 'Approved')) { announce('Approve attendance for this week before calculating payroll.', true); return }
    if (payrollState === 'Approved' || payrollState === 'Locked') return
    const rows: Entry[] = [...store.payroll.filter((p) => p.week !== week)]
    for (const employee of store.employees.filter((p) => p.status === 'Active')) {
      const records = weekAttendance.filter((a) => a.employee === employee.id && a.approval === 'Approved')
      const days = records.filter((a) => ['Present','Late'].includes(String(a.status))).length
      const base = round(days * Number(employee.rate))
      const overtime = round(records.reduce((n, a) => n + Number(a.overtime), 0) * Number(employee.rate) / 8 * 1.5)
      const prior = payroll.find((p) => p.employee === employee.id)
      const bonus = Number(prior?.bonus ?? 0), deduction = Number(prior?.deduction ?? 0)
      rows.push({ id: next(rows,'PRL'), week, employee: employee.id, name: employee.name, days, base, overtime, bonus, deduction, net: round(base + overtime + bonus - deduction), status: 'Draft' })
    }
    commit({ ...store, payroll: rows },'Payroll calculated',pretty(week))
  }
  function payrollTransition(target: 'Approved' | 'Locked') {
    if (target === 'Approved' && payroll.some((p) => Number(p.net) < 0)) { announce('Review deductions before approving payroll.', true); return }
    if (target === 'Approved' && weekAttendance.some((a) => a.approval !== 'Approved')) { announce('Approve all attendance records for this week before approving payroll.', true); return }
    setConfirm({title:`${target === 'Approved' ? 'Approve' : 'Lock'} weekly payroll?`, body: target === 'Locked' ? 'The payroll and attendance records for this week will no longer be editable.' : 'Review each employee’s net salary before approval.',run: () => commit({...store,payroll:store.payroll.map((p) => p.week === week ? {...p,status:target} : p)},`Payroll ${target.toLowerCase()}`,pretty(week))})
  }
  function approveDate() {
    if (store.payroll.some((p) => ['Approved','Locked'].includes(String(p.status)) && attDate >= String(p.week) && attDate <= offset(6,String(p.week)))) { announce('This payroll week is already approved or locked.', true); return }
    setConfirm({ title: 'Approve attendance?', body: `All records for ${pretty(attDate)} will be approved.`, run: () => commit({...store,attendance:store.attendance.map((r) => r.date === attDate ? {...r,approval:'Approved'} : r), payroll: store.payroll.filter((p) => p.status !== 'Draft' || attDate < String(p.week) || attDate > offset(6,String(p.week)))},'Attendance approved',pretty(attDate)) })
  }
  // The time filter works on pages whose table has a date column (not Attendance / Payroll, which have their own date pickers).
  const dateKey = key && !['attendance', 'payroll', 'users', 'logs'].includes(key) ? modules[key].columns.find((c) => c.type === 'date')?.key : undefined
  const people = key === 'clients' || key === 'suppliers' || key === 'employees' || key === 'products' ? key as PeopleKind : undefined
  const remoteKind = key === 'products' ? 'products' as const : people
  const list = key === 'deliveries' ? deliveriesList : remoteKind ? remote[remoteKind] : undefined
  const mainRows = key ? (list ? rowsFor({ ...store, [key]: list.items }, key) : rowsFor(store,key)).filter((r) => key === 'attendance' ? type === 'Calendar' || r.date === attDate : key === 'payroll' ? r.week === week : (!type || r.type === type) && (!dateKey || pageRange.includes(r[dateKey]))) : []
  const eligibleReports = reportKeys.filter((k) => allowed(modules[k].title))
  const activeReport = eligibleReports.includes(reportKey) ? reportKey : eligibleReports[0]
  const reportRows = activeReport ? rowsFor(store,activeReport).filter((r) => r.date ? reportRange.includes(r.date) : r.week ? reportRange.includes(r.week) : true) : []
  const searchPages = everyPage.filter(([n]) => allowed(n) && n.toLowerCase().includes(search.toLowerCase().trim()))
  const hits = search.trim() ? (['clients','suppliers','products','deliveries','invoices','employees'] as Key[]).filter((k) => allowed(modules[k].title)).flatMap((k) => rowsFor(store,k).filter((r) => `${r.id} ${r.name ?? r.client ?? r.party ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())).map((r) => ({ k, r }))).slice(0, 9) : []
  const moduleHeading = key ? modules[key] : undefined
  const viewToggle = people ? <div role="group" aria-label="View" className="inline-flex shrink-0 rounded-lg bg-[#f1f1f1] p-0.5">{([['list','list','List'],['cards','cards','Cards']] as const).map(([v,icon,label]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium ${view === v ? 'bg-white text-erp-text shadow-sm ring-1 ring-black/5' : 'text-erp-muted hover:text-erp-text'}`}><Icon name={icon} className="size-4"/>{label}</button>)}</div> : undefined
  // the document-type switch (All / Client / Supplier, Daily / Calendar) sits in the table's search row, styled like Cards / List
  const typeOptions: [string, string][] | undefined = key === 'payments' ? [['','All'],['Sales','Client Payments'],['Purchase','Supplier Payments']] : key === 'attendance' ? [['','Daily attendance'],['Calendar','Calendar']] : undefined
  const typeToggle = typeOptions ? <div role="group" aria-label="Document type" className="inline-flex shrink-0 rounded-lg border border-erp-line bg-white p-0.5">{typeOptions.map(([v,label]) => <button key={label} type="button" aria-pressed={type === v} onClick={() => setType(v)} className={`inline-flex min-h-8 items-center rounded-md px-2.5 text-sm font-medium ${type === v ? 'bg-[#2B2B2B] text-white' : 'text-erp-muted hover:bg-erp-bg'}`}>{label}</button>)}</div> : undefined
  const server: ServerPaging | undefined = list ? { query: list.q, filter: list.status, total: list.total, page: list.page, size: list.size, choices: key === 'deliveries' ? ['On the way', 'Delivered'] : key === 'products' ? ['In stock', 'Out of stock', 'Active', 'Inactive'] : ['Active', 'Inactive'], allLabel: key === 'deliveries' ? 'All delivery status' : key === 'products' ? 'All stock status' : undefined, loading: list.loading, skeleton: list.skeleton, onPage: list.onPage, onSize: list.onSize, onQuery: list.onQuery, onFilter: list.onFilter } : undefined
  const materialsServer: ServerPaging = { query: materialsList.q, filter: '', total: materialsList.total, page: materialsList.page, size: materialsList.size, choices: [], loading: materialsList.loading, skeleton: materialsList.skeleton, onPage: materialsList.onPage, onSize: materialsList.onSize, onQuery: materialsList.onQuery, onFilter: () => undefined }
  const onMaterials = key === 'stock' && stockView === 'materials'
  const stockToggle = <div role="group" aria-label="Inventory" className="inline-flex shrink-0 rounded-lg border border-erp-line bg-white p-0.5">{(['products', 'materials'] as const).map((v) => <button key={v} type="button" aria-pressed={stockView === v} onClick={() => setStockView(v)} className={`inline-flex min-h-8 items-center rounded-md px-2.5 text-sm font-medium ${stockView === v ? 'bg-[#2B2B2B] text-white' : 'text-erp-muted hover:bg-erp-bg'}`}>{v === 'products' ? 'Products' : 'Materials'}</button>)}</div>
  const today = new Intl.DateTimeFormat(locale(),{weekday:'short',month:'short',day:'numeric'}).format(new Date())

  return <div className="min-h-dvh bg-shell text-erp-text">
    <div id="erp-workspace" className={`bg-shell lg:grid lg:min-h-dvh lg:gap-3 lg:p-3 lg:transition-[grid-template-columns] lg:duration-200 ${narrow ? 'lg:grid-cols-[72px_minmax(0,1fr)]' : 'lg:grid-cols-[244px_minmax(0,1fr)]'}`}>
      <aside className={`sticky top-0 z-30 flex flex-col bg-shell max-lg:border-b max-lg:border-erp-line lg:top-3 lg:h-[calc(100dvh-1.5rem)]`} aria-label="Twin Shop workspace">
        <div className="shrink-0 p-2 lg:p-0">
          <div className={`flex items-center gap-2 rounded-xl border border-erp-line bg-white p-1.5 ${narrow ? 'lg:flex-col' : ''}`}>
            <button type="button" aria-label="Twin Shop home" className="flex min-h-10 min-w-0 items-center gap-2.5 rounded-lg text-start" onClick={() => go('Dashboard')}><Logo/><span className={narrow ? 'lg:hidden' : 'min-w-0'}><strong className="block text-[15px] leading-[18px] tracking-[-0.03em]">Twin Shop</strong><span className="block truncate text-xs leading-4 text-erp-muted">Every Process. One Platform.</span></span></button>
            <button type="button" className={`${flat} ms-auto !size-9 lg:hidden`} aria-label={mobile ? 'Close navigation' : 'Open navigation'} aria-expanded={mobile} onClick={() => setMobile(!mobile)}><Icon name={mobile ? 'close' : 'panel'}/></button>
            <button type="button" aria-label={narrow ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!narrow} className={`${flat} hidden !size-8 lg:grid ${narrow ? '' : 'ms-auto'}`} onClick={() => setCollapsed(!collapsed)}><Icon name="panel" className="size-4"/></button>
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
            <div className="relative"><button type="button" className={flat} aria-label="Notifications" aria-expanded={notification} onClick={() => {setNotification(!notification);setNotificationsRead(true)}}><span className="relative"><Icon name="bell"/>{!notificationsRead && <span className="absolute top-0 end-0 size-2 rounded-full border border-white bg-erp-amber"/>}</span></button>
              {notification && <div className={`absolute top-full end-0 z-30 w-64 p-3 ${card} shadow-lg`}><h2 className="mb-2 text-sm font-semibold">Notifications</h2>{!preview ? <><p className="text-sm text-erp-muted">{store.products.filter((p) => stock(store,p.id) - Number(p.reserved) < Number(p.minimum)).length} products below minimum stock.</p><button type="button" className={`${button} mt-2`} onClick={() => go('Stock Overview')}>Review stock</button></> : <p className="text-sm text-erp-muted">No notifications for assistant accounts.</p>}</div>}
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
          : moduleHeading && key && allowed(page) ? <div className="grid gap-4">
            <PageHeader title={moduleHeading.title} description={moduleHeading.description} actions={<>
              {key === 'stock' && stockToggle}
              {dateKey && <RangePicker state={pageRange} withAll/>}
              {key !== 'users' && (onMaterials ? <ExportMenu name="Materials" rows={materialsList.items} columns={materialColumns}/> : <ExportMenu name={moduleHeading.title} rows={mainRows} columns={moduleHeading.columns}/>)}
              {key === 'attendance' && <><button className={button} type="button" onClick={() => setEdit({ key, date: attDate, bulk:true })}>Bulk entry</button><button type="button" className={button} onClick={approveDate} disabled={!store.attendance.some((a) => a.date === attDate && a.approval !== 'Approved')}>Approve day</button></>}
              {moduleHeading.add && key === 'invoices' && <InvoiceMenu className={dark} label={moduleHeading.add} onPick={(scan) => setEdit({ key, scan })}/>}
              {moduleHeading.add && key === 'stock' && <button type="button" className={dark} onClick={() => onMaterials ? setPurchase(true) : setEdit({ key: 'products', adjust: true })}><Icon name="plus" className="size-4"/>{onMaterials ? 'Record purchase' : 'Add product'}</button>}
              {moduleHeading.add && key !== 'users' && key !== 'invoices' && key !== 'stock' && <button type="button" className={dark} onClick={() => setEdit({ key, date: key === 'attendance' ? attDate : undefined })}><Icon name="plus" className="size-4"/>{moduleHeading.add}</button>}
            </>}/>
            {list?.error && <p role="alert" className="rounded-lg bg-[#fcebed] p-3 text-sm font-medium text-[#903546]">{list.error}</p>}
            {key === 'products' && <ProductTiles products={store.products}/>}
            {onMaterials && <Summary entries={[['Materials',materialsList.total],['Value on this page',cash(materialsList.items.reduce((n,r) => n + Number(r.value),0))]]}/>}
            {key === 'stock' && !onMaterials && <Summary entries={[['Stock valuation',cash(mainRows.reduce((n,r) => n + Number(r.valuation),0))],['Products tracked',mainRows.length],['Out of stock',mainRows.filter((r) => r.status === 'Out of stock').length]]}/>}
            {key === 'expenses' && <Summary entries={[['Month to date',cash(store.expenses.filter((e) => String(e.date).slice(0,7) === day().slice(0,7)).reduce((n,e) => n + Number(e.total),0))],['Paid expenses',cash(mainRows.filter((e) => e.status === 'Paid').reduce((n,e) => n+Number(e.total),0))],['Unpaid expenses',cash(mainRows.filter((e) => e.status === 'Unpaid').reduce((n,e) => n+Number(e.total),0))]]}/>}
            {key === 'deliveries' && <Summary entries={[['Deliveries',deliveriesList.total],['On this page',mainRows.length],['Value on this page',cash(mainRows.reduce((n,r) => n + Number(r.total),0))]]}/>}
            {(key === 'invoices' || key === 'payments') && <><Summary entries={key === 'payments' ? [['Payments recorded',mainRows.length],['Total received',cash(mainRows.filter((p) => p.type === 'Sales').reduce((n,p)=> n+Number(p.total),0))],['Total paid to suppliers',cash(mainRows.filter((p) => p.type === 'Purchase').reduce((n,p)=> n+Number(p.total),0))]] : [['Invoice value',cash(mainRows.reduce((n,p)=>n+Number(p.total),0))],['Allocated payments',cash(mainRows.reduce((n,p)=>n+Number(p.paid),0))],['Outstanding balance',cash(mainRows.reduce((n,p)=>n+Number(p.balance),0))]]}/></>}
            {key === 'attendance' && <><div className="flex flex-wrap items-center gap-2"><input type="date" aria-label="Attendance date" className={`${control} !w-auto`} value={attDate} onChange={(e) => e.target.value && setAttDate(e.target.value)}/></div>{type === 'Calendar' && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">{Array.from({length:7},(_,i) => offset(i-3,attDate)).map((d) => <button type="button" className={`${card} min-h-16 px-3 text-start text-sm hover:border-erp-primary`} key={d} onClick={() => {setAttDate(d);setType('')}}><strong>{pretty(d)}</strong><span className="block text-erp-muted">{store.attendance.filter((a) => a.date === d).length} records</span></button>)}</div>}<Summary entries={['Present','Late','Absent','On Leave'].map((s) => [s,mainRows.filter((r) => r.status === s).length])}/></>}
            {key === 'payroll' && <><div className={`${card} flex flex-wrap items-end gap-2 p-3`}><label className="grid gap-1 text-sm font-medium">Week starting<input aria-label="Payroll week" type="date" className={control} value={week} onChange={(e) => {
              if (e.target.value) { const date = new Date(`${e.target.value}T12:00:00`); setWeek(offset(-((date.getDay()+6)%7),e.target.value)) }
            }}/></label><button className={button} type="button" onClick={() => { go('Attendance');setAttDate(week);setType('Calendar') }}>Review Attendance</button><button className={primary} type="button" onClick={calculate} disabled={['Approved','Locked'].includes(payrollState)}>Calculate</button><button className={button} type="button" onClick={() => payrollTransition('Approved')} disabled={payrollState !== 'Draft'}>Approve</button><button className={button} type="button" onClick={() => payrollTransition('Locked')} disabled={payrollState !== 'Approved'}>Lock</button><button className={button} type="button" disabled={payrollState !== 'Locked'} onClick={() => download(`payroll-${week}`,payroll,modules.payroll.columns)}><Icon name="download"/>Export</button></div><Summary entries={[['Workflow state',payrollState],['Approved attendance',weekAttendance.filter((r) => r.approval === 'Approved').length],['Net pay',cash(payroll.reduce((n,r) => n+Number(r.net),0))]]}/></>}
            {onMaterials ? <Table key="materials" name="Materials" rows={materialsList.items} columns={materialColumns} server={materialsServer} menu={(r) => [{ label: 'View purchases', icon: 'eye', run: () => setPurchasesOf({ id: r.id, name: String(r.name) }) }]} action={(r) => setPurchasesOf({ id: r.id, name: String(r.name) })}/> : key === 'users' ? <UsersAdmin currentCode={me.id}/> : people && view === 'cards' ? <PeopleCards key={key} kind={people} name={moduleHeading.title} rows={mainRows} open={(id) => viewDetail(key,id)} server={server} toolbar={viewToggle}/> : <Table key={`${key}-${type}`} name={moduleHeading.title} rows={mainRows} columns={moduleHeading.columns} avatar={remoteKind} menu={key === 'products' ? (r) => [{ label: 'View details', icon: 'eye', run: () => viewDetail('products', r.id) }, { label: 'Edit', icon: 'edit', run: () => setEdit({ key: 'products', id: r.id }) }] : undefined} server={server} toolbar={viewToggle ?? typeToggle} action={(r) => viewDetail(key,r.id)}/>}
            {key === 'expenses' && <div className={card}><div className="p-4"><h2 className="font-semibold">Expenses by category</h2></div><div className="grid gap-2 px-4 pb-4 sm:grid-cols-2">{Array.from(new Set(mainRows.map((r) => String(r.category)))).map((category) => <div key={category} className="flex justify-between gap-2 rounded-lg bg-erp-bg p-3 text-sm"><span>{category}</span><strong>{cash(mainRows.filter((r) => r.category === category).reduce((n,r) => n+Number(r.total),0))}</strong></div>)}</div><div className="p-4"><h2 className="font-semibold">Monthly expense trend and revenue</h2></div><FinancialChart store={store} from={offset(-29)} to={day()}/></div>}
            {key === 'users' && <section className={`${card} p-4`}><h2 className="font-semibold">Module access for assistants</h2><p className="my-2 text-sm text-erp-muted">Preview default for Assistants without a personal list. Each person's real pages are chosen when you invite them, or by clicking their row above. The Director / Admin always has full access.</p><select aria-label="Configure permissions for role" value={permissionRole} onChange={(e) => setPermissionRole(e.target.value)} className={`${control} !w-auto`}>{roles.slice(1).map((r) => <option key={r}>{r}</option>)}</select><div className="mt-2 grid sm:grid-cols-2 xl:grid-cols-3">{everyPage.filter(([n]) => !['Users & Permissions','Settings'].includes(n)).map(([n]) => <label key={n} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={access[permissionRole].includes(n)} onChange={() => setAccess((old) => ({...old,[permissionRole]: old[permissionRole].includes(n) ? old[permissionRole].filter((p) => p !== n) : [...old[permissionRole], n]}))}/>{n}</label>)}</div></section>}
          </div> : page === 'Financial Reports' && allowed(page) ? <div className="grid gap-4">
            <PageHeader title="Financial Reports" description="Analyze commercial, inventory, expense, and workforce records." actions={<><RangePicker state={reportRange}/>{activeReport && <ExportMenu name={`${modules[activeReport].title} report`} rows={reportRows} columns={modules[activeReport].columns}/>}</>}/>
            <div className="flex flex-wrap gap-2"><select aria-label="Report type" value={activeReport || ''} className={`${control} !w-auto`} onChange={(e) => setReportKey(e.target.value as Key)}>{eligibleReports.map((k) => <option key={k} value={k}>{modules[k].title} Report</option>)}</select>{activeReport && <button type="button" className={button} onClick={() => setDetail({key:activeReport,id:'__report'})}><Icon name="print"/>PDF Preview</button>}</div>
            {activeReport ? <><Summary entries={[['Records in report',reportRows.length],['Selected range',`${pretty(reportRange.from)} – ${pretty(reportRange.to)}`]]}/>{finance.every((p) => allowed(p)) && <section className={`${card} pt-4`}><h2 className="px-5 pb-2 font-semibold">Revenue vs Expenses</h2><FinancialChart store={store} from={reportRange.from} to={reportRange.to}/></section>}<Table key={activeReport} name={`${modules[activeReport].title} report`} rows={reportRows} columns={modules[activeReport].columns} action={(r) => viewDetail(activeReport,r.id)}/></> : <p className={`${card} p-4 text-sm`}>No report modules are available for this role.</p>}
          </div> : page === 'Settings' && allowed(page) ? <div className="grid gap-4"><PageHeader title="Settings" description="Manage workspace preferences for this preview."/><form className={`${card} grid max-w-xl gap-3 p-4`} onSubmit={(e) => {e.preventDefault();const value=String(new FormData(e.currentTarget).get('workspace') ?? '').trim();if(value){setWorkspace(value);commit(store,'Workspace updated',value)}}}><label className="grid gap-1 text-sm font-medium">Workspace name<input name="workspace" defaultValue={workspace} required className={control}/></label><p className="text-sm text-erp-muted">Currency: DH · Standard workweek: five days. Sample records and edits reset on reload.</p><button className={`${primary} w-fit`} type="submit">Save preferences</button></form></div>
          : <><PageHeader title="No module access" description="Ask the Director / Admin to grant you access to a module."/></>}
          <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-erp-line pt-3 text-sm text-erp-muted"><span>{today} · {meName}</span></footer>
        </main>
      </div>
    </div>
    {searchOpen && <Modal title="Search workspace" close={() => setSearchOpen(false)}><input autoFocus aria-label="Search pages and records" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a page, client, invoice, or product…" className={control}/><div className="mt-2 max-h-72 overflow-y-auto">{hits.map(({k,r}) => <button type="button" key={`${k}-${r.id}`} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-start text-sm hover:bg-erp-bg" onClick={() => viewDetail(k,r.id)}><Icon name="doc"/>{r.id} · {r.name ?? r.client ?? r.party ?? modules[k].title}</button>)}{searchPages.slice(0,9).map(([name,icon]) => <button type="button" key={name} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-start text-sm hover:bg-erp-bg" onClick={() => go(name)}><Icon name={icon}/>{name}</button>)}{!searchPages.length && !hits.length && <p className="px-2 py-4 text-sm text-erp-muted">No results found.</p>}</div></Modal>}
    {changingPassword && <ChangePassword close={() => setChangingPassword(false)}/>}
    {edit && (edit.key === 'clients' || edit.key === 'suppliers' || edit.key === 'employees' || edit.key === 'products' ? <PeopleModal key={`${edit.key}-${edit.id ?? 'new'}`} kind={edit.key} adjust={edit.adjust} products={store.products} row={edit.id ? store[edit.key].find((c) => c.id === edit.id) as PersonRow | undefined : undefined} close={() => setEdit(null)} saved={(r, created) => personSaved(edit.key as PersonKind, r, created)}/> : <Editor key={`${edit.key}-${edit.id ?? 'new'}-${edit.party ?? ''}-${(edit.links ?? []).join()}`} notify={(t) => announce(t, true)} store={store} edit={edit} workspace={workspace} close={() => setEdit(null)} commit={commit}/>)}
    {detail && (detail.id === '__report' && activeReport ? <Modal print title={`${modules[activeReport].title} Report`} close={() => setDetail(null)}><p className="mb-3 text-sm">{pretty(reportRange.from)} – {pretty(reportRange.to)} · {workspace}</p><Table compact name="Print report" rows={reportRows} columns={modules[activeReport].columns}/><button className={`${primary} mt-3 print:hidden`} type="button" onClick={() => window.print()}><Icon name="print"/>Print / Save PDF</button></Modal> : <RecordDetail key={`${detail.key}-${detail.id}`} goPage={go} detail={detail} store={store} workspace={workspace} can={allowed} close={() => setDetail(null)} edit={editFromDetail} open={viewDetail} confirmDelivery={confirmDelivery}/>)}
    {confirm && <Modal title={confirm.title} close={() => setConfirm(undefined)}><p className="text-sm text-erp-muted">{confirm.body}</p><div className="mt-4 flex justify-end gap-2"><button type="button" className={button} onClick={() => setConfirm(undefined)}>Cancel</button><button type="button" className={primary} onClick={() => { const run = confirm.run;setConfirm(undefined);run() }}>Confirm</button></div></Modal>}
    {purchase && <PurchaseModal suppliers={store.suppliers} close={() => setPurchase(false)} saved={(code, material) => { setPurchase(false); materialsList.reload(); announce(`Purchase recorded · ${code} · ${material}`) }}/>}
    {purchasesOf && <PurchasesModal code={purchasesOf.id} name={purchasesOf.name} close={() => setPurchasesOf(null)}/>}
    <Toast text={notice} error={noticeError} stamp={noticeStamp} close={() => setNotice('')}/>
  </div>
}

function Heading({ title, description }: { title: string; description: string }) {
  return <div><h1 className="text-[30px] leading-tight font-semibold tracking-[-0.055em] sm:text-[34px]">{title}</h1><p className="mt-1.5 text-sm text-erp-muted">{description}</p></div>
}
function Summary({ entries, narrow = false }: { entries: [string, ReactNode][]; narrow?: boolean }) {
  return <div className={`grid gap-2.5 sm:grid-cols-2 ${narrow ? '' : 'xl:grid-cols-4'}`}>{entries.map(([label,value]) => <section key={label} className={`${card} p-3.5`}><h3 className="text-sm text-erp-muted">{label}</h3><p className="mt-1 text-lg font-semibold tracking-tight">{value}</p></section>)}</div>
}

function RecordDetail({ detail, store, workspace, close, edit, open, confirmDelivery, can, goPage }: {
  goPage: (name: string) => void; detail: Detail; store: Store; workspace: string; close: () => void; edit: (e: EditState) => void; open: (key: Key, id: string) => void; confirmDelivery: (id: string) => void; can: (page: string) => boolean
}) {
  const { key, id } = detail
  const [print, setPrint] = useState(false)
  const [tab, setTab] = useState('')
  const [tabPage, setTabPage] = useState<Record<string, number>>({})
  const [showInfo, setShowInfo] = useState(true) // the client / record details card beside the panel
  const entry = rowsFor(store,key).find((r) => r.id === id)
  const original = (store[key === 'stock' ? 'products' : key] as Entry[]).find((r) => r.id === id)
  if (!entry) return <Modal title="Record not found" close={close}><p className="text-sm text-erp-muted">This record is no longer available.</p></Modal>
  const delivery = key === 'deliveries' ? store.deliveries.find((d) => d.id === id) : undefined
  const bill = key === 'invoices' ? store.invoices.find((b) => b.id === id) : undefined
  const payment = key === 'payments' ? store.payments.find((p) => p.id === id) : undefined
  const payroll = key === 'payroll'
  const party = key === 'clients' || key === 'suppliers'
  const profileBill = party ? store.invoices.filter((b) => b.party === id) : []
  const profileDocs = party ? store.deliveries.filter((d) => d.party === id) : []
  const accountPaid = round(profileBill.reduce((n,b) => n+paid(store,b),0) + profileDocs.filter((d) => !linked(store, d.id)).reduce((n,d) => n + (amount(d) - noteLeft(store, d)),0))
  const title = String(entry.name ?? entry.description ?? id)
  const docTitle = delivery ? 'Delivery' : bill ? `${bill.type} Invoice` : 'Employee Payslip'
  const tabs = key === 'clients' ? ['Overview', ...(can('Deliveries') ? ['Deliveries'] : []), ...(can('Invoices') ? ['Invoices','Documents'] : []), ...(can('Payments') ? ['Payments'] : []), ...(can('Activity Logs') ? ['Activity History'] : [])]
    : key === 'suppliers' ? ['Overview', ...(can('Stock Movements') ? ['Purchase History'] : []), ...(can('Invoices') ? ['Purchase Invoices'] : []), ...(can('Payments') ? ['Payments'] : [])]
    : key === 'employees' ? ['Overview', ...(can('Attendance') ? ['Attendance'] : []), ...(can('Weekly Payroll') ? ['Payslips'] : []), 'Documents'] : ['Overview']
  const info = (entries: [string, ReactNode][]) => <dl className="grid gap-3 rounded-xl border border-erp-line bg-[#fafbfd] p-4 sm:grid-cols-2">{entries.map(([label,value]) => <div key={label} className="min-w-0"><dt className="text-sm text-erp-muted">{label}</dt><dd className="mt-0.5 break-words text-sm font-medium">{value || '—'}</dd></div>)}</dl>
  const attachment = (url: string, label = 'Open attachment') => <a className={button} href={url} target="_blank" rel="noreferrer"><Icon name="doc"/>{label}</a>
  const lineTable = (d: NonNullable<typeof delivery>) => <Table compact name="Delivery products" rows={d.lines.map((l, i) => ({id:`${i+1}`,product:nameOf(store,l.product),sku:store.products.find((p) => p.id === l.product)?.sku,qty:l.qty,price:l.price,total:round(l.qty*l.price)}))} columns={[{key:'sku',label:'REF'},{key:'product',label:'Product'},{key:'qty',label:'Quantity'},{key:'price',label:'Unit price',type:'cash'},{key:'total',label:'Line total',type:'cash'}]}/>
  if (print && bill) return <Modal key="print" wide print title={`${docTitle} · ${id}`} close={() => setPrint(false)}><InvoiceSheet data={sheetOfBill(store, workspace, bill)}/></Modal>
  if (print) return <Modal key="print" title={`${docTitle} · ${id}`} close={() => setPrint(false)} print>
    <div className="grid gap-4"><div className="flex items-center gap-2.5"><Logo/><div><p className="font-semibold text-erp-primary">{workspace}</p><p className="text-sm text-erp-muted">Twin Shop</p></div></div>
      {delivery ? <>{info([['Client',nameOf(store,delivery.party)],['Delivery date',pretty(delivery.date)],['Delivery no.',delivery.id],['Delivery status',delivery.confirmed ? 'Delivered' : 'On the way']])}{lineTable(delivery)}{info([['Discount',`${delivery.discount}%`],['Delivery total',cash(amount(delivery))],['Notes',delivery.notes],['Related invoice',linked(store,id)?.id]])}<p className="text-sm text-erp-muted">A delivery is not proof of payment.</p></>
        : bill ? info([['Account',nameOf(store,bill.party)],['Invoice date',pretty(bill.date)],['Due date',pretty(bill.due)],['Linked delivery notes',bill.links.join(', ')],['Invoice total',cash(bill.total)],['Amount paid',cash(paid(store,bill))],['Outstanding balance',cash(remaining(store,bill))],['Payment status',status(store,bill)]])
        : info(modules.payroll.columns.map((c) => [c.label,c.type === 'cash' ? cash(Number(entry[c.key])) : entry[c.key]]))}
      <button type="button" className={`${primary} w-fit print:hidden`} onClick={() => window.print()}><Icon name="print"/>Print / Save PDF</button>
    </div>
  </Modal>

  const mutable = !['logs','payments','movements','stock'].includes(key) && (!delivery || !delivery.confirmed) && (!payroll || entry.status === 'Draft')
  const iconFor = (label: string) => /phone/i.test(label) ? 'phone' : /e-?mail/i.test(label) ? 'mail' : /address/i.test(label) ? 'pin' : /time/i.test(label) ? 'clock' : /date|week|due/i.test(label) ? 'calendar' : /status/i.test(label) ? 'check' : /total|amount|price|paid|balance|salary|rate|value|cost|valuation|bonus|deduction|net|base|overtime/i.test(label) ? 'money' : /company|contact|client|supplier|account|employee|name|position|department|user/i.test(label) ? 'users' : /product|sku|stock|quantity|qty|unit|category|reserved|minimum|available|current/i.test(label) ? 'box' : /invoice|delivery|reference|no\./i.test(label) ? 'invoice' : 'doc'
  // label on the left with a small icon, value on the right
  const rows = (entries: [string, ReactNode][]) => <dl className="grid divide-y divide-erp-line/70">{entries.map(([label, value]) => <div key={label} className="flex items-start gap-3 py-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-erp-bg text-erp-muted"><Icon name={iconFor(label)} className="size-4"/></span><dt className="w-32 shrink-0 pt-1.5 text-sm text-erp-muted">{label}</dt><dd className="min-w-0 grow break-words pt-1.5 text-end text-sm font-medium">{value || '—'}</dd></div>)}</dl>
  // a payment opens as its receipt (printed from a small printer), not as the side panel
  if (payment) {
    const inv = store.invoices.find((b) => b.id === payment.invoice)
    const note = inv ? undefined : store.deliveries.find((d) => d.id === payment.delivery)
    const left = inv ? remaining(store, inv) : note ? Math.max(0, noteLeft(store, note)) : 0
    return <PaymentReceipt close={close} data={{ storeName: workspace, number: payment.id, date: pretty(payment.date), client: nameOf(store, inv?.party ?? note?.party), invoice: inv ? payment.invoice : payment.delivery ?? '—', kind: note ? 'delivery' : undefined, method: payment.method, reference: payment.reference, amount: cash(payment.total), invoiceTotal: inv ? cash(inv.total) : note ? cash(amount(note)) : '—', balance: cash(left), settled: left <= 0, proofUrl: payment.fileUrl, notes: payment.notes }}/>
  }
  const genericEntries: [string, ReactNode][] = modules[key].columns.map((c) => [c.label,c.type === 'cash' ? cash(Number(entry[c.key])) : c.type === 'date' ? pretty(String(entry[c.key] ?? '')) : c.type === 'badge' ? <Badge value={String(entry[c.key])}/> : entry[c.key]])
  const mainEntries: [string, ReactNode][] = party ? [['Company',entry.name],['Contact person',entry.contact],['Phone',entry.phone],['Address',entry.address],['Status',<Badge value={String(entry.status)}/>]] : genericEntries
  // wide screens: these rows live in a card beside the panel; narrower screens keep them inside it
  const inline = <div className="xl:hidden">{rows(mainEntries)}</div>
  const plainCard = <div className="w-72 rounded-2xl bg-white p-4 shadow-2xl"><dl className="grid gap-3">{mainEntries.map(([label, value]) => <div key={label} className="flex items-start gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-erp-bg text-erp-muted"><Icon name={iconFor(label)} className="size-4"/></span><div className="min-w-0"><dt className="text-xs text-erp-muted">{label}</dt><dd className="break-words text-sm font-medium">{value || '—'}</dd></div></div>)}</dl></div>
  // clients / suppliers: the person on top with the status, then contact info and the address, each in its own box
  const dot = <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-[#2B2B2B]"/>
  const fold = (name: string, body: ReactNode) => <details open className="group rounded-2xl bg-white py-4 shadow-2xl"><summary className="mx-4 flex cursor-pointer list-none items-center gap-2 border-b border-erp-line pb-1.5 text-[15px] font-bold text-black [&::-webkit-details-marker]:hidden">{name}<Icon name="down" className="ms-auto size-4 text-black transition-transform group-open:rotate-180"/></summary><div className="mt-3 px-4">{body}</div></details>
  const mapMock = <svg viewBox="0 0 320 150" role="img" aria-label="Map preview" className="block h-36 w-full rounded-xl bg-[#262626]"><g fill="none" strokeLinecap="round"><path d="M-10 40 C60 55 110 20 190 45 S290 70 340 50" stroke="#3A3A3A" strokeWidth="14"/><path d="M-10 118 C70 100 130 130 210 108 S300 96 340 112" stroke="#333" strokeWidth="9"/><path d="M70 -10 L90 70 L60 160" stroke="#3A3A3A" strokeWidth="10"/><path d="M215 -10 L200 80 L235 160" stroke="#333" strokeWidth="8"/><path d="M-10 40 C60 55 110 20 190 45 S290 70 340 50" stroke="#fff" strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="7 7"/><path d="M70 -10 L90 70 L60 160" stroke="#fff" strokeOpacity=".4" strokeWidth="1.2"/><path d="M140 -10 L150 160M-10 82 L340 74" stroke="#444" strokeWidth="3"/></g><g fill="#3E3E3E"><rect x="102" y="86" width="34" height="22" rx="3"/><rect x="238" y="14" width="40" height="24" rx="3"/><rect x="18" y="62" width="30" height="18" rx="3"/><rect x="160" y="112" width="36" height="20" rx="3"/><rect x="246" y="92" width="34" height="20" rx="3"/></g><g transform="translate(160 62)"><ellipse cx="0" cy="22" rx="9" ry="3" fill="#000" opacity=".35"/><path d="M0 22 C-12 6 -14 -2 -14 -8 a14 14 0 0 1 28 0 c0 6 -2 14 -14 30Z" fill="#fff"/><circle cx="0" cy="-8" r="5" fill="#262626"/></g></svg>
  const sideCard = party ? <div className="grid w-80 gap-3">
    <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-2xl"><strong className="min-w-0 grow break-words text-base leading-5">{String(entry.contact || entry.name)}</strong><Badge value={String(entry.status)}/></div>
    {fold('Contact info', <ul className="grid gap-2.5 text-sm font-medium"><li className="flex items-center gap-2.5">{dot}<span className="min-w-0 break-words">{String(entry.phone || '—')}</span></li></ul>)}
    {fold('Address', <div className="grid gap-3"><p className="text-sm font-medium">{String(entry.address || '—')}</p>{mapMock}</div>)}
  </div> : plainCard
  const section = (name: string, count: number | undefined, body: ReactNode, open = false) => <details key={name} open={open} className="group border-t border-erp-line"><summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">{name}{count != null && <span className="rounded-full bg-erp-bg px-2 py-0.5 text-xs font-medium text-erp-muted">{count}</span>}<Icon name="down" className="ms-auto size-4 text-erp-muted transition-transform group-open:rotate-180"/></summary><div className="grid gap-2 pb-4">{body}</div></details>
  const listIcon: Partial<Record<Key, string>> = { deliveries: 'truck', invoices: 'invoice', payments: 'money', products: 'box', movements: 'arrows', attendance: 'calendar', payroll: 'wallet', logs: 'clock' }
  const itemCard = (k: string, title: ReactNode, meta: string, right?: ReactNode, run?: () => void) => { const body = <><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-erp-muted"><Icon name={listIcon[k as Key] ?? 'doc'} className="size-[17px]"/></span><span className="min-w-0 grow"><strong className="block truncate text-sm">{title}</strong><span className="block truncate text-xs text-erp-muted">{meta}</span></span>{right}</>; const cls = 'flex items-center gap-3 rounded-xl border border-erp-line bg-[#F7F6F4] p-3 text-start'; return run ? <button type="button" key={String(title) + meta} onClick={run} className={`${cls} hover:border-erp-primary`}>{body}</button> : <div key={String(title) + meta} className={cls}>{body}</div> }
  const relatedList = (k: Key, rs: Entry[]) => rs.length ? rs.map((r) => {
    const cols = modules[k].columns, badge = cols.find((c) => c.type === 'badge')
    const meta = cols.slice(1).filter((c) => c !== badge).slice(0, 3).map((c) => c.type === 'cash' ? cash(Number(r[c.key])) : c.type === 'date' ? pretty(String(r[c.key] ?? '')) : String(r[c.key] ?? '—')).join(' · ')
    return itemCard(k, r.id, meta, badge ? <Badge value={String(r[badge.key] ?? '—')}/> : undefined, () => open(k, r.id))
  }) : <p className="rounded-xl border border-dashed border-erp-line px-3 py-4 text-center text-sm text-erp-muted">Nothing here yet.</p>
  const lines = (d: NonNullable<typeof delivery>) => d.lines.map((l, i) => itemCard('products', nameOf(store,l.product), `${store.products.find((p) => p.id === l.product)?.sku ?? ''} · ${l.qty} × ${cash(l.price)}`, <strong className="text-sm">{cash(round(l.qty * l.price))}</strong>))
  const relatedRows = (t: string): [Key, Entry[]] | undefined =>
    t === 'Deliveries' ? ['deliveries', rowsFor(store,'deliveries').filter((r) => profileDocs.some((d) => d.id === r.id))]
    : t === 'Invoices' || t === 'Purchase Invoices' ? ['invoices', rowsFor(store,'invoices').filter((r) => profileBill.some((b) => b.id === r.id))]
    : t === 'Payments' ? ['payments', rowsFor(store,'payments').filter((r) => store.payments.some((p) => p.id === r.id && payerOf(store, p) === id))]
    : t === 'Products Supplied' ? ['products', rowsFor(store,'products').filter((r) => Array.isArray(r.supplierIds) && r.supplierIds.includes(id))]
    : t === 'Purchase History' ? ['movements', rowsFor(store,'movements').filter((r) => store.movements.some((m) => m.id === r.id && m.party === id && m.type === 'Purchase receipt'))]
    : t === 'Attendance' ? ['attendance', rowsFor(store,'attendance').filter((r) => r.employee === id)]
    : t === 'Payslips' ? ['payroll', rowsFor(store,'payroll').filter((r) => r.employee === id)]
    : t === 'Activity History' ? ['logs', rowsFor(store,'logs').filter((r) => [id, String(entry.name), ...profileDocs.map((d) => d.id), ...profileBill.map((b) => b.id)].some((token) => String(r.detail).includes(token)))]
    : undefined
  const hasDocs = !!original?.fileUrl || profileBill.some((b) => b.attachment)
  const documents = hasDocs ? <div className="flex flex-wrap gap-2">{original?.fileUrl && attachment(String(original.fileUrl),String(original.file ?? 'Open document'))}{profileBill.filter((b) => b.attachment).map((b) => <span key={b.id}>{attachment(String(b.attachment),b.id)}</span>)}</div> : <div className="grid grow place-items-center self-stretch rounded-xl border border-dashed border-erp-line text-sm text-erp-muted">No attachments for this profile.</div>

  const pageOfTab: Record<string, string> = { Deliveries: 'Deliveries', Invoices: 'Invoices', 'Purchase Invoices': 'Invoices', Payments: 'Payments', 'Products Supplied': 'Products', 'Purchase History': 'Stock Movements', Attendance: 'Attendance', Payslips: 'Weekly Payroll', 'Activity History': 'Activity Logs' }
  const activityTabs = key === 'clients' ? [...tabs.slice(1)].sort((a, b) => ['Deliveries','Payments','Invoices','Documents'].indexOf(a) - ['Deliveries','Payments','Invoices','Documents'].indexOf(b)) : tabs.slice(1)
  const activeTab = activityTabs.includes(tab) ? tab : activityTabs[0]
  const rel = activeTab ? relatedRows(activeTab) : undefined
  const PAGE = 5
  const currentPage = Math.min(tabPage[activeTab] ?? 1, Math.max(1, Math.ceil((rel?.[1].length ?? 0) / PAGE)))
  const target = pageOfTab[activeTab]
  // the main button at the bottom follows the tab that is open, so every activity can be started from here
  const tabActions: Record<string, { label: string; icon: string; page: string; run: () => void; scan?: () => void }> = {
    ...(key === 'clients' ? { Deliveries: { label: 'Open Delivery', icon: 'plus', page: 'Deliveries', run: () => edit({ key: 'deliveries', party: id }) }, Invoices: { label: 'Create Invoice', icon: 'invoice', page: 'Invoices', run: () => edit({ key: 'invoices', party: id }), scan: () => edit({ key: 'invoices', party: id, scan: true }) } } : {}),
    ...(party ? { Payments: { label: 'Register Payment', icon: 'plus', page: 'Payments', run: () => edit({ key: 'payments', party: id }) } } : {}),
    ...(key === 'employees' ? { Attendance: { label: 'Record Attendance', icon: 'plus', page: 'Attendance', run: () => edit({ key: 'attendance', party: id }) } } : {}),
  }
  const tabAction = tabs.length > 1 ? tabActions[activeTab] ?? (key === 'clients' ? tabActions.Deliveries : undefined) : undefined
  const peopleKey = key === 'clients' || key === 'suppliers' || key === 'employees' || key === 'products' ? key : undefined
  const picture = peopleKey && original ? personPicture(original, peopleKey) : undefined
  const header = <>
    {picture ? <img src={picture} alt="" className="size-12 shrink-0 rounded-full object-cover"/> : <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-erp-bg text-erp-muted"><Icon name={listIcon[key] ?? 'doc'} className="size-5"/></span>}
    <div className="min-w-0 grow"><h2 className="truncate text-lg font-semibold leading-6 tracking-tight">{title === id ? `${modules[key].title} · ${id}` : title}</h2><p className="truncate text-sm text-erp-muted">{[title === id ? '' : id, (party ? '' : entry.email) ?? entry.sku ?? ''].filter(Boolean).join(' · ')}</p></div>
    <button type="button" className={`${button} !min-h-8 shrink-0 !rounded-full !px-3.5`} aria-pressed={showInfo} onClick={(e) => { if (window.matchMedia('(min-width: 1280px)').matches) setShowInfo((v) => !v); else e.currentTarget.closest('dialog')?.querySelector('.erp-drawer-body')?.scrollTo({ top: 0, behavior: 'smooth' }) }}>Details</button>
  </>
  const footer = <>
    <button type="button" className={button} onClick={close}>Close</button>
    <span className="ms-auto flex flex-wrap items-center justify-end gap-2">
      {(delivery || bill || payroll) && <button type="button" className={button} onClick={() => setPrint(true)}><Icon name="print"/> {payroll ? 'Payslip' : 'PDF Preview'}</button>}
      {mutable && <button type="button" className={button} onClick={() => edit({key,id})}><Icon name="edit" className="size-4"/>Edit {key === 'payroll' ? 'payroll line' : 'record'}</button>}
      {delivery && !delivery.confirmed && <button className={primary} type="button" onClick={() => confirmDelivery(id)}><Icon name="check"/>Mark as delivered</button>}
      {delivery?.confirmed && !linked(store,id) && can('Invoices') && <button type="button" className={primary} onClick={() => edit({ key:'invoices',party:delivery.party,links:[id] })}><Icon name="invoice"/>Create invoice</button>}
      {delivery && !linked(store,id) && noteLeft(store,delivery) > 0 && can('Payments') && <button type="button" className={primary} onClick={() => edit({ key:'payments',invoice:id })}><Icon name="plus"/>Register payment</button>}
      {bill && remaining(store,bill) > 0 && can('Payments') && <button type="button" className={primary} onClick={() => edit({ key:'payments',invoice:id })}><Icon name="plus"/>Register payment</button>}
      {key === 'stock' && can('Stock Movements') && <button type="button" className={primary} onClick={() => edit({ key:'movements',party:id })}><Icon name="plus"/>Stock movement</button>}
      {tabAction && can(tabAction.page) && (tabAction.scan ? <InvoiceMenu up className={primary} label={tabAction.label} onPick={(scan) => scan ? tabAction.scan?.() : tabAction.run()}/> : <button type="button" className={primary} onClick={tabAction.run}><Icon name={tabAction.icon}/>{tabAction.label}</button>)}
    </span>
  </>
  // Activities: one title, a tab per kind of record, each with its own pages and a button that opens the full page
  const activity = <div className="mt-4 flex min-h-[18rem] grow flex-col gap-3 border-t border-erp-line pt-4">
    <h3 className="text-base font-semibold">Activities</h3>
    <div className="flex items-center gap-2">
      <div role="group" aria-label="Activities" className="flex min-w-0 grow gap-1 rounded-xl bg-erp-bg p-1">{activityTabs.map((t) => <button type="button" key={t} aria-pressed={t === activeTab} className={`${detailTab} group flex !min-h-9 min-w-0 flex-1 items-center justify-center gap-2 ${t === activeTab ? `${selectedClass} hover:!bg-white` : 'text-erp-muted'}`} onClick={() => setTab(t)}><span aria-hidden="true" className={`size-2 shrink-0 rounded-full transition-colors group-hover:bg-black ${t === activeTab ? 'bg-black' : 'bg-[#C4C4C4]'}`}/><span className="truncate">{t}</span></button>)}</div>
      {target && can(target) && <button type="button" className={`${button} shrink-0`} onClick={() => goPage(target)}><Icon name="upRight" className="size-4"/>Open Full Page</button>}
    </div>
    <div className="flex grow flex-col gap-2">
      {rel ? (rel[1].length
        ? <>{relatedList(rel[0], rel[1].slice((currentPage - 1) * PAGE, currentPage * PAGE))}<div className="mt-auto"><Pager total={rel[1].length} page={currentPage} size={PAGE} onPage={(n) => setTabPage((p) => ({ ...p, [activeTab]: n }))}/></div></>
        : <div className="grid grow place-items-center rounded-xl border border-dashed border-erp-line text-sm text-erp-muted">Nothing here yet.</div>)
        : documents}
    </div>
  </div>
  return <Drawer close={close} header={header} footer={footer} aside={showInfo ? sideCard : undefined}>
    <div className="flex min-h-full flex-col">
      {party && <div className="pb-3"><Summary narrow entries={key === 'clients' ? [['Total delivered',cash(profileDocs.filter((d) => d.confirmed).reduce((n,d) => n+amount(d),0))],['Total paid',cash(accountPaid)],['Outstanding balance',cash(Number(entry.balance))],['Delivery notes',profileDocs.length]] : [['Total purchases',cash(Number(entry.purchases))],['Total paid',cash(accountPaid)],['Outstanding balance',cash(Number(entry.balance))]]}/></div>}
      {party ? inline
        : delivery ? <>{inline}{section('Products', delivery.lines.length, lines(delivery), true)}{rows([['Discount',`${delivery.discount}%`],['Notes',delivery.notes],['Total',cash(amount(delivery))],['Payment basis','Linked invoice only']])}</>
        : bill ? <>{inline}{bill.attachment && <div className="py-2">{attachment(bill.attachment,'Open scanned invoice')}</div>}{bill.links.length > 0 && can('Deliveries') && section('Linked Deliveries', bill.links.length, relatedList('deliveries', rowsFor(store,'deliveries').filter((r) => bill.links.includes(r.id))), true)}{can('Payments') && section('Allocated Payments', undefined, relatedList('payments', rowsFor(store,'payments').filter((r) => r.invoice === bill.id)), true)}</>
        : <>{key === 'products' && original?.description ? <p className="pb-2 text-sm text-erp-muted">{String(original.description)}</p> : null}{inline}{original?.fileUrl && key !== 'products' && <div className="py-2">{attachment(String(original.fileUrl),String(original.file ?? 'Open attachment'))}</div>}{key === 'stock' && can('Stock Movements') && section('Movement history', undefined, relatedList('movements', rowsFor(store,'movements').filter((r) => store.movements.some((m) => m.id === r.id && m.product === id))), true)}</>}
      {tabs.length > 1 && activity}
    </div>
  </Drawer>
}
