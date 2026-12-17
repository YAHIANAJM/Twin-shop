import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import ProjectsBoard from './ProjectsBoard'
import Attendance from './Attendance'
import GarmentOS from './GarmentOS'

const paths: Record<string, ReactNode> = {
  home: <><path d="m2 7 6-5 6 5v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z"/><path d="M6 14v-4h4v4"/></>,
  task: <><rect x="3" y="3" width="10" height="11" rx="1.5"/><path d="M6 2h4v3H6zM6 8h4m-4 3h4"/></>,
  calendar: <><rect x="2" y="4" width="12" height="10" rx="1.5"/><path d="M5 2v4m6-4v4M2 7h12"/></>,
  people: <><circle cx="6" cy="5" r="2.2"/><path d="M1.5 13v-1.2a3 3 0 0 1 3-3h3a3 3 0 0 1 3 3V13Zm9-10a2.2 2.2 0 0 1 0 4.4M12 9a3 3 0 0 1 2.5 3v1"/></>,
  doc: <><rect x="3" y="2" width="10" height="12" rx="1.5"/><path d="M6 6h4m-4 3h4"/></>,
  automation: <><path d="M8 1.5c.5 2.5-3.8 4.6-3.8 8a3.8 3.8 0 0 0 7.6 0c0-1.8-1.3-3.2-2.1-3.8.2 1.5-.8 2.2-1.3 2.3.6-2-.1-4.9-.4-6.5Z"/></>,
  report: <><rect x="2" y="2" width="12" height="12" rx="2"/><path d="M5 11V8m3 3V5m3 6V7"/></>,
  settings: <><path d="m8 1.6 5.5 3.2v6.4L8 14.4l-5.5-3.2V4.8Z"/><circle cx="8" cy="8" r="2.2"/></>,
  release: <><circle cx="8" cy="4" r="2"/><path d="M4 14v-2a4 4 0 0 1 8 0v2M2 11h2m8 0h2"/></>,
  trello: <><rect x="2" y="2" width="12" height="12" rx="2"/><path d="M5 5h2v6H5zm4 0h2v4H9z"/></>,
  figma: <path d="M8 2H6a2 2 0 0 0 0 4h4a2 2 0 0 0 0-4H8v10a2 2 0 1 1-2-2h2-2a2 2 0 0 1 0-4m6 2a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z"/>,
  search: <><circle cx="7" cy="7" r="4.3"/><path d="m10.3 10.3 3.2 3.2"/></>,
  plus: <path d="M8 3v10M3 8h10"/>,
  more: <><path d="M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01" strokeWidth="2"/></>,
  chevron: <path d="m4.5 6.5 3.5 3.5 3.5-3.5"/>,
  panel: <><path d="M3 3v10m8-8-3 3 3 3m-3-3h6"/></>,
  folder: <><path d="M8 13H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h3l1.5 2H13a1 1 0 0 1 1 1v2m-2 1v5m-2.5-2.5h5"/></>,
  member: <><circle cx="6" cy="5" r="2.2"/><path d="M2 13v-1a3 3 0 0 1 3-3h2a3 3 0 0 1 2.5 1.3m3-3v5m-2.5-2.5h5"/></>,
  board: <><path d="m8 2 6 3v6l-6 3-6-3V5Zm-6 3 6 3 6-3M8 8v6"/></>,
  filter: <><path d="M2 4.5h12M2 11.5h12"/><circle cx="6" cy="4.5" r="1.7" fill="white"/><circle cx="10" cy="11.5" r="1.7" fill="white"/></>,
  feature: <><path d="M10 2.5c-3 1.3-4.9 3.4-5.5 6l3 3c2.6-.6 4.7-2.5 6-5.5l.5-4-4 .5Z"/><path d="M5 6H3L1.5 9.5l3-.5M10 11v2l-3.5 1.5.5-3M4 12l-2 2"/><circle cx="10" cy="6" r="1.2"/></>,
  bug: <><rect x="4.5" y="5" width="7" height="8" rx="3.4"/><path d="m6 5-1-2m5 2 1-2M2 7l2.5 1m7 0L14 7M2 11l2.5-.5m7 0L14 11M8 8v5"/></>,
  review: <><rect x="2" y="3" width="12" height="10" rx="2"/><circle cx="6" cy="7" r="1.3"/><path d="M4 11c0-2 4-2 4 0m2-4h2m-2 3h2"/></>,
  testing: <><path d="M6 2h4M7 2v5l-2 4a2 2 0 0 0 2 3h2a2 2 0 0 0 2-3L9 7V2M6 10h4"/></>,
  close: <path d="m4 4 8 8m0-8-8 8"/>,
  check: <path d="m3 8 3 3 7-7"/>,
  project: <><rect x="3.5" y="3.5" width="9" height="9" rx="2"/><path d="m6 8 1.5 1.5L10 7"/></>,
  logo: <><path d="m8 2 1.1 2.4 2.4-.7-.3 2.6L14 8l-2.8 1.7.3 2.6-2.4-.7L8 14l-1.1-2.4-2.4.7.3-2.6L2 8l2.8-1.7-.3-2.6 2.4.7Z"/><circle cx="8" cy="8" r="1.7"/></>,
}

function Icon({ name, className = 'size-4' }: { name: string; className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>{paths[name] ?? paths.project}</svg>
}

const priorities = ['High', 'Medium', 'Low'] as const
const types = ['Feature', 'Bug', 'Review', 'Testing'] as const
type Priority = typeof priorities[number]
type TaskType = typeof types[number]
type Task = { id: number; name: string; people: number[]; type: TaskType; start: string; end: string; priority: Priority; progress: number; group: string }
type Project = { name: string; color: string }
const initialProjects: Project[] = [
  { name: 'Atlas CRM Revamp', color: 'bg-[#87b93f]' }, { name: 'Nimbus Dashboard', color: 'bg-[#df8d47]' },
  { name: 'Orion API Gateway', color: 'bg-[#5c91cf]' }, { name: 'Helio Task System', color: 'bg-[#d77191]' },
]
const groups = ['Refactor login flow', 'Optimize Task List Performance']
const initialMembers = ['Courtney Henry', 'Drew Cano', 'Jenny Wilson', 'Devon Lane', 'Jane Cooper', 'Alex Morgan']
const initialTasks: Task[] = [
  { id: 1, group: groups[0], name: 'Decouple UI from auth logic', people: [0, 1, 2, 3], type: 'Feature', start: '2025-06-24', end: '2025-07-05', priority: 'High', progress: 40 },
  { id: 2, group: groups[0], name: 'Migrate to token-based session handling', people: [3, 2], type: 'Bug', start: '2025-06-29', end: '2025-07-07', priority: 'High', progress: 50 },
  { id: 3, group: groups[0], name: 'Implement error handling for failed logins', people: [2, 0, 4], type: 'Review', start: '2025-07-02', end: '2025-07-05', priority: 'Medium', progress: 20 },
  { id: 4, group: groups[0], name: 'Update unit tests for login module', people: [5, 4], type: 'Testing', start: '2025-07-06', end: '2025-07-08', priority: 'Low', progress: 40 },
  { id: 5, group: groups[1], name: 'Implement virtual scrolling for large lists', people: [5, 3, 1, 0], type: 'Feature', start: '2025-07-05', end: '2025-07-06', priority: 'High', progress: 40 },
  { id: 6, group: groups[1], name: 'Debounce search and filter input fields', people: [0, 2], type: 'Bug', start: '2025-07-05', end: '2025-07-06', priority: 'High', progress: 50 },
  { id: 7, group: groups[1], name: 'Lazy-load task metadata (comments, activity)', people: [2, 3, 1], type: 'Review', start: '2025-07-08', end: '2025-07-09', priority: 'Medium', progress: 20 },
  { id: 8, group: groups[1], name: 'Profile and reduce re-renders of task rows', people: [1, 5], type: 'Testing', start: '2025-07-10', end: '2025-07-12', priority: 'Low', progress: 40 },
  { id: 9, group: groups[1], name: 'Create wireframes for updated layout', people: [0, 2, 4], type: 'Testing', start: '2025-07-06', end: '2025-07-08', priority: 'Low', progress: 40 },
]
const sections = [
  { name: 'Essentials', items: [['Home', 'home'], ['Tasks', 'task'], ['Calendar', 'calendar'], ['Teams', 'people'], ['Docs', 'doc'], ['Automations', 'automation'], ['Reporting', 'report']] },
  { name: 'Management', items: [['Members', 'people'], ['Projects', 'folder']] },
  { name: 'Support', items: [['Settings', 'settings'], ['Releases', 'release']] },
  { name: 'Apps', items: [['Trello', 'trello'], ['Figma', 'figma']] },
]
const tabs = [{ name: 'Department Board', icon: 'board' }, { name: 'Team Overview', icon: 'settings' }, { name: 'All tasks', icon: 'task' }]
const date = (value: string) => value ? new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(value)) : ''
const today = () => new Date().toLocaleDateString('sv-SE')
const inputClass = 'min-h-10 w-full rounded-md border border-line bg-white px-3 text-sm text-ink'

function Avatar({ person, name, className = 'size-[19px]' }: { person: number; name: string; className?: string }) {
  const skin = ['#d8d2cb', '#efede8', '#d5cbc1', '#bcb5ab', '#e0dcd7', '#ede5da'][person % 6]
  const hair = ['#242323', '#4d4943', '#161616', '#55514d', '#282725', '#37332f'][person % 6]
  return <svg role="img" aria-label={name} viewBox="0 0 24 24" className={`${className} shrink-0 rounded-full border border-white bg-[#efeeeb]`}>
    <title>{name}</title>
    <path d="M2 24c1-5 4-7 8-8h4c4 1 7 3 8 8Z" fill={person % 2 ? '#393735' : '#b0aca5'}/>
    <path d={person % 3 ? 'M5 15C3 8 5 2 12 2c7 0 9 6 7 16l-3 2H8Z' : 'M5 13C2 7 6 2 12 2c6 0 8 3 8 8l-3 5Z'} fill={hair}/>
    <path d="M10 15h4v4l-2 2-2-2Z" fill={skin}/>
    <path d="M7 8c2 0 4-1 6-3 1 2 2 3 4 4v4c0 3-3 5-5 5s-5-2-5-5Z" fill={skin}/>
    <path d="M9 11h.4m5.2 0h.4m-4 3.5c.7.4 1.3.4 2 0" stroke="#63574e" strokeWidth=".8" strokeLinecap="round"/>
  </svg>
}

function Action({ children, icon, onClick, dark = false }: { children: ReactNode; icon: string; onClick: () => void; dark?: boolean }) {
  return <button type="button" onClick={onClick} className={`inline-flex min-h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border px-2.5 text-[13px] font-medium ${dark ? 'border-[#292929] bg-[#292929] text-white hover:bg-black' : 'border-line bg-white text-ink hover:bg-surface'}`}><Icon name={icon}/>{children}</button>
}

function Search({ value, setValue, shortcut, inputRef, sidebar = false }: { value: string; setValue: (value: string) => void; shortcut: string; inputRef: React.RefObject<HTMLInputElement | null>; sidebar?: boolean }) {
  return <label className={`flex h-8 min-w-0 items-center gap-2 rounded-[6px] border px-2 text-muted focus-within:ring-1 focus-within:ring-[#a19e99] ${sidebar ? 'border-transparent bg-[#eae9e6]' : 'w-full border-line bg-white sm:w-52'}`}>
    <Icon name="search" className="size-[15px]"/>
    <input ref={inputRef} aria-label={sidebar ? 'Search workspace' : 'Search tasks'} placeholder="Search" value={value} onChange={(e) => setValue(e.target.value)} className="min-w-0 flex-1 text-[13px] text-ink outline-none! placeholder:text-muted"/>
    {value ? <button type="button" aria-label="Clear search" onClick={() => { setValue(''); inputRef.current?.focus() }}><Icon name="close" className="size-3.5"/></button> : <kbd className="whitespace-nowrap font-sans text-xs text-[#777470]">{shortcut}</kbd>}
  </label>
}

function TaskGroup({ title, tasks, members, filter, setFilter, openTask }: { title: string; tasks: Task[]; members: string[]; filter: Priority | ''; setFilter: (value: Priority | '') => void; openTask: (task: Task) => void }) {
  const [expanded, setExpanded] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!expanded) return
    const outside = (event: PointerEvent) => { if (!filterRef.current?.contains(event.target as Node)) setExpanded(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [expanded])
  const visible = tasks.filter((task) => !filter || task.priority === filter)
  return <section aria-label={title} className="rounded-[11px] border border-line bg-surface p-2.5 shadow-[0_3px_9px_#24202206]">
    <div className="mb-2 flex min-h-7 items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2.5"><h3 className="text-[15px] font-medium tracking-[-0.015em]">{title}</h3><span className="inline-flex items-center gap-1 rounded-sm bg-white px-1 py-0.5 text-xs text-muted"><Icon name="task" className="size-[13px]"/>{visible.length}</span></div>
      <div ref={filterRef} className="relative shrink-0" onKeyDown={(event) => { if (event.key === 'Escape' && expanded) { setExpanded(false); filterRef.current?.querySelector('button')?.focus() } }}>
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="flex min-h-8 items-center gap-1.5 rounded-md border border-line bg-white px-2 text-[13px] text-muted hover:text-ink"><Icon name="filter"/>{filter || 'Filter'}</button>
        {expanded && <div className="absolute top-full right-0 z-10 mt-1 w-36 rounded-lg border border-line bg-white p-1 shadow-lg">
          {(['', ...priorities] as const).map((priority) => <button key={priority} type="button" aria-pressed={filter === priority} onClick={() => { setFilter(priority); setExpanded(false); filterRef.current?.querySelector('button')?.focus() }} className="flex min-h-9 w-full items-center justify-between rounded px-2 text-left text-sm hover:bg-surface">{priority || 'All priorities'}{filter === priority && <Icon name="check"/>}</button>)}
        </div>}
      </div>
    </div>
    <div tabIndex={0} aria-label={`${title} task table`} className="overflow-x-auto rounded-lg border border-line bg-white focus-visible:outline-2 focus-visible:outline-offset-2">
      <table className="w-full min-w-[780px] table-fixed border-collapse text-left text-[13px] leading-5">
        <colgroup><col className="w-[27%]"/><col className="w-[12.5%]"/><col className="w-[13%]"/><col className="w-[22.5%]"/><col className="w-[13.5%]"/><col className="w-[11.5%]"/></colgroup>
        <thead><tr className="h-9 border-b border-line text-muted">{['Task name', 'People', 'Type', 'Timeline', 'Priority', 'Progress'].map((title) => <th key={title} scope="col" className="px-3 font-medium">{title}</th>)}</tr></thead>
        <tbody>{visible.map((task) => <tr key={task.id} className="h-[43px] border-b border-line last:border-0 hover:bg-[#faf9f8]">
          <td className="px-3"><button type="button" title={task.name} className="block min-h-10 w-full truncate text-left text-ink hover:underline" onClick={() => openTask(task)}>{task.name}</button></td>
          <td className="px-3"><div className="flex -space-x-[5px]">{task.people.map((person) => <Avatar key={person} person={person} name={members[person]}/>)}</div></td>
          <td className="px-3"><span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-line bg-[#fbfbfa] px-1.5 py-px text-xs text-muted"><Icon name={task.type.toLowerCase()} className="size-[13px]"/>{task.type}</span></td>
          <td className="whitespace-nowrap px-3 text-muted">{task.start ? `${date(task.start)}${task.end ? ` – ${date(task.end)}` : ''}` : 'Not scheduled'}</td>
          <td className="px-3"><span className={`inline-flex rounded-full px-2 py-0.5 text-xs leading-4 ${task.priority === 'High' ? 'bg-[#faedf0] text-[#93415d]' : task.priority === 'Medium' ? 'bg-[#fbf3dc] text-[#77581d]' : 'bg-[#f6edf9] text-[#854693]'}`}>{task.priority}</span></td>
          <td className="px-3"><div className="flex items-center gap-1.5 text-xs text-muted"><span>{task.progress}%</span><span className="h-[3px] w-full max-w-[46px] overflow-hidden rounded-full bg-[#f0efee]"><span className={`block h-full rounded-full ${task.progress < 30 ? 'bg-[#c9607f]' : task.progress < 50 || task.progress >= 75 ? 'bg-[#53a98e]' : 'bg-[#d19352]'}`} style={{ width: `${task.progress}%` }}/></span></div></td>
        </tr>)}
        {!visible.length && <tr><td colSpan={6} className="p-5 text-center text-sm text-muted">No tasks match your search or filter.</td></tr>}</tbody>
      </table>
    </div>
  </section>
}

type ModalState = { kind: 'Member' | 'Project' | 'Task'; task?: Task }

function Editor({ modal, close, save, availableGroups, members }: { modal: ModalState; close: () => void; save: (data: FormData) => void; availableGroups: string[]; members: string[] }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = modal.task ? 'Edit task' : `New ${modal.kind.toLowerCase()}`
  useEffect(() => { dialog.current?.showModal() }, [])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (!String(data.get('name')).trim()) return
    save(data)
  }
  const field = (label: string, control: ReactNode) => <label className="grid gap-1.5 text-sm font-medium">{label}{control}</label>
  return <dialog ref={dialog} onCancel={close} aria-labelledby="editor-title" className="m-auto w-[min(92vw,32rem)] max-h-[90dvh] overflow-y-auto rounded-xl border border-line bg-white p-5 text-ink shadow-xl backdrop:bg-black/25 sm:p-6">
    <form onSubmit={submit} className="grid gap-4">
      <div className="flex items-center justify-between"><h2 id="editor-title" className="text-xl font-semibold">{title}</h2><button type="button" aria-label="Close dialog" onClick={close} className="grid size-10 place-items-center rounded-lg hover:bg-surface"><Icon name="close"/></button></div>
      {field(modal.kind === 'Member' ? 'Full name' : `${modal.kind} name`, <input name="name" autoFocus required defaultValue={modal.task?.name} className={inputClass}/>)}
      {modal.kind === 'Task' && <>
        {field('Task group', <select name="group" defaultValue={modal.task?.group} className={inputClass}>{availableGroups.map((group) => <option key={group}>{group}</option>)}</select>)}
        <div className="grid grid-cols-2 gap-3">
          {field('Type', <select name="type" defaultValue={modal.task?.type} className={inputClass}>{types.map((type) => <option key={type}>{type}</option>)}</select>)}
          {field('Priority', <select name="priority" defaultValue={modal.task?.priority} className={inputClass}>{priorities.map((priority) => <option key={priority}>{priority}</option>)}</select>)}
          {field('Start date', <input type="date" name="start" defaultValue={modal.task?.start || today()} className={inputClass}/>)}
          {field('End date', <input type="date" name="end" defaultValue={modal.task?.end || today()} className={inputClass}/>)}
          {field('Progress (%)', <input type="number" name="progress" min="0" max="100" defaultValue={modal.task?.progress ?? 0} required className={inputClass}/>)}
          {field('People', <select multiple name="people" size={3} defaultValue={(modal.task?.people ?? []).map(String)} className={`${inputClass} py-1`}>{members.map((member, index) => <option key={index} value={index}>{member}</option>)}</select>)}
        </div>
      </>}
      <p className="text-sm text-muted">Changes are kept in this preview until it’s reloaded.</p>
      <div className="flex justify-end gap-2"><Action icon="close" onClick={close}>Cancel</Action><button type="submit" className="min-h-10 rounded-md bg-[#292929] px-4 text-sm font-medium text-white hover:bg-black">{modal.task ? 'Save changes' : `Add ${modal.kind.toLowerCase()}`}</button></div>
    </form>
  </dialog>
}

export default function App() {
  const [route, setRoute] = useState(window.location.hash)
  useEffect(() => {
    const update = () => setRoute(window.location.hash)
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return <>
    {!['#projects', '#teams', '#attendance'].includes(route) && <GarmentOS/>}
    {route === '#attendance' && <Attendance/>}
    <div hidden={route !== '#projects'}><a href="#" className="fixed right-4 bottom-4 z-30 rounded-full border border-line bg-white px-4 py-3 text-sm font-medium shadow-sm">Back to GarmentOS</a><ProjectsBoard/></div>
    {route === '#teams' && <><a href="#projects" className="absolute top-2 left-4 z-10 rounded-full bg-white px-4 py-2 text-sm font-medium">← Projects workspace</a><TeamsDashboard/></>}
  </>
}

function TeamsDashboard() {
  const [tasks, setTasks] = useState(initialTasks)
  const [projects, setProjects] = useState(initialProjects)
  const [members, setMembers] = useState(initialMembers)
  const [page, setPage] = useState('Teams')
  const [tab, setTab] = useState('All tasks')
  const [query, setQuery] = useState('')
  const [workspaceQuery, setWorkspaceQuery] = useState('')
  const [filters, setFilters] = useState<Record<string, Priority | ''>>({})
  const [closed, setClosed] = useState<string[]>(['Management'])
  const [sidebar, setSidebar] = useState(true)
  const [modal, setModal] = useState<ModalState | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const workspaceInput = useRef<HTMLInputElement>(null)
  const taskInput = useRef<HTMLInputElement>(null)
  const activeProject = projects.find((project) => project.name === page)
  const isTeam = page === 'Teams'
  const taskView = (isTeam && tab === 'All tasks') || page === 'Tasks' || Boolean(activeProject)
  const allGroups = [...groups, ...projects.filter((project) => !initialProjects.some((item) => item.name === project.name) || tasks.some((task) => task.group === project.name)).map((project) => project.name)]
  const visibleGroups = activeProject ? [activeProject.name] : allGroups
  const filteredTasks = tasks.filter((task) => `${task.name} ${task.group} ${task.type} ${task.priority} ${task.people.map((person) => members[person]).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
  const toggle = (section: string) => setClosed((previous) => previous.includes(section) ? previous.filter((value) => value !== section) : [...previous, section])
  const go = (next: string) => { setPage(next); setTab('All tasks'); setQuery(''); setWorkspaceQuery('') }
  const edit = (task: Task) => setModal({ kind: 'Task', task })
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || modal) return
      if (event.key.toLowerCase() === 'j') { event.preventDefault(); setSidebar(true); window.requestAnimationFrame(() => workspaceInput.current?.focus()) }
      if (event.key.toLowerCase() === 'f' && taskInput.current) { event.preventDefault(); taskInput.current.focus() }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [modal])

  function save(data: FormData) {
    if (!modal) return
    const read = (key: string) => String(data.get(key) ?? '')
    const name = read('name').trim()
    if (modal.kind === 'Member') {
      setMembers((previous) => [...previous, name])
      go('Teams')
      setTab('Team Overview')
    } else if (modal.kind === 'Project') {
      if (!projects.some((project) => project.name === name) && !groups.includes(name)) setProjects((previous) => [...previous, { name, color: 'bg-[#8d84bf]' }])
      setClosed((previous) => previous.filter((section) => section !== 'Projects'))
      go(groups.includes(name) ? 'Tasks' : name)
    } else {
      const task: Task = { id: modal.task?.id ?? Date.now(), name, group: read('group'), type: read('type') as TaskType, priority: read('priority') as Priority, start: read('start'), end: read('end'), progress: Number(read('progress')), people: data.getAll('people').map(Number) }
      setTasks((previous) => modal.task ? previous.map((item) => item.id === task.id ? task : item) : [...previous, task])
      setFilters((previous) => ({ ...previous, [task.group]: '' }))
      if (!modal.task) go(activeProject?.name === task.group ? activeProject.name : 'Teams')
    }
    setAnnouncement(`${name} ${modal.task ? 'updated' : 'added'}.`)
    setModal(null)
  }

  function navItem(name: string, icon: string, color?: string) {
    return <button type="button" key={name} onClick={() => go(name)} aria-current={page === name ? 'page' : undefined} className={`flex min-h-[33px] w-full min-w-0 items-center gap-2 rounded-[5px] border px-2 text-left text-[13px] ${page === name ? 'border-line bg-[#fdfdfd] font-medium text-ink shadow-[0_1px_3px_#00000004]' : 'border-transparent text-muted hover:bg-white/70 hover:text-ink'}`}>
      {color ? <span className={`grid size-[16px] shrink-0 place-items-center rounded-[4px] text-white ${color}`}><Icon name={icon} className="size-[13px]"/></span> : <Icon name={icon}/>}<span className="truncate">{name}</span>
    </button>
  }

  function navGroup(name: string, items: ReactNode) {
    const isClosed = closed.includes(name)
    return <div className="border-t border-[#eae9e6] pt-2.5">
      <div className="flex min-h-8 items-center justify-between text-muted">
        <button type="button" onClick={() => toggle(name)} aria-expanded={!isClosed} className="flex min-h-8 flex-1 items-center gap-2 rounded px-1 text-left text-[13px] hover:text-ink"><Icon name="chevron" className={`size-3.5 ${isClosed ? '' : 'rotate-180'}`}/>{name}</button>
        {name === 'Projects' && <button type="button" onClick={() => setModal({ kind: 'Project' })} aria-label="Add project" className="grid size-7 place-items-center rounded hover:bg-white"><Icon name="plus" className="size-3.5"/></button>}
        <button type="button" onClick={() => toggle(name)} aria-label={`${isClosed ? 'Expand' : 'Collapse'} ${name}`} className="grid size-6 place-items-center rounded hover:bg-white"><Icon name="more" className="size-3.5"/></button>
      </div>
      {!isClosed && items}
    </div>
  }

  const matchingNav = [...sections.flatMap((section) => section.items), ...projects.map((project) => [project.name, 'project', project.color])].filter(([name]) => name.toLowerCase().includes(workspaceQuery.trim().toLowerCase()))
  const taskMatches = workspaceQuery.trim() ? tasks.filter((task) => task.name.toLowerCase().includes(workspaceQuery.trim().toLowerCase())) : []
  return <div className="min-h-dvh bg-canvas px-2.5 py-3 sm:px-[4.35vw] sm:py-[clamp(1.5rem,4.45vw,4.25rem)]">
    <div className="mx-auto flex min-h-[min(88vh,58rem)] max-w-[92rem] flex-col rounded-[15px] bg-shell p-2 sm:p-3 lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-3.5">
      <aside aria-label="Workspace sidebar" className={`${sidebar ? 'lg:w-[clamp(10rem,14.8vw,14rem)]' : 'lg:w-10'} min-w-0 rounded-lg px-1 pb-2 lg:pb-0`}>
        <div className={`flex min-h-10 items-center gap-2 rounded-lg border border-line bg-[#faf9f8] ${sidebar ? 'px-2' : 'justify-center border-transparent bg-transparent'}`}>
          {sidebar && <><div className="grid size-[29px] shrink-0 place-items-center rounded-[7px] bg-[#272727] text-white"><Icon name="logo" className="size-[20px]"/></div><div className="min-w-0 flex-1"><p className="truncate text-[13px] leading-4 font-medium">Courtney Henry</p><p className="truncate text-xs leading-4 text-muted">The Walt Disney Company</p></div></>}
          <button aria-label={sidebar ? 'Collapse sidebar' : 'Expand sidebar'} aria-expanded={sidebar} type="button" className="grid size-7 shrink-0 place-items-center rounded text-muted hover:bg-shell" onClick={() => setSidebar(!sidebar)}><Icon name="panel" className={`size-4 ${sidebar ? '' : 'rotate-180'}`}/></button>
        </div>
        {sidebar && <div className="mt-4">
          <Search value={workspaceQuery} setValue={setWorkspaceQuery} shortcut="⌘ J" inputRef={workspaceInput} sidebar/>
          {workspaceQuery.trim() ? <nav className="mt-3" aria-label="Workspace search results">
            {matchingNav.map(([name, icon, color]) => navItem(name, icon, color))}
            {taskMatches.map((task) => <button type="button" key={task.id} onClick={() => edit(task)} className="flex min-h-9 w-full items-center gap-2 rounded px-2 text-left text-[13px] text-muted hover:bg-white"><Icon name="task"/><span className="truncate">{task.name}</span></button>)}
            {!matchingNav.length && !taskMatches.length && <p className="px-2 py-3 text-sm text-muted">No matching pages or tasks.</p>}
          </nav> : <nav aria-label="Workspace navigation" className="mt-4 grid gap-3">
            <div><p className="mb-1 px-1 text-[13px] text-muted">Essentials</p><div className="grid grid-cols-2 gap-x-1 sm:grid-cols-4 lg:grid-cols-1">{sections[0].items.map(([name, icon]) => navItem(name, icon))}</div></div>
            <div className="hidden gap-3 lg:grid">
              {navGroup('Projects', projects.map(({ name, color }) => navItem(name, 'project', color)))}
              {sections.slice(1).map((section) => <div key={section.name}>{navGroup(section.name, section.items.map(([name, icon]) => navItem(name, icon)))}</div>)}
            </div>
            <details className="text-[13px] text-muted lg:hidden"><summary className="cursor-pointer rounded px-1 py-2">Projects and workspace</summary><div className="grid gap-2">{navGroup('Projects', projects.map(({ name, color }) => navItem(name, 'project', color)))}{sections.slice(1).map((section) => <div key={section.name}>{navGroup(section.name, section.items.map(([name, icon]) => navItem(name, icon)))}</div>)}</div></details>
          </nav>}
        </div>}
      </aside>

      <main className="min-w-0 rounded-[10px] border border-[#f1f0ee] bg-white px-3 pb-9 sm:px-4 lg:px-[18px]">
        <header className="pt-4">
          <p className="text-[13px] text-muted">{activeProject ? 'Projects' : page}</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 pb-2.5">
            <h1 className="text-[clamp(1.85rem,2.65vw,2.5rem)] leading-[1.15] font-medium tracking-[-0.065em]">{page}</h1>
            <div className="flex flex-wrap items-center gap-1.5">
              <Action dark icon="member" onClick={() => setModal({ kind: 'Member' })}>New Member</Action>
              <Action icon="folder" onClick={() => setModal({ kind: 'Project' })}>New Project</Action>
              <Action icon="task" onClick={() => setModal({ kind: 'Task' })}>New Task</Action>
            </div>
          </div>
          {isTeam ? <div role="tablist" aria-label="Team views" className="flex flex-wrap items-center gap-x-2 border-b border-line sm:gap-x-3" onKeyDown={(event) => {
            const index = tabs.findIndex((item) => item.name === tab)
            const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1
            if (next !== -1) { event.preventDefault(); setTab(tabs[next].name); event.currentTarget.querySelectorAll('button')[next].focus() }
          }}>
            {tabs.map((item, index) => <button key={item.name} id={`tab-${index}`} role="tab" aria-selected={tab === item.name} aria-controls="team-view" tabIndex={tab === item.name ? 0 : -1} onClick={() => setTab(item.name)} className={`-mb-px flex min-h-10 items-center gap-1.5 whitespace-nowrap border-b px-1 text-[13px] ${tab === item.name ? 'border-ink font-medium text-ink' : 'border-transparent text-muted hover:text-ink'}`}><Icon name={item.icon}/>{item.name}</button>)}
          </div> : <div className="border-b border-line"/>}
        </header>

        <div id={isTeam ? 'team-view' : undefined} role={isTeam ? 'tabpanel' : undefined} aria-labelledby={isTeam ? `tab-${tabs.findIndex((item) => item.name === tab)}` : undefined}>
          {taskView ? <>
            <div className="my-3.5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-medium tracking-[-0.035em]">{activeProject ? 'Project tasks' : 'All tasks'}</h2>
              <Search value={query} setValue={setQuery} shortcut="⌘ F" inputRef={taskInput}/>
            </div>
            <div className="grid gap-3.5">
              {visibleGroups.map((group) => <TaskGroup key={group} title={group} tasks={filteredTasks.filter((task) => task.group === group)} members={members} filter={filters[group] ?? ''} setFilter={(filter) => setFilters((previous) => ({ ...previous, [group]: filter }))} openTask={edit}/>)}
            </div>
          </> : (isTeam && tab === 'Department Board') || page === 'Calendar' ? <div className="mt-4 grid gap-3 md:grid-cols-2">
            {allGroups.map((group) => <section key={group} className="rounded-xl border border-line bg-surface p-3"><h2 className="mb-2 font-medium">{group}</h2><div className="grid gap-2">{tasks.filter((task) => task.group === group).map((task) => <button type="button" key={task.id} onClick={() => edit(task)} className="grid min-h-14 gap-1 rounded-md border border-line bg-white p-2.5 text-left text-sm hover:border-[#c8c4c0]">{task.name}<span className="text-[13px] text-muted">{page === 'Calendar' ? date(task.start) || 'Not scheduled' : `${task.type} · ${task.priority} priority · ${task.progress}%`}</span></button>)}</div></section>)}
          </div> : (isTeam && tab === 'Team Overview') || page === 'Members' ? <div className="mt-4">
            <h2 className="mb-3 text-lg font-medium">Team members <span className="ml-1 text-sm text-muted">{members.length}</span></h2>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{members.map((member, index) => <li key={index} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-3"><Avatar person={index} name={member} className="size-9"/><div><p className="text-sm font-medium">{member}</p><p className="text-sm text-muted">{tasks.filter((task) => task.people.includes(index)).length} assigned tasks</p></div></li>)}</ul>
          </div> : <section className="mt-4 rounded-xl border border-line bg-surface p-4">
            <h2 className="mb-3 text-lg font-medium">{page === 'Home' ? 'Workspace overview' : page}</h2>
            {['Home', 'Reporting', 'Projects'].includes(page) ? <div className="grid gap-2 sm:grid-cols-3">
              {[['Tasks', tasks.length], ['Members', members.length], ['Projects', projects.length]].map(([name, count]) => <button type="button" key={name} onClick={() => go(String(name) === page ? 'Teams' : String(name))} className="grid gap-1 rounded-lg border border-line bg-white p-3 text-left text-sm hover:border-[#c8c4c0]"><span className="text-2xl font-medium">{count}</span>{name}</button>)}
              {page === 'Projects' && projects.map((project) => navItem(project.name, 'project', project.color))}
            </div> : <><p className="mb-3 text-sm text-muted">No {page.toLowerCase()} are configured in this preview.</p><Action icon="people" onClick={() => go('Teams')}>Back to Teams</Action></>}
          </section>}
        </div>
      </main>
    </div>
    <p className="sr-only" role="status">{announcement}</p>
    {modal && <Editor modal={modal} close={() => setModal(null)} save={save} availableGroups={activeProject ? [activeProject.name, ...allGroups.filter((group) => group !== activeProject.name)] : [...new Set([...allGroups, ...projects.map((project) => project.name)])]} members={members}/>}
  </div>
}
