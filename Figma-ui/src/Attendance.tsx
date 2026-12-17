import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

const icons: Record<string, ReactNode> = {
  sun: <><circle cx="8" cy="8" r="2.5"/><path d="M8 1.5v2m0 9v2M1.5 8h2m9 0h2M3.4 3.4l1.4 1.4m6.4 6.4 1.4 1.4M3.4 12.6l1.4-1.4m6.4-6.4 1.4-1.4"/></>,
  dashboard: <><path d="m2.1 7.3 5.9-5 5.9 5v5.4c0 .7-.5 1.2-1.2 1.2H3.3c-.7 0-1.2-.5-1.2-1.2z" fill="currentColor" stroke="none"/><path d="M6.1 9h3.8m-3.8 2.2h3.8" stroke="white" strokeWidth="1"/></>,
  calendar: <><rect x="2.2" y="3.4" width="11.6" height="10.4" rx="1.7"/><path d="M2.2 6.4h11.6M5 2v3m6-3v3"/></>,
  attendance: <><rect x="2" y="2.6" width="12" height="11.4" rx="2"/><path d="M2.2 6.1h11.6M5 1.7v2.6m6-2.6v2.6M5.6 10l1.6 1.5 3.2-3.2"/></>,
  company: <><path d="M2 14h12M4 14V2.4h8V14M7 5h2M7 8h2m-2 3h2"/></>,
  clock: <><circle cx="8" cy="8" r="6" fill="currentColor" stroke="none"/><path d="M8 4.8v3.5l2 1.2" stroke="white" strokeWidth="1.05"/></>,
  help: <><circle cx="8" cy="8" r="6" fill="currentColor" stroke="none"/><path d="M6.4 6a1.6 1.6 0 1 1 2.3 1.4c-.7.4-.8.6-.8 1.2m0 2.2h.01" stroke="white" strokeWidth="1.15"/></>,
  gear: <><path d="m6.4 1.7-.5 1.6-1.2.7-1.6-.4-1.4 2.3 1.2 1.2v1.8l-1.2 1.2 1.4 2.3 1.6-.4 1.2.7.5 1.6h3.2l.5-1.6 1.2-.7 1.6.4 1.4-2.3-1.2-1.2V7.1l1.2-1.2-1.4-2.3-1.6.4-1.2-.7-.5-1.6z" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="2" fill="white" stroke="none"/></>,
  search: <><circle cx="7" cy="7" r="4.3"/><path d="m10.3 10.3 3.2 3.2"/></>,
  filter: <path d="M2 3h12l-4.7 5.1v4l-2.6 1.3V8.1z"/>,
  bell: <><path d="M3.2 11.2h9.6l-.8-1.5V6a4 4 0 0 0-8 0v3.7zm3.1 2h3.4"/></>,
  plus: <path d="M8 2.7v10.6M2.7 8h10.6"/>,
  dots: <path d="M3.4 8h.01M8 8h.01M12.6 8h.01" strokeWidth="2"/>,
  left: <path d="m9.8 3.5-4.4 4.5 4.4 4.5"/>,
  right: <path d="m6.2 3.5 4.4 4.5-4.4 4.5"/>,
  down: <path d="m4 6 4 4 4-4"/>,
  close: <path d="m4 4 8 8m0-8-8 8"/>,
  check: <path d="m3 8 3 3 7-7"/>,
  menu: <path d="M2.5 4h11m-11 4h11m-11 4h11"/>,
}

function Icon({ name, className = 'size-4' }: { name: string; className?: string }) {
  return <svg className={`${className} shrink-0`} aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" strokeLinecap="round">{icons[name]}</svg>
}

const statuses = ['On time', 'Late', 'Absent', 'On leave'] as const
type Status = typeof statuses[number]
type Employee = {
  id: number; name: string; email: string; arrival: string; departure: string;
  breakStart: string; breakEnd: string; overtime: number; status: Status; dailyPay: number; portrait: number;
}
const sampleDate = '2026-10-05'
const daysPerWeek = 5
const initialNames = ['Jerome Bell', 'Liam Carter', 'Maya Ross', 'Ethan Cole', 'Ava Brooks', 'Noah Reed', 'Chloe Dean', 'Owen Hayes', 'Amelia Park', 'Oliver Scott', 'Isla Green', 'Miles Turner', 'Sofia Clark', 'Henry Adams', 'Nora Evans', 'Leo Hughes', 'Ella King', 'Jack Young', 'Lily Wright', 'Lucas Foster', 'Ivy Baker', 'Mia Cooper', 'Theo Price', 'Lucy Stone', 'Grace Hall', 'Aria Kelly', 'Finn Ward', 'Ruby Hill', 'Hugo Lane', 'Aiden James', 'Evie Fox', 'Zoe Grant']
const dailyRates = [160, 185, 175, 210, 155, 195, 170, 180]
const initialEmployees: Employee[] = initialNames.map((name, index) => {
  const status: Status = index >= 24 ? 'On leave' : index >= 19 ? 'Absent' : [1, 2, 5].includes(index) ? 'Late' : 'On time'
  const present = status === 'On time' || status === 'Late'
  const first = name.split(' ')[0].toLowerCase()
  const breakStart = ['10:00', '11:00', '11:00', '12:00', '10:00', '11:00', '12:00', '10:00'][index % 8]
  return {
    id: index + 1, portrait: index, name, email: `${first}@alignui.com`, status,
    arrival: present ? index === 1 ? '12:02' : '10:02' : '',
    departure: present ? index === 1 ? '21:00' : [4, 6].includes(index) ? '19:00' : '21:10' : '',
    breakStart: present ? breakStart : '', breakEnd: present ? ({ '10:00': '10:15', '11:00': '11:10', '12:00': '12:20' }[breakStart] ?? '') : '',
    overtime: present && [0, 2, 3, 5, 7].includes(index % 8) ? 130 : 0,
    dailyPay: dailyRates[index % dailyRates.length],
  }
})
const palette = [
  ['#dfd9d2', '#694e3d', '#d2ac98', '#645557'], ['#a8baa9', '#24362c', '#ac745b', '#38584e'],
  ['#e5dccb', '#41332b', '#e4b99f', '#3e3c4d'], ['#e8e4dc', '#ac8875', '#ebcdb8', '#d3c5b9'],
  ['#edceaa', '#a5744c', '#efbf9e', '#e0a15a'], ['#cfdbd9', '#312d28', '#d8ad92', '#333f40'],
  ['#e8c8d1', '#563a43', '#bc8b76', '#9a5b75'], ['#e8e1d7', '#4a342c', '#bb8d77', '#bea095'],
]

function Portrait({ index, className = 'size-9' }: { index: number; className?: string }) {
  const [bg, hair, skin, shirt] = palette[index % palette.length]
  return <svg viewBox="0 0 32 32" className={`${className} shrink-0 rounded-full`} aria-hidden="true">
    <rect width="32" height="32" fill={bg}/><path d="M0 24 19 4l13 1v27H0" fill="#fff" opacity=".17"/>
    <path d={index % 2 === 0 ? 'M8 22C5 17 6 6 12 4c9-4 14 6 12 17l-6 3z' : 'M8 16C4 9 11 3 17 4c6 0 8 6 6 12z'} fill={hair}/>
    <path d="M1 32c1-7 6-10 12-11h6c6 1 10 4 12 11z" fill={shirt}/><path d="M13 18h6v5l-3 3-3-3z" fill={skin}/>
    <path d="M10 12c3-.3 6-1.7 8-4 1.2 2.3 2.2 3.6 4 4.3v3.3c0 4.2-3 7.3-6 7.3s-6-3.1-6-7.3z" fill={skin}/>
    <path d="M12.3 14.5h.5m6.4 0h.5m-5.2 4.2c.8.55 2.2.55 3 0" stroke="#5e433d" strokeWidth=".8" strokeLinecap="round"/>
  </svg>
}

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2, minimumFractionDigits: 2 })
const formatDay = (value: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`))
const moveDate = (value: string, step: number) => { const day = new Date(`${value}T12:00:00Z`); day.setUTCDate(day.getUTCDate() + step); return day.toISOString().slice(0, 10) }
const mins = (time: string) => { const [hour, minute] = time.split(':').map(Number); return hour * 60 + minute }
const elapsed = (start: string, end: string) => (mins(end) - mins(start) + 1440) % 1440
const duration = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
function clock(time: string) {
  const [hour, minute] = time.split(':').map(Number)
  return `${String(hour % 12 || 12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`
}

const nav = [['Dashboard', 'dashboard'], ['Calendar', 'calendar'], ['Attendance', 'attendance'], ['Planning', 'calendar'], ['Company', 'company'], ['Time Track', 'clock']]
const lightButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#ebebec] bg-white px-3 text-sm font-medium text-[#303034] hover:bg-[#f5f5f5]'
const darkButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#262629] px-3.5 text-sm font-medium text-white hover:bg-[#3e3e42]'
const iconButton = 'grid size-11 shrink-0 place-items-center rounded-lg text-[#535357] hover:bg-[#f3f3f4]'
const fieldClass = 'min-h-11 w-full min-w-0 rounded-lg border border-[#e6e6e8] bg-white px-3 py-2 text-sm text-[#262629]'
const cell = 'border-b border-[#efeff0] px-2.5 py-1.5 text-sm tabular-nums'

function Popup({ label, buttonClass = iconButton, children, trigger, align = 'right' }: { label: string; buttonClass?: string; children: (close: () => void) => ReactNode; trigger: ReactNode; align?: 'right' | 'left' }) {
  const [open, setOpen] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const close = () => { setOpen(false); toggle.current?.focus() }
  useEffect(() => {
    if (!open) return
    panel.current?.querySelector<HTMLElement>('button, input, select')?.focus()
    function outside(event: PointerEvent) { if (!host.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  return <div ref={host} className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }} onKeyDown={(event) => { if (open && event.key === 'Escape') { event.stopPropagation(); close() } }}>
    <button ref={toggle} type="button" aria-label={label} aria-expanded={open} className={buttonClass} onClick={() => setOpen(!open)}>{trigger}</button>
    {open && <div ref={panel} className={`absolute top-full z-20 mt-1 min-w-36 max-w-[min(16rem,80vw)] rounded-xl border border-[#eaeaec] bg-white p-1.5 shadow-lg ${align === 'left' ? 'left-0' : 'right-0'}`}>{children(close)}</div>}
  </div>
}

function StatusBadge({ status }: { status: Status }) {
  const color = { 'On time': 'bg-[#e5f4e9] text-[#20633c]', Late: 'bg-[#fbeaec] text-[#952b3c]', Absent: 'bg-[#f5eded] text-[#793939]', 'On leave': 'bg-[#edf0fa] text-[#414d85]' }[status]
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${color}`}><span className="size-1.5 rounded-full bg-current" aria-hidden="true"/>{status}</span>
}

function WorkHours({ employee }: { employee: Employee }) {
  if (!employee.arrival || !employee.departure) return <span aria-label="No times recorded">—</span>
  const workMinutes = Math.max(0, elapsed(employee.arrival, employee.departure) - (employee.breakStart && employee.breakEnd ? elapsed(employee.breakStart, employee.breakEnd) : 0))
  return <div className="flex items-center gap-1.5 whitespace-nowrap">
    <span className={employee.status === 'Late' ? 'text-[#975022]' : ''}>{clock(employee.arrival)}</span>
    <span className="flex items-center" aria-hidden="true"><span className="size-1.5 rounded-full bg-[#626268]"/><span className="h-px w-2.5 bg-[#d4d4d6]"/></span>
    <span className="text-[#5d5d62]">{duration(workMinutes)}</span>
    <span className="flex items-center" aria-hidden="true"><span className="h-px w-2.5 bg-[#d4d4d6]"/><span className="size-1.5 rounded-full bg-[#626268]"/></span>
    <span className={['19:00', '21:00'].includes(employee.departure) ? 'text-[#815d28]' : ''}>{clock(employee.departure)}</span>
  </div>
}

function EmployeeForm({ entry, date, onClose, onSave }: { entry?: Employee; date: string; onClose: () => void; onSave: (data: Omit<Employee, 'id' | 'portrait'>) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [rate, setRate] = useState(entry?.dailyPay.toString() ?? '')
  useEffect(() => { dialog.current?.showModal() }, [])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const read = (key: string) => String(data.get(key) ?? '').trim()
    if (!read('name')) return
    onSave({
      name: read('name'), email: read('email'), status: read('status') as Status,
      dailyPay: Number(rate), arrival: read('arrival'), departure: read('departure'),
      breakStart: read('breakStart'), breakEnd: read('breakEnd'), overtime: Number(read('overtime')),
    })
  }
  const field = (label: string, control: ReactNode) => <label className="grid min-w-0 gap-1.5 text-sm font-medium">{label}{control}</label>
  return <dialog ref={dialog} onCancel={onClose} aria-labelledby="employee-form-title" className="m-auto max-h-[90dvh] w-[min(92vw,35rem)] overflow-y-auto rounded-2xl border border-[#e8e8ea] bg-white p-5 text-[#242426] shadow-xl backdrop:bg-black/25 sm:p-6">
    <form className="grid gap-3.5" onSubmit={submit}>
      <div className="flex items-center justify-between gap-2"><div><h2 id="employee-form-title" className="text-xl font-semibold">{entry ? 'Edit employee' : 'Add New Employee'}</h2><p className="mt-1 text-sm text-[#5e5e62]">{formatDay(date)} {date.slice(0, 4)}</p></div><button type="button" className={iconButton} aria-label="Close employee form" onClick={onClose}><Icon name="close"/></button></div>
      {field('Employee name', <input autoFocus required name="name" defaultValue={entry?.name} className={fieldClass}/>)}
      {field('Email', <input type="email" required name="email" defaultValue={entry?.email} className={fieldClass}/>)}
      <div className="grid gap-3 sm:grid-cols-2">
        {field('Salary per day (USD)', <input type="number" required min="0" max="1000000" step="0.01" name="rate" value={rate} onChange={(event) => setRate(event.target.value)} className={fieldClass}/>)}
        <div className="grid gap-1.5 text-sm font-medium">Salary per week (USD)<output className={`${fieldClass} flex items-center bg-[#f6f6f6]`}>{money.format((Number(rate) || 0) * daysPerWeek)}</output></div>
        {field('Clock-in', <input type="time" name="arrival" defaultValue={entry?.arrival} className={fieldClass}/>)}
        {field('Clock-out', <input type="time" name="departure" defaultValue={entry?.departure} className={fieldClass}/>)}
        {field('Break start', <input type="time" name="breakStart" defaultValue={entry?.breakStart} className={fieldClass}/>)}
        {field('Break end', <input type="time" name="breakEnd" defaultValue={entry?.breakEnd} className={fieldClass}/>)}
        {field('Overtime (minutes)', <input type="number" name="overtime" min="0" max="1440" defaultValue={entry?.overtime ?? 0} className={fieldClass}/>)}
        {field('Status', <select name="status" defaultValue={entry?.status || 'On time'} className={fieldClass}>{statuses.map((status) => <option key={status}>{status}</option>)}</select>)}
      </div>
      <p className="text-sm text-[#5e5e62]">Weekly salary uses {daysPerWeek} workdays. Changes stay in this preview until you reload.</p>
      <div className="flex justify-end gap-2"><button className={lightButton} type="button" onClick={onClose}>Cancel</button><button className={darkButton} type="submit">{entry ? 'Save changes' : 'Add employee'}</button></div>
    </form>
  </dialog>
}

export default function Attendance() {
  const [records, setRecords] = useState<Record<string, Employee[]>>({ [sampleDate]: initialEmployees })
  const [date, setDate] = useState(sampleDate)
  const [view, setView] = useState('Attendance')
  const [search, setSearch] = useState('')
  const [navSearch, setNavSearch] = useState('')
  const [filter, setFilter] = useState<Status | ''>('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [selected, setSelected] = useState<number[]>([])
  const [editor, setEditor] = useState<{ employee?: Employee } | null>(null)
  const [notice, setNotice] = useState('')
  const [notification, setNotification] = useState(true)
  const [mobileNav, setMobileNav] = useState(false)
  const nextId = useRef(initialEmployees.length + 1)
  const employees = records[date] ?? []
  const present = employees.filter((item) => item.status === 'On time' || item.status === 'Late').length
  const absent = employees.filter((item) => item.status === 'Absent').length
  const onLeave = employees.filter((item) => item.status === 'On leave').length
  const matched = employees.filter((item) => (!filter || filter === item.status) && `${item.name} ${item.email}`.toLowerCase().includes(search.trim().toLowerCase()))
  const pageCount = Math.max(1, Math.ceil(matched.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const current = matched.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const selectedCount = matched.filter((item) => selected.includes(item.id)).length
  const allSelected = current.length > 0 && current.every((item) => selected.includes(item.id))
  const selectAll = useRef<HTMLInputElement>(null)
  useEffect(() => { if (selectAll.current) selectAll.current.indeterminate = !allSelected && current.some((item) => selected.includes(item.id)) }, [allSelected, current, selected])
  const navigate = (name: string) => { setView(name); setNavSearch(''); setMobileNav(false) }
  const pickDate = (value: string) => { if (value) { setDate(value); setPage(1); setSelected([]) } }
  const showFilter = (value: Status | '') => { setFilter(value); setPage(1) }
  const updateSearch = (value: string) => { setSearch(value); setPage(1) }
  function save(data: Omit<Employee, 'id' | 'portrait'>) {
    const old = editor?.employee
    const id = old?.id ?? nextId.current++
    const entry = { ...data, id, portrait: old?.portrait ?? id - 1 }
    setRecords((previous) => ({ ...previous, [date]: old ? (previous[date] ?? []).map((item) => item.id === id ? entry : item) : [...(previous[date] ?? []), entry] }))
    if (!old) { updateSearch(''); showFilter(''); setPage(Math.ceil((employees.length + 1) / pageSize)) }
    setEditor(null)
    setNotice(`${entry.name} ${old ? 'updated' : 'added'}.`)
  }
  const filteredNav = nav.filter(([name]) => name.toLowerCase().includes(navSearch.trim().toLowerCase()))
  const dailyTotal = employees.reduce((total, item) => total + item.dailyPay, 0)
  const isSample = date === sampleDate && records[date] === initialEmployees
  function sidebarItem(name: string, icon: string) {
    return <button type="button" key={name} aria-current={view === name ? 'page' : undefined} onClick={() => navigate(name)} className={`flex min-h-11 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm ${view === name ? 'bg-[#f0f0f1] font-semibold text-[#232326]' : 'text-[#5b5b5f] hover:bg-[#f5f5f5]'}`}><Icon name={icon} className="size-[17px]"/>{name}</button>
  }
  const datePicker = <input type="date" aria-label="Select attendance date" min="1900-01-01" max="2100-12-31" value={date} onChange={(event) => pickDate(event.target.value)} className={fieldClass}/>
  return <div className="min-h-dvh bg-[#dadad9] px-2.5 py-3 sm:px-[4.9vw] sm:py-[clamp(1.5rem,4.8vw,4.4rem)]">
    <div className="mx-auto max-w-[90rem] overflow-hidden rounded-[15px] border border-[#efefef] bg-[#fdfdfd] shadow-[0_2px_16px_#00000006] lg:grid lg:grid-cols-[clamp(166px,16vw,225px)_minmax(0,1fr)]">
      <aside aria-label="Brightly navigation" className="flex flex-col border-b border-[#eeeeef] px-3 lg:border-r lg:border-b-0">
        <div className="flex min-h-14 items-center gap-2 px-1">
          <button type="button" className="flex min-h-11 grow items-center gap-2 text-left text-base font-semibold tracking-[-0.035em]" onClick={() => navigate('Attendance')}><span className="grid size-7 place-items-center rounded-md bg-[#262629] text-white"><Icon name="sun" className="size-[17px]"/></span>Brightly</button>
          <button type="button" aria-label={mobileNav ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileNav} onClick={() => setMobileNav(!mobileNav)} className={`${iconButton} lg:hidden`}><Icon name={mobileNav ? 'close' : 'menu'}/></button>
        </div>
        <div className={`${mobileNav ? 'block' : 'hidden'} py-3 lg:block`}>
          <label className="mb-3 flex min-h-10 items-center gap-2 rounded-md border border-[#efeff0] px-2 text-[#5b5b60] focus-within:border-[#a9a9ac]"><Icon name="search"/><input aria-label="Search navigation" placeholder="Search" value={navSearch} onChange={(event) => setNavSearch(event.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none! placeholder:text-[#626267]"/></label>
          <nav aria-label="Main navigation" className="grid grid-cols-2 gap-0.5 sm:grid-cols-3 lg:grid-cols-1">{filteredNav.map(([name, icon]) => sidebarItem(name, icon))}</nav>
          {!filteredNav.length && <p className="px-2 py-2 text-sm text-[#626267]">No matching pages.</p>}
        </div>
        <nav aria-label="Support" className={`${mobileNav ? 'grid' : 'hidden'} mt-auto grid-cols-2 pb-2.5 lg:grid lg:grid-cols-1`}>{sidebarItem('Help', 'help')}{sidebarItem('Settings', 'gear')}</nav>
      </aside>
      <main className="min-w-0">
        <header aria-label="Workspace toolbar" className="flex min-h-14 items-center justify-end gap-1 border-b border-[#f0f0f1] px-3 sm:px-4">
          <Popup label="Notifications" trigger={<span className="relative"><Icon name="bell" className="size-[19px]"/>{notification && <span className="absolute top-0 right-0 size-2 rounded-full border border-white bg-[#c9475c]"/>}</span>}>{(close) => <div className="w-56 max-w-[65vw] p-2.5"><p className="mb-1 text-sm font-semibold">Notifications</p><p className="text-sm text-[#5d5d62]">{notification ? 'The sample attendance report is ready to review.' : 'You’re all caught up.'}</p>{notification && <button type="button" className={`${lightButton} mt-2 w-full`} onClick={() => { setNotification(false); close() }}>Mark as read</button>}</div>}</Popup>
          <Popup label="Profile menu" trigger={<Portrait index={1} className="size-8"/>}>{(close) => <div className="w-44 p-2.5"><p className="mb-2 text-sm font-semibold">Brightly workspace</p><button className={`${lightButton} w-full`} type="button" onClick={() => { close(); navigate('Settings') }}>Settings</button></div>}</Popup>
        </header>

        <div className="p-3 sm:p-4 lg:px-[18px]">
          {['Attendance', 'Dashboard'].includes(view) && <div aria-label="Attendance summary" className="mb-5 grid grid-cols-2 gap-2.5 md:grid-cols-4">
            {[
              { label: 'Total Employees', value: employees.length, trend: '12.04%' },
              { label: 'Total Presents', value: present, trend: '28.00%' },
              { label: 'Total Absents', value: absent, trend: '14.11%' },
              { label: 'Total Leave', value: onLeave, trend: '4.06%', down: true },
            ].map((metric) => <section key={metric.label} className="flex min-h-[104px] flex-col justify-center rounded-[11px] border border-[#f4f4f4] bg-[#f7f7f7] px-3.5 py-2.5 sm:px-4">
              <h2 className="text-sm text-[#606065]">{metric.label}</h2><p className="my-0.5 text-[26px] leading-8 font-semibold tracking-[-0.055em] text-[#1d1d20]">{String(metric.value).padStart(2, '0')}</p>
              {isSample && <p className="text-sm leading-5 text-[#606065]"><span className={`font-semibold ${metric.down ? 'text-[#a03144]' : 'text-[#24613d]'}`}>{metric.down ? '▾' : '▴'} {metric.trend}</span> Last 30 days</p>}
            </section>)}
          </div>}

          <h1 className="text-xl font-semibold tracking-[-0.035em] text-[#252527]">{view}</h1>
          {view === 'Attendance' ? <>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
              <div className="flex flex-wrap items-center gap-0.5">
                <span className="mr-1 text-sm font-medium">{formatDay(date)}</span>
                <button type="button" className={iconButton} onClick={() => pickDate(moveDate(date, -1))} aria-label="Previous day"><Icon name="left" className="size-3.5"/></button>
                <button type="button" className={iconButton} onClick={() => pickDate(moveDate(date, 1))} aria-label="Next day"><Icon name="right" className="size-3.5"/></button>
                <Popup label="Choose attendance date" align="left" buttonClass={`${iconButton} flex w-auto items-center gap-1 px-2 text-sm font-medium`} trigger={<>{date.slice(0, 4)}<Icon name="down" className="size-3.5"/></>}>{(close) => <div className="grid w-48 gap-1.5 p-2">{datePicker}<button type="button" className={lightButton} onClick={close}>Done</button></div>}</Popup>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex min-h-11 w-40 items-center gap-2 rounded-lg border border-[#ebebec] bg-white px-2.5 text-[#55555a] focus-within:border-[#a9a9ac]"><Icon name="search"/><input aria-label="Search employees" placeholder="Search" value={search} onChange={(event) => updateSearch(event.target.value)} className="min-w-0 flex-1 text-sm text-[#242426] outline-none! placeholder:text-[#626267]"/></label>
                <Popup label="Filter attendance" buttonClass={filter ? darkButton : lightButton} trigger={<>Filter<Icon name="filter" className="size-3.5"/></>}>{(close) => (['', ...statuses] as const).map((status) => <button key={status} type="button" onClick={() => { showFilter(status); close() }} aria-pressed={filter === status} className="flex min-h-11 w-full items-center justify-between gap-2 whitespace-nowrap rounded-md px-2.5 text-left text-sm hover:bg-[#f4f4f4]">{status || 'All statuses'}{filter === status && <Icon name="check"/>}</button>)}</Popup>
                <button type="button" className={darkButton} onClick={() => setEditor({})}><Icon name="plus"/>Add New Employee</button>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-[#5e5e62]">
              <p>USD · Weekly salary = daily salary × {daysPerWeek} workdays</p>
              {(filter || search || selectedCount > 0) && <div className="flex items-center gap-2"><span>{selectedCount ? `${selectedCount} selected` : `${matched.length} found`}</span><button type="button" className={`${lightButton} border-transparent px-2`} onClick={() => { if (selectedCount) setSelected([]); else { showFilter(''); updateSearch('') } }}>{selectedCount ? 'Clear selection' : 'Clear filters'}</button></div>}
            </div>

            <div role="region" aria-label="Attendance and salary table, scroll horizontally to see all columns" tabIndex={0} className="mt-2 overflow-x-auto rounded-t-[9px] border border-[#efeff0] focus-visible:outline-2 focus-visible:outline-offset-2">
              <table className="w-full min-w-[960px] border-collapse text-left text-[#28282b]">
                <thead className="bg-[#f4f4f5]">
                  <tr>{['Employee name', 'Clock-in & Out', 'Break time', 'Overtime', 'Status', 'Salary per day', 'Salary per week', 'Action'].map((title, index) => <th key={title} scope="col" className={`whitespace-nowrap px-2.5 py-2 text-sm font-medium ${index === 0 ? 'pl-0' : index === 7 ? 'text-center' : ''}`}>
                    {index === 0 ? <div className="flex items-center"><label className="grid size-11 shrink-0 place-items-center"><input type="checkbox" ref={selectAll} aria-label="Select all employees on this page" checked={allSelected} disabled={!current.length} className="size-4 accent-[#252528]" onChange={() => setSelected((previous) => allSelected ? previous.filter((id) => !current.some((item) => item.id === id)) : [...new Set([...previous, ...current.map((item) => item.id)])])}/></label>{title}</div> : title}
                  </th>)}</tr>
                </thead>
                <tbody className="bg-white">
                  {current.map((entry) => <tr key={entry.id} className={selected.includes(entry.id) ? 'bg-[#f7f7f7]' : 'hover:bg-[#fafafa]'}>
                    <td className={`${cell} min-w-[183px] pl-0`}><div className="flex items-center">
                      <label className="grid size-11 shrink-0 place-items-center"><input type="checkbox" aria-label={`Select ${entry.name}`} checked={selected.includes(entry.id)} className="size-4 accent-[#252528]" onChange={() => setSelected((previous) => previous.includes(entry.id) ? previous.filter((id) => id !== entry.id) : [...previous, entry.id])}/></label>
                      <Portrait index={entry.portrait} className="size-8.5"/><div className="ml-2 min-w-0"><span className="block font-medium">{entry.name}</span><span title={entry.email} className="block max-w-28 truncate text-sm text-[#626267]">{entry.email}</span></div>
                    </div></td>
                    <td className={cell}><WorkHours employee={entry}/></td>
                    <td className={`${cell} whitespace-nowrap`}>{entry.breakStart && entry.breakEnd ? `${entry.breakStart} – ${entry.breakEnd}` : '—'}</td>
                    <td className={`${cell} whitespace-nowrap`}>{entry.overtime ? duration(entry.overtime) : '—'}</td>
                    <td className={cell}><StatusBadge status={entry.status}/></td>
                    <td className={`${cell} whitespace-nowrap font-medium`}>{money.format(entry.dailyPay)}</td>
                    <td className={`${cell} whitespace-nowrap font-medium`}>{money.format(entry.dailyPay * daysPerWeek)}</td>
                    <td className={`${cell} text-center`}><button type="button" className={`${iconButton} mx-auto`} aria-label={`Edit ${entry.name}`} title={`Edit ${entry.name}`} onClick={() => setEditor({ employee: entry })}><Icon name="dots"/></button></td>
                  </tr>)}
                  {!current.length && <tr><td colSpan={8} className="p-5 text-sm text-[#606065]">{employees.length ? 'No employees match your search or filter.' : 'No attendance records for this date. Choose the sample day or add an employee.'}</td></tr>}
                </tbody>
              </table>
            </div>
            {!employees.length && <button type="button" className={`${lightButton} mt-2`} onClick={() => pickDate(sampleDate)}>Go to sample day</button>}
            <footer className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-[#606065]">
              <label className="flex flex-wrap items-center gap-2">Show <select aria-label="Employees per page" className="min-h-11 rounded-md border border-[#ededee] bg-white px-2 text-[#252528]" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}>{[8, 10, 20, 32].map((size) => <option key={size}>{size}</option>)}</select> Employees per page</label>
              <nav aria-label="Attendance pages" className="flex flex-wrap items-center gap-0.5">
                <button type="button" className={`${iconButton} disabled:cursor-default disabled:text-[#76767a]`} aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><Icon name="left" className="size-3.5"/></button>
                {Array.from({ length: pageCount }, (_, index) => index + 1).filter((number) => pageCount <= 6 || number === 1 || number === pageCount || Math.abs(number - currentPage) < 2).map((number) => <button type="button" key={number} aria-label={`Page ${number}`} aria-current={currentPage === number ? 'page' : undefined} onClick={() => setPage(number)} className={`grid size-11 place-items-center rounded-md border border-[#ededee] ${currentPage === number ? 'bg-[#242426] font-medium text-white' : 'bg-white hover:bg-[#f3f3f4]'}`}>{number}</button>)}
                <button type="button" className={`${iconButton} disabled:cursor-default disabled:text-[#76767a]`} aria-label="Next page" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}><Icon name="right" className="size-3.5"/></button>
              </nav>
            </footer>
          </> : <section className="mt-3 rounded-xl border border-[#eeeeef] bg-[#f7f7f7] p-4 text-sm">
            {view === 'Dashboard' && <><h2 className="mb-2 text-base font-semibold">Payroll overview</h2><p>Daily salary total: <strong>{money.format(dailyTotal)}</strong></p><p className="mt-1">Estimated weekly salary total: <strong>{money.format(dailyTotal * daysPerWeek)}</strong></p></>}
            {(view === 'Calendar' || view === 'Planning') && <label className="grid max-w-56 gap-2">Choose a date to view attendance{datePicker}</label>}
            {view === 'Company' && <p><strong>Brightly</strong> · {employees.length} employees on the selected day</p>}
            {view === 'Time Track' && <p>{present} employee check-ins and {duration(employees.reduce((total, item) => total + item.overtime, 0))} of overtime on the selected day.</p>}
            {view === 'Help' && <p>Use search or the status filter to find employees. Select the ellipsis on an employee’s row to edit their attendance and salary.</p>}
            {view === 'Settings' && <><p>Currency: USD. Weekly estimates use {daysPerWeek} workdays. This preview is not connected to payroll.</p><a href="#projects" className={`${lightButton} mt-3`}>Open Projects workspace</a></>}
            <button type="button" className={`${darkButton} mt-3 flex w-fit`} onClick={() => navigate('Attendance')}>View Attendance</button>
          </section>}
        </div>
      </main>
    </div>
    <p role="status" className="sr-only">{notice}</p>
    {editor && <EmployeeForm entry={editor.employee} date={date} onClose={() => setEditor(null)} onSave={save}/>}
  </div>
}
