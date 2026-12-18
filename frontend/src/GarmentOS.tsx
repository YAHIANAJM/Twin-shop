import { useEffect, useRef, useState, type ReactNode } from 'react'
import { amount, cash, day, linked, nameOf, next, offset, paid, pretty, remaining, roles, round, seed, status, stock, weekStart, type Entry, type Key, type Store } from './erpData'
import type { ServerPaging } from './erpUI'
import { Dashboard, FinancialChart, RangePicker, useRange } from './erpDashboard'
import Editor, { type EditState } from './erpEditor'
import { modules, navigation, pageForPath, pagePaths, rowsFor } from './erpModules'
import { useLocation, useNavigate } from 'react-router-dom'
import Logo from './Logo'
import UserMenu from './UserMenu'
import { useAuth } from './auth/AuthContext'
import { LanguageSwitch } from './i18n/LangContext'
import { locale } from './i18n/translate'
import ChangePassword from './auth/ChangePassword'
import UsersAdmin from './UsersAdmin'
import PeopleCards, { type PeopleKind } from './PeopleCards'
import PeopleModal from './PeopleModal'
import { personPicture } from './avatar'
import AssignSuppliers from './AssignSuppliers'
import { fetchPerson, lookupPeople, mergeRows, usePeopleList, type PersonKind, type PersonRow } from './peopleApi'
import { ExportMenu, PageHeader, dark } from './erpToolbar'
import { Badge, Icon, Modal, Table, button, card, control, download, flat, primary } from './erpUI'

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
  const [mobile, setMobile] = useState(false)
  const [view, setViewState] = useState<'list' | 'cards'>(() => (localStorage.getItem('twin-shop:view') === 'list' ? 'list' : 'cards')) // Clients / Suppliers / Employees
  const setView = (v: 'list' | 'cards') => { setViewState(v); try { localStorage.setItem('twin-shop:view', v) } catch { /* private mode */ } }
  const [closedGroups, setClosedGroups] = useState<string[]>([]) // sidebar sections the user folded
  const [edit, setEdit] = useState<EditState | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [assign, setAssign] = useState('') // the product being assigned to suppliers
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [notification, setNotification] = useState(false)
  const [reportKey, setReportKey] = useState<Key>('invoices')
  const [type, setType] = useState('')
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
  }, [notice])
  function announce(text: string) { setNotice(text) }
  function commit(updated: Store, event: string, detail: string) {
    setStore({ ...updated, logs: [{ id: next(updated.logs, 'LOG'), name: event, detail, by: `${meName} (${me.id})`, date: day() }, ...updated.logs] })
    setEdit(null)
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
    setConfirm({ title: `Mark delivery ${id} as delivered?`, body: 'The goods are handed over: the quantities leave stock now. A delivered delivery cannot be edited, and its payment status still follows the linked invoice.', run: () => {
      const totals = new Map<string, number>()
      for (const l of d.lines) totals.set(l.product, (totals.get(l.product) ?? 0) + l.qty)
      const short = [...totals].find(([p, qty]) => stock(store,p) - Number(store.products.find((x) => x.id === p)?.reserved ?? 0) < qty)
      if (short) { announce(`Not enough available stock for ${nameOf(store,short[0])}.`); return }
      const movements = [...store.movements]
      for (const [product, qty] of totals) movements.unshift({ id: next(movements,'STK'), product, qty: -qty, date: d.date, type: 'Confirmed delivery', reference: d.id, party: d.party })
      commit({ ...store, movements, deliveries: store.deliveries.map((n) => n.id === d.id ? { ...n, confirmed: true } : n) },'Delivery confirmed',id)
      setDetail({ key: 'deliveries', id })
    } })
  }
  const payroll = store.payroll.filter((p) => p.week === week)
  const payrollState = String(payroll[0]?.status ?? 'Not calculated')
  const weekAttendance = store.attendance.filter((a) => String(a.date) >= week && String(a.date) <= offset(6,week))
  function calculate() {
    if (!weekAttendance.some((a) => a.approval === 'Approved')) { announce('Approve attendance for this week before calculating payroll.'); return }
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
    if (target === 'Approved' && payroll.some((p) => Number(p.net) < 0)) { announce('Review deductions before approving payroll.'); return }
    if (target === 'Approved' && weekAttendance.some((a) => a.approval !== 'Approved')) { announce('Approve all attendance records for this week before approving payroll.'); return }
    setConfirm({title:`${target === 'Approved' ? 'Approve' : 'Lock'} weekly payroll?`, body: target === 'Locked' ? 'The payroll and attendance records for this week will no longer be editable.' : 'Review each employee’s net salary before approval.',run: () => commit({...store,payroll:store.payroll.map((p) => p.week === week ? {...p,status:target} : p)},`Payroll ${target.toLowerCase()}`,pretty(week))})
  }
  function approveDate() {
    if (store.payroll.some((p) => ['Approved','Locked'].includes(String(p.status)) && attDate >= String(p.week) && attDate <= offset(6,String(p.week)))) { announce('This payroll week is already approved or locked.'); return }
    setConfirm({ title: 'Approve attendance?', body: `All records for ${pretty(attDate)} will be approved.`, run: () => commit({...store,attendance:store.attendance.map((r) => r.date === attDate ? {...r,approval:'Approved'} : r), payroll: store.payroll.filter((p) => p.status !== 'Draft' || attDate < String(p.week) || attDate > offset(6,String(p.week)))},'Attendance approved',pretty(attDate)) })
  }
  // The time filter works on pages whose table has a date column (not Attendance / Payroll, which have their own date pickers).
  const dateKey = key && !['attendance', 'payroll', 'users', 'logs'].includes(key) ? modules[key].columns.find((c) => c.type === 'date')?.key : undefined
  const people = key === 'clients' || key === 'suppliers' || key === 'employees' ? key as PeopleKind : undefined
  const remoteKind = key === 'products' ? 'products' as const : people
  const list = remoteKind ? remote[remoteKind] : undefined
  const mainRows = key ? (list ? rowsFor({ ...store, [key]: list.items }, key) : rowsFor(store,key)).filter((r) => key === 'attendance' ? type === 'Calendar' || r.date === attDate : key === 'payroll' ? r.week === week : (!type || r.type === type) && (!dateKey || pageRange.includes(r[dateKey]))) : []
  const eligibleReports = reportKeys.filter((k) => allowed(modules[k].title))
  const activeReport = eligibleReports.includes(reportKey) ? reportKey : eligibleReports[0]
  const reportRows = activeReport ? rowsFor(store,activeReport).filter((r) => r.date ? reportRange.includes(r.date) : r.week ? reportRange.includes(r.week) : true) : []
  const searchPages = everyPage.filter(([n]) => allowed(n) && n.toLowerCase().includes(search.toLowerCase().trim()))
  const hits = search.trim() ? (['clients','suppliers','products','deliveries','invoices','employees'] as Key[]).filter((k) => allowed(modules[k].title)).flatMap((k) => rowsFor(store,k).filter((r) => `${r.id} ${r.name ?? r.client ?? r.party ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())).map((r) => ({ k, r }))).slice(0, 9) : []
  const moduleHeading = key ? modules[key] : undefined
  const server: ServerPaging | undefined = list ? { query: list.q, filter: list.status, total: list.total, page: list.page, size: list.size, choices: ['Active', 'Inactive'], loading: list.loading, onPage: list.onPage, onSize: list.onSize, onQuery: list.onQuery, onFilter: list.onFilter } : undefined
  const today = new Intl.DateTimeFormat(locale(),{weekday:'short',month:'short',day:'numeric'}).format(new Date())

  return <div className="min-h-dvh bg-shell text-erp-text">
    <div id="erp-workspace" className={`bg-shell lg:grid lg:min-h-dvh lg:gap-3 lg:p-3 ${collapsed ? 'lg:grid-cols-[72px_minmax(0,1fr)]' : 'lg:grid-cols-[244px_minmax(0,1fr)]'}`}>
      <aside className="sticky top-0 z-30 flex flex-col bg-shell max-lg:border-b max-lg:border-erp-line lg:top-3 lg:h-[calc(100dvh-1.5rem)]" aria-label="Twin Shop workspace">
        <div className="shrink-0 p-2 lg:p-0">
          <div className={`flex items-center gap-2 rounded-xl border border-erp-line bg-white p-1.5 ${collapsed ? 'lg:flex-col' : ''}`}>
            <button type="button" aria-label="Twin Shop home" className="flex min-h-10 min-w-0 items-center gap-2.5 rounded-lg text-start" onClick={() => go('Dashboard')}><Logo/><span className={collapsed ? 'lg:hidden' : 'min-w-0'}><strong className="block text-[15px] leading-[18px] tracking-[-0.03em]">Twin Shop</strong><span className="block truncate text-xs leading-4 text-erp-muted">Every Process. One Platform.</span></span></button>
            <button type="button" className={`${flat} ms-auto !size-9 lg:hidden`} aria-label={mobile ? 'Close navigation' : 'Open navigation'} aria-expanded={mobile} onClick={() => setMobile(!mobile)}><Icon name={mobile ? 'close' : 'panel'}/></button>
            <button type="button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} className={`${flat} hidden !size-8 lg:grid ${collapsed ? '' : 'ms-auto'}`} onClick={() => setCollapsed(!collapsed)}><Icon name="panel" className="size-4"/></button>
          </div>
          <button type="button" aria-label="Search workspace" title={collapsed ? 'Search workspace' : undefined} className={`mt-2 hidden min-h-9 w-full items-center gap-2 rounded-xl bg-[#E9E7E3]/70 px-3 text-sm text-erp-muted transition-colors hover:bg-[#E9E7E3] lg:flex ${collapsed ? 'justify-center px-0' : ''}`} onClick={() => { setSearch('');setSearchOpen(true) }}><Icon name="search" className="size-4"/>{!collapsed && <><span>Search workspace</span><kbd className="ms-auto rounded border border-erp-line bg-white/70 px-1.5 font-sans text-xs">Ctrl K</kbd></>}</button>
        </div>
        <nav aria-label="ERP modules" className={`${mobile ? 'block max-h-[65dvh]' : 'hidden'} min-h-0 grow overflow-y-auto px-2 pt-1 pb-3 lg:block lg:max-h-none lg:px-0.5 ${collapsed ? 'lg:px-0' : ''}`}>
          {navigation.map((group) => {
            const items = group.items.filter(([n]) => allowed(n))
            const foldable = items.length > 1 && !collapsed
            const folded = foldable && closedGroups.includes(group.label)
            return items.length > 0 && <div key={group.label} className="mb-1.5 last:mb-0">
              {foldable
                ? <button type="button" aria-expanded={!folded} onClick={() => setClosedGroups((c) => folded ? c.filter((g) => g !== group.label) : [...c, group.label])} className="flex min-h-9 w-full items-center gap-1.5 rounded-lg px-2 pt-2 text-start text-[15px] font-bold tracking-[-0.01em] text-erp-primary hover:bg-white/60"><Icon name="down" className={`size-4 transition-transform ${folded ? '-rotate-90 rtl:rotate-90' : ''}`}/>{group.label}</button>
                : <p className={`px-2 pt-3 pb-1 text-[15px] leading-5 font-bold tracking-[-0.01em] text-erp-primary ${collapsed ? 'lg:sr-only' : ''}`}>{group.label}</p>}
              <div className={folded ? 'hidden' : ''}>
              {items.map(([name, icon]) => <button type="button" key={name} title={collapsed ? name : undefined} aria-label={name} onClick={() => go(name)} aria-current={page === name ? 'page' : undefined} className={`flex min-h-10 w-full items-center gap-2.5 px-2.5 text-start text-sm transition-colors ${collapsed ? 'lg:justify-center lg:px-0' : ''} ${page === name ? selectedClass : 'rounded-lg text-erp-muted hover:bg-white/70 hover:text-erp-text'}`}>
                <Icon name={icon} className={`size-[17px] ${page === name ? 'text-erp-primary' : ''}`}/><span className={collapsed ? 'lg:hidden' : ''}>{name}</span>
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
          {page === 'Dashboard' && allowed(page) ? <Dashboard store={preview ? { ...store, clients: allowed('Clients') ? store.clients : [], suppliers: allowed('Suppliers') ? store.suppliers : [], products: allowed('Products') && allowed('Stock Overview') ? store.products : [], invoices: allowed('Invoices') ? store.invoices : [], payments: allowed('Payments') ? store.payments : [], deliveries: allowed('Deliveries') ? store.deliveries : [], expenses: allowed('Expenses') ? store.expenses : [], logs: allowed('Activity Logs') ? store.logs : [] } : store} userName={meName} go={go} actions={<>{allowed('Clients') && <button type="button" className={dark} onClick={() => setEdit({ key: 'clients' })}><Icon name="plus" className="size-4"/>{modules.clients.add}</button>}{allowed('Employees') && <button type="button" className={button} onClick={() => setEdit({ key: 'employees' })}><Icon name="plus" className="size-4"/>{modules.employees.add}</button>}{allowed('Deliveries') && <button type="button" className={button} onClick={() => setEdit({ key: 'deliveries' })}><Icon name="doc" className="size-4"/>{modules.deliveries.add}</button>}</>} create={(k) => allowed(modules[k].title) ? setEdit({key:k}) : announce('This action is not available for the current role.')} open={viewDetail}/>
          : moduleHeading && key && allowed(page) ? <div className="grid gap-4">
            <PageHeader title={moduleHeading.title} description={moduleHeading.description} actions={<>
              {dateKey && <RangePicker state={pageRange} withAll/>}
              {key !== 'users' && <ExportMenu name={moduleHeading.title} rows={mainRows} columns={moduleHeading.columns}/>}
              {key === 'attendance' && <><button className={button} type="button" onClick={() => setEdit({ key, date: attDate, bulk:true })}>Bulk entry</button><button type="button" className={button} onClick={approveDate} disabled={!store.attendance.some((a) => a.date === attDate && a.approval !== 'Approved')}>Approve day</button></>}
              {moduleHeading.add && key !== 'users' && <button type="button" className={dark} onClick={() => setEdit({ key, date: key === 'attendance' ? attDate : undefined })}><Icon name="plus" className="size-4"/>{moduleHeading.add}</button>}
            </>}/>
            {people && <div role="group" aria-label="View" className="inline-flex w-fit rounded-lg border border-erp-line bg-white p-0.5">{([['cards','cards','Cards'],['list','list','List']] as const).map(([v,icon,label]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium ${view === v ? 'bg-[#2B2B2B] text-white' : 'text-erp-muted hover:bg-erp-bg'}`}><Icon name={icon} className="size-4"/>{label}</button>)}</div>}
            {list?.error && <p role="alert" className="rounded-lg bg-[#fcebed] p-3 text-sm font-medium text-[#903546]">{list.error}</p>}
            {key === 'stock' && <Summary entries={[['Stock valuation',cash(mainRows.reduce((n,r) => n + Number(r.valuation),0))],['Products tracked',mainRows.length],['Low stock',mainRows.filter((r) => r.status === 'Low stock').length]]}/>}
            {key === 'expenses' && <Summary entries={[['Month to date',cash(store.expenses.filter((e) => String(e.date).slice(0,7) === day().slice(0,7)).reduce((n,e) => n + Number(e.total),0))],['Paid expenses',cash(mainRows.filter((e) => e.status === 'Paid').reduce((n,e) => n+Number(e.total),0))],['Unpaid expenses',cash(mainRows.filter((e) => e.status === 'Unpaid').reduce((n,e) => n+Number(e.total),0))]]}/>}
            {key === 'deliveries' && <Summary entries={[['Deliveries',mainRows.length],['On the way',mainRows.filter((r) => r.dispatch === 'On the way').length],['Delivered',mainRows.filter((r) => r.dispatch === 'Delivered').length],['Delivery value',cash(mainRows.reduce((n,r) => n + Number(r.total),0))]]}/>}
            {(key === 'invoices' || key === 'payments') && <><div className="flex flex-wrap gap-1" aria-label="Document type">{[['','All'],['Sales',key === 'payments' ? 'Client Payments' : 'Sales Invoices'],['Purchase',key === 'payments' ? 'Supplier Payments' : 'Purchase Invoices']].map(([v,label]) => <button key={label} type="button" aria-pressed={type === v} className={`${detailTab} ${type === v ? selectedClass : 'text-erp-muted'}`} onClick={() => setType(v)}>{label}</button>)}</div><Summary entries={key === 'payments' ? [['Payments recorded',mainRows.length],['Total received',cash(mainRows.filter((p) => p.type === 'Sales').reduce((n,p)=> n+Number(p.total),0))],['Total paid to suppliers',cash(mainRows.filter((p) => p.type === 'Purchase').reduce((n,p)=> n+Number(p.total),0))]] : [['Invoice value',cash(mainRows.reduce((n,p)=>n+Number(p.total),0))],['Allocated payments',cash(mainRows.reduce((n,p)=>n+Number(p.paid),0))],['Outstanding balance',cash(mainRows.reduce((n,p)=>n+Number(p.balance),0))]]}/></>}
            {key === 'attendance' && <><div className="flex flex-wrap items-center gap-2"><button type="button" className={type !== 'Calendar' ? primary : button} onClick={() => setType('')}>Daily attendance</button><button type="button" className={type === 'Calendar' ? primary : button} onClick={() => setType('Calendar')}>Calendar</button><input type="date" aria-label="Attendance date" className={`${control} !w-auto`} value={attDate} onChange={(e) => e.target.value && setAttDate(e.target.value)}/></div>{type === 'Calendar' && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">{Array.from({length:7},(_,i) => offset(i-3,attDate)).map((d) => <button type="button" className={`${card} min-h-16 px-3 text-start text-sm hover:border-erp-primary`} key={d} onClick={() => {setAttDate(d);setType('')}}><strong>{pretty(d)}</strong><span className="block text-erp-muted">{store.attendance.filter((a) => a.date === d).length} records</span></button>)}</div>}<Summary entries={['Present','Late','Absent','On Leave'].map((s) => [s,mainRows.filter((r) => r.status === s).length])}/></>}
            {key === 'payroll' && <><div className={`${card} flex flex-wrap items-end gap-2 p-3`}><label className="grid gap-1 text-sm font-medium">Week starting<input aria-label="Payroll week" type="date" className={control} value={week} onChange={(e) => {
              if (e.target.value) { const date = new Date(`${e.target.value}T12:00:00`); setWeek(offset(-((date.getDay()+6)%7),e.target.value)) }
            }}/></label><button className={button} type="button" onClick={() => { go('Attendance');setAttDate(week);setType('Calendar') }}>Review Attendance</button><button className={primary} type="button" onClick={calculate} disabled={['Approved','Locked'].includes(payrollState)}>Calculate</button><button className={button} type="button" onClick={() => payrollTransition('Approved')} disabled={payrollState !== 'Draft'}>Approve</button><button className={button} type="button" onClick={() => payrollTransition('Locked')} disabled={payrollState !== 'Approved'}>Lock</button><button className={button} type="button" disabled={payrollState !== 'Locked'} onClick={() => download(`payroll-${week}`,payroll,modules.payroll.columns)}><Icon name="download"/>Export</button></div><Summary entries={[['Workflow state',payrollState],['Approved attendance',weekAttendance.filter((r) => r.approval === 'Approved').length],['Net pay',cash(payroll.reduce((n,r) => n+Number(r.net),0))]]}/></>}
            {key === 'users' ? <UsersAdmin currentCode={me.id}/> : people && view === 'cards' ? <PeopleCards key={key} kind={people} name={moduleHeading.title} rows={mainRows} open={(id) => viewDetail(key,id)} server={server}/> : <Table key={`${key}-${type}`} name={moduleHeading.title} rows={mainRows} columns={moduleHeading.columns} avatar={remoteKind} menu={key === 'products' ? (r) => [{ label: 'View details', icon: 'eye', run: () => viewDetail('products', r.id) }, { label: 'Edit', icon: 'edit', run: () => setEdit({ key: 'products', id: r.id }) }, { label: 'Assign to suppliers', icon: 'truck', run: () => setAssign(r.id) }] : undefined} server={server} action={(r) => viewDetail(key,r.id)}/>}
            {key === 'expenses' && <div className={card}><div className="p-4"><h2 className="font-semibold">Expenses by category</h2></div><div className="grid gap-2 px-4 pb-4 sm:grid-cols-2">{Array.from(new Set(mainRows.map((r) => String(r.category)))).map((category) => <div key={category} className="flex justify-between gap-2 rounded-lg bg-erp-bg p-3 text-sm"><span>{category}</span><strong>{cash(mainRows.filter((r) => r.category === category).reduce((n,r) => n+Number(r.total),0))}</strong></div>)}</div><div className="p-4"><h2 className="font-semibold">Monthly expense trend and revenue</h2></div><FinancialChart store={store} from={offset(-29)} to={day()}/></div>}
            {key === 'users' && <section className={`${card} p-4`}><h2 className="font-semibold">Module access for assistants</h2><p className="my-2 text-sm text-erp-muted">Preview default for Assistants without a personal list. Each person's real pages are chosen when you invite them, or by clicking their row above. The Director / Admin always has full access.</p><select aria-label="Configure permissions for role" value={permissionRole} onChange={(e) => setPermissionRole(e.target.value)} className={`${control} !w-auto`}>{roles.slice(1).map((r) => <option key={r}>{r}</option>)}</select><div className="mt-2 grid sm:grid-cols-2 xl:grid-cols-3">{everyPage.filter(([n]) => !['Users & Permissions','Settings'].includes(n)).map(([n]) => <label key={n} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={access[permissionRole].includes(n)} onChange={() => setAccess((old) => ({...old,[permissionRole]: old[permissionRole].includes(n) ? old[permissionRole].filter((p) => p !== n) : [...old[permissionRole], n]}))}/>{n}</label>)}</div></section>}
          </div> : page === 'Financial Reports' && allowed(page) ? <div className="grid gap-4">
            <PageHeader title="Financial Reports" description="Analyze commercial, inventory, expense, and workforce records." actions={<><RangePicker state={reportRange}/>{activeReport && <ExportMenu name={`${modules[activeReport].title} report`} rows={reportRows} columns={modules[activeReport].columns}/>}</>}/>
            <div className="flex flex-wrap gap-2"><select aria-label="Report type" value={activeReport || ''} className={`${control} !w-auto`} onChange={(e) => setReportKey(e.target.value as Key)}>{eligibleReports.map((k) => <option key={k} value={k}>{modules[k].title} Report</option>)}</select>{activeReport && <button type="button" className={button} onClick={() => setDetail({key:activeReport,id:'__report'})}><Icon name="print"/>PDF Preview</button>}</div>
            {activeReport ? <><Summary entries={[['Records in report',reportRows.length],['Selected range',`${pretty(reportRange.from)} – ${pretty(reportRange.to)}`]]}/>{finance.every((p) => allowed(p)) && <section className={`${card} pt-4`}><h2 className="px-5 pb-2 font-semibold">Revenue vs Expenses</h2><FinancialChart store={store} from={reportRange.from} to={reportRange.to}/></section>}<Table key={activeReport} name={`${modules[activeReport].title} report`} rows={reportRows} columns={modules[activeReport].columns} action={(r) => viewDetail(activeReport,r.id)}/></> : <p className={`${card} p-4 text-sm`}>No report modules are available for this role.</p>}
          </div> : page === 'Settings' && allowed(page) ? <div className="grid gap-4"><PageHeader title="Settings" description="Manage workspace preferences for this preview."/><form className={`${card} grid max-w-xl gap-3 p-4`} onSubmit={(e) => {e.preventDefault();const value=String(new FormData(e.currentTarget).get('workspace') ?? '').trim();if(value){setWorkspace(value);commit(store,'Workspace updated',value)}}}><label className="grid gap-1 text-sm font-medium">Workspace name<input name="workspace" defaultValue={workspace} required className={control}/></label><p className="text-sm text-erp-muted">Currency: USD · Standard workweek: five days. Sample records and edits reset on reload.</p><button className={`${primary} w-fit`} type="submit">Save preferences</button></form></div>
          : <><PageHeader title="No module access" description="Ask the Director / Admin to grant you access to a module."/></>}
          <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-erp-line pt-3 text-sm text-erp-muted"><span>{workspace} · Twin Shop</span><span>{today} · {meName} · {me.id}</span></footer>
        </main>
      </div>
    </div>
    {searchOpen && <Modal title="Search workspace" close={() => setSearchOpen(false)}><input autoFocus aria-label="Search pages and records" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a page, client, invoice, or product…" className={control}/><div className="mt-2 max-h-72 overflow-y-auto">{hits.map(({k,r}) => <button type="button" key={`${k}-${r.id}`} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-start text-sm hover:bg-erp-bg" onClick={() => viewDetail(k,r.id)}><Icon name="doc"/>{r.id} · {r.name ?? r.client ?? r.party ?? modules[k].title}</button>)}{searchPages.slice(0,9).map(([name,icon]) => <button type="button" key={name} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-start text-sm hover:bg-erp-bg" onClick={() => go(name)}><Icon name={icon}/>{name}</button>)}{!searchPages.length && !hits.length && <p className="px-2 py-4 text-sm text-erp-muted">No results found.</p>}</div></Modal>}
    {changingPassword && <ChangePassword close={() => setChangingPassword(false)}/>}
    {assign && (() => { const product = store.products.find((p) => p.id === assign) as PersonRow | undefined; return product && <AssignSuppliers product={product} suppliers={store.suppliers} close={() => setAssign('')} saved={(r) => { setStore((s) => ({ ...s, products: mergeRows(s.products, [r]) })); setAssign(''); remote.products.reload(); announce(`Suppliers assigned · ${r.name}`) }}/> })()}
    {edit && (edit.key === 'clients' || edit.key === 'suppliers' || edit.key === 'employees' || edit.key === 'products' ? <PeopleModal key={`${edit.key}-${edit.id ?? 'new'}`} kind={edit.key} suppliers={store.suppliers} row={edit.id ? store[edit.key].find((c) => c.id === edit.id) as PersonRow | undefined : undefined} close={() => setEdit(null)} saved={(r, created) => personSaved(edit.key as PersonKind, r, created)}/> : <Editor store={store} edit={edit} close={() => setEdit(null)} commit={commit}/>)}
    {detail && (detail.id === '__report' && activeReport ? <Modal print title={`${modules[activeReport].title} Report`} close={() => setDetail(null)}><p className="mb-3 text-sm">{pretty(reportRange.from)} – {pretty(reportRange.to)} · {workspace}</p><Table compact name="Print report" rows={reportRows} columns={modules[activeReport].columns}/><button className={`${primary} mt-3 print:hidden`} type="button" onClick={() => window.print()}><Icon name="print"/>Print / Save PDF</button></Modal> : <RecordDetail key={`${detail.key}-${detail.id}`} detail={detail} store={store} workspace={workspace} can={allowed} close={() => setDetail(null)} edit={editFromDetail} open={viewDetail} confirmDelivery={confirmDelivery}/>)}
    {confirm && <Modal title={confirm.title} close={() => setConfirm(undefined)}><p className="text-sm text-erp-muted">{confirm.body}</p><div className="mt-4 flex justify-end gap-2"><button type="button" className={button} onClick={() => setConfirm(undefined)}>Cancel</button><button type="button" className={primary} onClick={() => { const run = confirm.run;setConfirm(undefined);run() }}>Confirm</button></div></Modal>}
    {notice && <div role="status" className="fixed end-3 bottom-3 z-40 flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-xl bg-erp-primary py-1 ps-3 text-sm text-white shadow-lg"><Icon name="check"/>{notice}<button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-white/15" aria-label="Dismiss message" onClick={() => setNotice('')}><Icon name="close"/></button></div>}
  </div>
}

function Heading({ title, description }: { title: string; description: string }) {
  return <div><h1 className="text-[30px] leading-tight font-semibold tracking-[-0.055em] sm:text-[34px]">{title}</h1><p className="mt-1.5 text-sm text-erp-muted">{description}</p></div>
}
function Summary({ entries }: { entries: [string, ReactNode][] }) {
  return <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">{entries.map(([label,value]) => <section key={label} className={`${card} p-3.5`}><h3 className="text-sm text-erp-muted">{label}</h3><p className="mt-1 text-lg font-semibold tracking-tight">{value}</p></section>)}</div>
}

function RecordDetail({ detail, store, workspace, close, edit, open, confirmDelivery, can }: {
  detail: Detail; store: Store; workspace: string; close: () => void; edit: (e: EditState) => void; open: (key: Key, id: string) => void; confirmDelivery: (id: string) => void; can: (page: string) => boolean
}) {
  const { key, id } = detail
  const [tab, setTab] = useState('Overview')
  const [print, setPrint] = useState(false)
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
  const accountPaid = profileBill.reduce((n,b) => n+paid(store,b),0)
  const title = String(entry.name ?? entry.description ?? id)
  const docTitle = delivery ? 'Delivery' : bill ? `${bill.type} Invoice` : 'Employee Payslip'
  const tabs = key === 'clients' ? ['Overview', ...(can('Deliveries') ? ['Deliveries'] : []), ...(can('Invoices') ? ['Invoices','Documents'] : []), ...(can('Payments') ? ['Payments'] : []), ...(can('Activity Logs') ? ['Activity History'] : [])]
    : key === 'suppliers' ? ['Overview', ...(can('Products') ? ['Products Supplied'] : []), ...(can('Stock Movements') ? ['Purchase History'] : []), ...(can('Invoices') ? ['Purchase Invoices'] : []), ...(can('Payments') ? ['Payments'] : [])]
    : key === 'employees' ? ['Overview', ...(can('Attendance') ? ['Attendance'] : []), ...(can('Weekly Payroll') ? ['Payslips'] : []), 'Documents'] : ['Overview']
  const relatedTable = (k: Key, predicate: (r: Entry) => boolean) => <Table key={k} name={modules[k].title} rows={rowsFor(store,k).filter(predicate)} columns={modules[k].columns} action={(r) => open(k,r.id)}/>
  const info = (entries: [string, ReactNode][]) => <dl className="grid gap-3 rounded-xl border border-erp-line bg-[#fafbfd] p-4 sm:grid-cols-2">{entries.map(([label,value]) => <div key={label} className="min-w-0"><dt className="text-sm text-erp-muted">{label}</dt><dd className="mt-0.5 break-words text-sm font-medium">{value || '—'}</dd></div>)}</dl>
  const attachment = (url: string, label = 'Open attachment') => <a className={button} href={url} target="_blank" rel="noreferrer"><Icon name="doc"/>{label}</a>
  const lineTable = (d: NonNullable<typeof delivery>) => <Table compact name="Delivery products" rows={d.lines.map((l, i) => ({id:`${i+1}`,product:nameOf(store,l.product),sku:store.products.find((p) => p.id === l.product)?.sku,qty:l.qty,price:l.price,total:round(l.qty*l.price)}))} columns={[{key:'sku',label:'SKU'},{key:'product',label:'Product'},{key:'qty',label:'Quantity'},{key:'price',label:'Unit price',type:'cash'},{key:'total',label:'Line total',type:'cash'}]}/>
  if (print) return <Modal key="print" title={`${docTitle} · ${id}`} close={() => setPrint(false)} print>
    <div className="grid gap-4"><div className="flex items-center gap-2.5"><Logo/><div><p className="font-semibold text-erp-primary">{workspace}</p><p className="text-sm text-erp-muted">Twin Shop</p></div></div>
      {delivery ? <>{info([['Client',nameOf(store,delivery.party)],['Delivery date',pretty(delivery.date)],['Delivery no.',delivery.id],['Delivery status',delivery.confirmed ? 'Delivered' : 'On the way']])}{lineTable(delivery)}{info([['Discount',`${delivery.discount}%`],['Delivery total',cash(amount(delivery))],['Notes',delivery.notes],['Related invoice',linked(store,id)?.id]])}<p className="text-sm text-erp-muted">A delivery is not proof of payment.</p></>
        : bill ? info([['Account',nameOf(store,bill.party)],['Invoice date',pretty(bill.date)],['Due date',pretty(bill.due)],['Linked delivery notes',bill.links.join(', ')],['Invoice total',cash(bill.total)],['Amount paid',cash(paid(store,bill))],['Outstanding balance',cash(remaining(store,bill))],['Payment status',status(store,bill)]])
        : info(modules.payroll.columns.map((c) => [c.label,c.type === 'cash' ? cash(Number(entry[c.key])) : entry[c.key]]))}
      <button type="button" className={`${primary} w-fit print:hidden`} onClick={() => window.print()}><Icon name="print"/>Print / Save PDF</button>
    </div>
  </Modal>

  const genericInfo = () => info(modules[key].columns.map((c) => [c.label,c.type === 'cash' ? cash(Number(entry[c.key])) : c.type === 'date' ? pretty(String(entry[c.key] ?? '')) : c.type === 'badge' ? <Badge value={String(entry[c.key])}/> : entry[c.key]]))
  const mutable = !['logs','payments','movements','stock'].includes(key) && (!delivery || !delivery.confirmed) && (!payroll || entry.status === 'Draft')
  return <Modal title={title === id ? `${modules[key].title} · ${id}` : title} close={close}>
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="me-auto text-sm text-erp-muted">{id}</span>
        {mutable && <button type="button" className={button} onClick={() => edit({key,id})}>Edit {key === 'payroll' ? 'payroll line' : 'record'}</button>}
        {(delivery || bill || payroll) && <button type="button" className={button} onClick={() => setPrint(true)}><Icon name="print"/> {payroll ? 'Payslip' : 'PDF Preview'}</button>}
        {delivery && !delivery.confirmed && <button className={primary} type="button" onClick={() => confirmDelivery(id)}><Icon name="check"/>Mark as delivered</button>}
        {delivery?.confirmed && !linked(store,id) && can('Invoices') && <button type="button" className={primary} onClick={() => edit({ key:'invoices',party:delivery.party,links:[id] })}><Icon name="invoice"/>Create invoice</button>}
        {bill && remaining(store,bill) > 0 && can('Payments') && <button type="button" className={primary} onClick={() => edit({ key:'payments',invoice:id })}><Icon name="plus"/>Register payment</button>}
        {key === 'stock' && can('Stock Movements') && <button type="button" className={primary} onClick={() => edit({ key:'movements',party:id })}><Icon name="plus"/>Stock movement</button>}
        {key === 'clients' && can('Deliveries') && <button type="button" className={primary} onClick={() => edit({ key:'deliveries',party:id })}><Icon name="plus"/>Open Delivery</button>}
      </div>
      {tabs.length > 1 && <div role="group" aria-label="Profile sections" className="flex flex-wrap gap-1 border-b border-erp-line pb-2">{tabs.map((t) => <button type="button" aria-pressed={tab === t} key={t} className={`${detailTab} ${t === tab ? selectedClass : 'text-erp-muted'}`} onClick={() => setTab(t)}>{t}</button>)}</div>}
      {tab === 'Overview' ? <>
        {party ? <>
          <Summary entries={key === 'clients' ? [['Total delivered',cash(profileDocs.filter((d) => d.confirmed).reduce((n,d) => n+amount(d),0))],['Total paid',cash(accountPaid)],['Outstanding balance',cash(Number(entry.balance))],['Delivery notes',profileDocs.length]] : [['Total purchases',cash(Number(entry.purchases))],['Total paid',cash(accountPaid)],['Outstanding balance',cash(Number(entry.balance))]]}/>
          {info([['Company',entry.name],['Contact person',entry.contact],['Phone',entry.phone],['Email',entry.email],['Address',entry.address],['Status',<Badge value={String(entry.status)}/>]])}
        </> : delivery ? <>{genericInfo()}{lineTable(delivery)}{info([['Discount',`${delivery.discount}%`],['Notes',delivery.notes],['Total',cash(amount(delivery))],['Payment basis','Linked invoice only']])}</>
          : bill ? <>{genericInfo()}{bill.attachment && attachment(bill.attachment,'Open scanned invoice')}{bill.links.length > 0 && can('Deliveries') && <><h3 className="font-semibold">Linked Deliveries</h3>{relatedTable('deliveries',(r) => bill.links.includes(r.id))}</>}{can('Payments') && <><h3 className="font-semibold">Allocated Payments</h3>{relatedTable('payments',(r) => r.invoice === bill.id)}</>}</>
          : <>{key === 'products' && original && <div className="flex items-center gap-4"><img className="size-24 rounded-xl object-cover" src={personPicture(original, 'products')} alt={String(original.name)}/>{original.description ? <p className="text-sm text-erp-muted">{String(original.description)}</p> : null}</div>}{genericInfo()}{original?.fileUrl && key !== 'products' && attachment(String(original.fileUrl),String(original.file ?? 'Open attachment'))}{payment?.notes && <p className="text-sm">Notes: {payment.notes}</p>}{key === 'stock' && can('Stock Movements') && <><h3 className="font-semibold">Movement history</h3>{relatedTable('movements',(r) => store.movements.some((m) => m.id === r.id && m.product === id))}</>}</>}
      </> : tab === 'Deliveries' ? relatedTable('deliveries',(r) => profileDocs.some((d) => d.id === r.id))
      : tab === 'Invoices' || tab === 'Purchase Invoices' ? relatedTable('invoices',(r) => profileBill.some((b) => b.id === r.id))
      : tab === 'Payments' ? relatedTable('payments',(r) => profileBill.some((b) => b.id === r.invoice))
      : tab === 'Products Supplied' ? relatedTable('products',(r) => Array.isArray(r.supplierIds) && r.supplierIds.includes(id))
      : tab === 'Purchase History' ? relatedTable('movements',(r) => store.movements.some((m) => m.id === r.id && m.party === id && m.type === 'Purchase receipt'))
      : tab === 'Attendance' ? relatedTable('attendance',(r) => r.employee === id)
      : tab === 'Payslips' ? relatedTable('payroll',(r) => r.employee === id)
      : tab === 'Activity History' ? relatedTable('logs',(r) => [id, String(entry.name), ...profileDocs.map((d) => d.id), ...profileBill.map((b) => b.id)].some((token) => String(r.detail).includes(token)))
      : <div className="flex flex-wrap gap-2">{original?.fileUrl && attachment(String(original.fileUrl),String(original.file ?? 'Open document'))}{profileBill.filter((b) => b.attachment).map((b) => <span key={b.id}>{attachment(String(b.attachment),b.id)}</span>)}{!original?.fileUrl && !profileBill.some((b) => b.attachment) && <p className="text-sm text-erp-muted">No attachments for this profile.</p>}</div>}
    </div>
  </Modal>
}
