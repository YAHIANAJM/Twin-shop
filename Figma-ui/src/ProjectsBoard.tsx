import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

const glyphs: Record<string, ReactNode> = {
  grid: <path fill="currentColor" stroke="none" d="M2 2h5.5v5.5H2zm6.7 0h5.5v5.5H8.7zM2 8.7h5.5v5.5H2zm6.7 0h5.5v5.5H8.7z"/>,
  folder: <path fill="currentColor" stroke="none" d="M1.3 4A1.8 1.8 0 0 1 3 2.2h3.6l1.7 1.7H13A1.7 1.7 0 0 1 14.7 5.6v6.3a1.7 1.7 0 0 1-1.7 1.7H3a1.7 1.7 0 0 1-1.7-1.7z"/>,
  chart: <><path d="M7 1.4a6.7 6.7 0 1 0 7.6 7.5H7z" fill="currentColor" stroke="none"/><path d="M8.7 1.2v6h6a6.6 6.6 0 0 0-6-6" fill="currentColor" stroke="none"/></>,
  report: <><rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="currentColor" stroke="none"/><path d="M5 11V7m3 4V5m3 6V4" stroke="white"/></>,
  chat: <><path d="M14.8 7.8a6.8 6.8 0 0 1-6.9 6.6c-1 0-1.9-.2-2.7-.5l-3.4.7.7-3a6.5 6.5 0 0 1-1.4-3.8c0-3.7 3-6.7 6.8-6.7 3.8 0 6.9 3 6.9 6.7Z" fill="currentColor" stroke="none"/><path d="M4.5 7h7m-7 2.5h4.5" stroke="white" strokeWidth="1"/></>,
  wallet: <><path d="M13 5V4a2 2 0 0 0-2-2H3a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-1M2 5h11" fill="currentColor"/><path d="M10 6.5h4v4h-4a2 2 0 1 1 0-4Z" fill="currentColor" stroke="white" strokeWidth=".9"/><circle cx="10.2" cy="8.5" r=".45" fill="white" stroke="none"/></>,
  card: <><rect x="1" y="2.5" width="14" height="11" rx="2.6" fill="currentColor" stroke="none"/><path d="M1.7 6h12.6m-10.5 4h3" stroke="white" strokeWidth="1.1"/></>,
  users: <><circle cx="6" cy="4.4" r="2.35" fill="currentColor" stroke="none"/><path d="M1.5 12c0-2 1.9-3.4 4.5-3.4S10.5 10 10.5 12s-9 2-9 0Zm9-9.4a2.2 2.2 0 0 1 0 4.3m1 2.1c2 .3 3.2 1.5 3.2 3" fill="currentColor"/></>,
  badge: <><rect x="1" y="2.5" width="14" height="11" rx="2.5" fill="currentColor" stroke="none"/><circle cx="5" cy="6.3" r="1.05" fill="white" stroke="none"/><path d="M3.4 10c0-1.9 3.2-1.9 3.2 0m2-3.6h3.5m-3.5 2.7h2.5" stroke="white" strokeWidth="1"/></>,
  gear: <><path d="m6.5 1.2-.4 1.9-1.1.6-1.8-.6-1.5 2.6 1.4 1.3v1.4L1.7 9.7l1.5 2.6 1.8-.6 1.1.6.4 1.9h3l.4-1.9 1.1-.6 1.8.6 1.5-2.6-1.4-1.3V7l1.4-1.3-1.5-2.6-1.8.6-1.1-.6-.4-1.9z" fill="currentColor" stroke="none"/><circle cx="8" cy="7.7" r="2.2" fill="white" stroke="none"/></>,
  panel: <><rect x="1.6" y="2" width="12.8" height="12" rx="2.5" fill="currentColor" stroke="none"/><path d="M9.6 2.8v10.4M4 6h3M4 9h3" stroke="white" strokeWidth="1.1"/></>,
  list: <><rect x="2" y="2" width="12" height="12" rx="2" fill="currentColor" stroke="none"/><path d="M5 5.4h6M5 8h6m-6 2.6h6" stroke="white" strokeWidth="1"/></>,
  calendar: <><rect x="2" y="3.5" width="12" height="10.5" rx="2" fill="currentColor" stroke="none"/><path d="M5 2v3m6-3v3M3 7h10" strokeWidth="1.3"/><path d="M3.5 7h9" stroke="white" strokeWidth="1"/></>,
  search: <><circle cx="7" cy="7" r="4.4"/><path d="m10.4 10.4 3 3"/></>,
  filter: <path d="M2.2 3h11.6v2.1L9.4 9.3v3.6l-2.8 1V9.3L2.2 5.1z" fill="currentColor" stroke="none"/>,
  plus: <><circle cx="8" cy="8" r="6.3" fill="currentColor" stroke="none"/><path d="M5.5 8h5M8 5.5v5" stroke="white" strokeWidth="1.25"/></>,
  dots: <path d="M3.1 8h.01M8 8h.01M12.9 8h.01" strokeWidth="2.2"/>,
  clip: <path d="m6.4 10 4.1-4a1.3 1.3 0 0 1 1.8 1.8l-5.2 5.1a2.7 2.7 0 0 1-3.8-3.8l5.6-5.6a2.1 2.1 0 0 1 3 3l-5.3 5.3"/>,
  flag: <><path d="M3.2 14V2.1"/><path d="M3.3 2.9c3.6-3.3 5.8 2.2 9.5.2v6c-3.7 2-6-3.4-9.5-.2z" fill="currentColor" stroke="none"/></>,
  close: <path d="m4 4 8 8m0-8-8 8"/>,
  check: <path d="m3 8 3 3 7-7"/>,
  left: <path d="m10 3-5 5 5 5"/>,
  right: <path d="m6 3 5 5-5 5"/>,
}
function Icon({ name, size = 'size-[17px]' }: { name: string; size?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={`${size} shrink-0`}>{glyphs[name]}</svg>
}

const stages = [
  { name: 'To do', dot: 'border border-[#737376]' },
  { name: 'In progress', dot: 'bg-[#141416]' },
  { name: 'In review', dot: 'bg-[#88888e]' },
  { name: 'Done', dot: 'bg-[#658769]' },
] as const
type Stage = typeof stages[number]['name']
type Project = {
  id: number; stage: Stage; client: string; name: string; description: string; completed: number; total: number;
  comments: number; files: number; due: string; people: number[]; urgent: boolean;
}
function seed(id: number, stage: Stage, client: string, name: string, description: string, completed: number, total: number, due: string, comments: number, files: number, people: number[], urgent = false): Project {
  return { id, stage, client, name, description, completed, total, due: `2026-${due}`, comments, files, people, urgent }
}
const initialProjects = [
  seed(1, 'To do', 'Ledgerly', 'Payments dashboard', 'Unify payouts, refunds and balances in one simple view.', 0, 14, '11-18', 2, 1, [0, 1, 2]),
  seed(2, 'To do', 'Northwind Labs', 'Staff onboarding', 'Write and design the new starter welcome sequence.', 2, 10, '11-21', 4, 0, [1, 2, 3]),
  seed(3, 'To do', 'Kite Health', 'Help center refresh', 'New information architecture, search and article templates.', 0, 8, '12-02', 1, 2, [2, 3, 0]),
  seed(4, 'To do', 'Kite Health', 'Wireframe', 'Wireframe for stupidfish Q4 plan', 0, 8, '12-08', 0, 0, [2, 1, 3]),
  seed(5, 'In progress', 'Ledgerly', 'Billing Revamp', 'Move plans to usage-based billing with new invoices.', 9, 20, '11-03', 12, 5, [3, 0, 1], true),
  seed(6, 'In progress', 'Northwind Labs', 'Atlas Mobile App', 'Rebuild onboarding and the home feed for iOS and Android.', 18, 24, '11-12', 8, 3, [0, 1, 2]),
  seed(7, 'In progress', 'Mono Labs', 'Analytics Hub', 'Custom reports, saved views and CSV exports.', 12, 20, '11-20', 6, 2, [1, 2, 3]),
  seed(8, 'In review', 'Fieldwork Studio', 'Brand Refresh', 'Final logo, colors and brand guidelines for review.', 22, 25, '11-10', 9, 4, [2, 3, 0]),
  seed(9, 'In review', 'maydin.co', 'Chat notifications', 'Mentions, threads and quiet hours across the workspace.', 10, 12, '11-14', 3, 2, [3, 0, 1]),
  seed(10, 'Done', 'Mono Labs', 'Workspace permissions', 'Define team roles and simplify access management.', 12, 12, '10-23', 5, 1, [1, 3, 2]),
  seed(11, 'Done', 'maydin.co', 'Marketing site', 'Update the site with the latest product messaging.', 16, 16, '10-29', 7, 3, [0, 2, 3]),
]
const people = [
  { name: 'Sofia', bg: '#f68362', hair: '#9a3c20', skin: '#f7c6a7', shirt: '#f25323' },
  { name: 'Jamie', bg: '#8daed2', hair: '#5e4b42', skin: '#e5bfac', shirt: '#dee8f0' },
  { name: 'Morgan', bg: '#363339', hair: '#171517', skin: '#bd8b73', shirt: '#201f24' },
  { name: 'Avery', bg: '#d8b696', hair: '#3a2522', skin: '#eab79b', shirt: '#5c3931' },
]
function Avatars({ ids }: { ids: number[] }) {
  return <div className="flex shrink-0 -space-x-2" aria-label={ids.length ? ids.map((id) => people[id].name).join(', ') : 'No assignees'} role="img">
    {ids.map((id, i) => {
      const p = people[id]
      return <svg key={id} aria-hidden="true" viewBox="0 0 30 30" className="size-[27px] rounded-full border-[1.5px] border-white" style={{ zIndex: ids.length - i }}>
        <title>{p.name}</title><rect width="30" height="30" fill={p.bg}/><path d="m0 19 13-7 17 3v15H0z" fill={p.shirt}/>
        {id === 1 ? <path d="M0 17q8-5 15 0t15 1v4q-6 4-15-1T0 22m0 3q8-4 15 0t15 0v3q-7 3-15 0T0 28" fill="#f1f5fa"/> : <><path d="M8 17C4 9 8 3 15 3s10 7 7 17l-4 2H9Z" fill={p.hair}/><path d="M4 30c1-7 6-9 11-9s10 2 11 9" fill={p.shirt}/><path d="M11 18h7v5l-3 2-4-2Z" fill={p.skin}/><path d="M10 10c4 0 6-2 7-3 1 3 3 4 4 4v4c0 3-3 6-6 6s-5-3-5-6Z" fill={p.skin}/><path d="M12.3 13.5h.25m4.5 0h.25m-3.7 3c.6.6 1.3.7 2.1 0" stroke="#523932" strokeWidth=".75" strokeLinecap="round"/></>}
      </svg>
    })}
  </div>
}

const progress = (p: Project) => p.total ? Math.round(p.completed / p.total * 100) : 0
const dateLabel = (value: string) => value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: '2-digit' }) : 'No due date'
const views = [{ name: 'Board', icon: 'grid' }, { name: 'List', icon: 'list' }, { name: 'Timeline', icon: 'calendar' }] as const
type View = typeof views[number]['name']
const sidebarGroups = [
  { name: 'Workspace', items: [{ name: 'Overview', icon: 'grid' }, { name: 'Projects', icon: 'folder' }, { name: 'Analytics', icon: 'chart' }, { name: 'Reports', icon: 'report' }, { name: 'Chat', icon: 'chat' }] },
  { name: 'Finance', items: [{ name: 'Payments', icon: 'wallet' }, { name: 'Cards', icon: 'card' }] },
  { name: 'People', items: [{ name: 'Users', icon: 'users' }, { name: 'Staffs', icon: 'badge' }] },
]
const pill = 'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full px-3.5 text-sm font-medium'
const menuRow = 'flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm hover:bg-[#f2f2f2]'
const inputClass = 'min-h-11 w-full min-w-0 rounded-xl border border-[#e4e4e6] bg-[#fafafa] px-3 py-2 text-sm'

function Popover({ id, label, content, active = false, trigger }: { id: string; label: string; content: (close: () => void) => ReactNode; active?: boolean; trigger: (expanded: boolean) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  function close() { setOpen(false); button.current?.focus() }
  useEffect(() => {
    if (!open) return
    panel.current?.querySelector<HTMLElement>('button, input, select')?.focus()
    const outside = (event: PointerEvent) => { if (!host.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  return <div ref={host} className="relative shrink-0" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }} onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); close() } }}>
    <button ref={button} type="button" aria-label={label} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} className={active ? `${pill} bg-[#19191b] text-white` : id === 'project-filters' ? `${pill} bg-white hover:bg-[#ebebed]` : 'grid size-11 place-items-center rounded-full text-[#626268] hover:bg-black/5'}>{trigger(open)}</button>
    {open && <div id={id} ref={panel} className="absolute top-full right-0 z-30 mt-0.5 w-max max-w-[min(16rem,84vw)] rounded-xl border border-[#e7e7e8] bg-white p-1.5 shadow-[0_8px_28px_#1010151a]">{content(close)}</div>}
  </div>
}

function Progress({ project }: { project: Project }) {
  const value = progress(project)
  return <div className="flex items-center gap-2 text-[14px] font-medium">
    <svg aria-hidden="true" viewBox="0 0 22 22" className="size-[21px] shrink-0 -rotate-90">
      <circle cx="11" cy="11" r="8.25" fill="none" stroke="#ebebec" strokeWidth="2.6"/>
      {value > 0 && <circle cx="11" cy="11" r="8.25" pathLength="100" fill="none" stroke={project.urgent ? '#bf4010' : '#19191b'} strokeWidth="2.6" strokeLinecap="round" strokeDasharray={`${value} 100`}/>}
    </svg>
    <span>{project.completed}/{project.total} tasks</span><span className="ml-auto font-semibold">{value}%</span>
  </div>
}

function Card({ project, edit, move }: { project: Project; edit: (project: Project) => void; move: (project: Project, stage: Stage) => void }) {
  return <article className="relative rounded-[15px] border border-[#eeeeef] bg-white px-4 pt-3.5 pb-3 shadow-[0_1px_3px_#11111606]">
    <div className="flex min-h-6 flex-wrap items-center gap-1.5 pr-9">
      <span className="rounded-full bg-[#f2f2f2] px-2 py-0.5 text-xs leading-4 font-medium text-[#353537]">{project.client || 'Internal'}</span>
      {project.urgent && <span className="flex items-center gap-1 rounded-full bg-[#fff1e9] px-2 py-0.5 text-xs leading-4 font-semibold text-[#91330f]"><Icon name="flag" size="size-3"/>Urgent</span>}
    </div>
    <div className="absolute top-1 right-1">
      <Popover id={`project-actions-${project.id}`} label={`Actions for ${project.name}`} trigger={() => <Icon name="dots" size="size-4"/>} content={(close) => <>
        <button type="button" className={menuRow} onClick={() => { close(); edit(project) }}>Edit project</button>
        <p className="px-3 pt-2 pb-0.5 text-sm font-medium text-[#626267]">Move to</p>
        {stages.filter(({ name }) => name !== project.stage).map(({ name }) => <button type="button" key={name} className={menuRow} onClick={() => { close(); move(project, name) }}>{name}</button>)}
      </>}/>
    </div>
    <h3 className="mt-3 text-base leading-5 font-semibold tracking-[-0.035em]"><button type="button" className="relative text-left before:absolute before:inset-y-[-11px] before:inset-x-0 hover:underline" onClick={() => edit(project)}>{project.name}</button></h3>
    <p className="mt-1.5 mb-3 text-sm leading-[19px] text-[#606065]">{project.description || 'No description yet.'}</p>
    <Progress project={project}/>
    <div className="mt-3.5 flex min-h-[43px] items-center justify-between gap-x-2 gap-y-1 border-t border-[#eeeeef] pt-2.5">
      <Avatars ids={project.people}/>
      <div className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-1 text-xs text-[#424247]">
        <span className="flex items-center gap-1" aria-label={`${project.comments} comments`}><span className="text-[#77777e]"><Icon name="chat" size="size-3.5"/></span>{project.comments}</span>
        <span className="flex items-center gap-1" aria-label={`${project.files} attachments`}><span className="text-[#75757b]"><Icon name="clip" size="size-3.5"/></span>{project.files}</span>
        <span className="flex items-center gap-1 whitespace-nowrap rounded-full bg-[#f7f7f8] px-1.5 py-0.5 font-medium"><Icon name="calendar" size="size-3"/>{dateLabel(project.due)}</span>
      </div>
    </div>
  </article>
}

function ProjectForm({ project, stage, cancel, save }: { project?: Project; stage: Stage; cancel: () => void; save: (data: Omit<Project, 'id'>) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const read = (field: string) => String(data.get(field) ?? '').trim()
    if (!read('name')) return
    const total = Number(read('total'))
    save({ name: read('name'), description: read('description'), client: read('client'), stage: read('stage') as Stage, total, completed: Math.min(Number(read('completed')), total), due: read('due'), urgent: data.has('urgent'), people: data.getAll('people').map(Number), comments: project?.comments ?? 0, files: project?.files ?? 0 })
  }
  const field = (label: string, control: ReactNode) => <label className="grid min-w-0 gap-1.5 text-sm font-medium">{label}{control}</label>
  return <dialog ref={dialog} onCancel={cancel} aria-labelledby="project-form-title" className="m-auto max-h-[90dvh] w-[min(92vw,34rem)] overflow-y-auto rounded-[20px] border border-[#e7e7e8] bg-white p-5 text-[#171719] shadow-xl backdrop:bg-black/25 sm:p-6">
    <form onSubmit={submit} className="grid gap-3.5">
      <div className="flex items-center justify-between gap-2"><h2 id="project-form-title" className="text-2xl font-semibold tracking-tight">{project ? 'Edit project' : 'Add project'}</h2><button type="button" aria-label="Close project form" onClick={cancel} className="grid size-11 place-items-center rounded-full bg-[#f3f3f4] hover:bg-[#e9e9eb]"><Icon name="close"/></button></div>
      {field('Project name', <input name="name" autoFocus required defaultValue={project?.name} className={inputClass}/>)}
      {field('Description', <textarea name="description" rows={2} defaultValue={project?.description} className={inputClass}/>)}
      <div className="grid gap-3 sm:grid-cols-2">
        {field('Client', <input name="client" defaultValue={project?.client} className={inputClass}/>)}
        {field('Stage', <select name="stage" defaultValue={stage} className={inputClass}>{stages.map(({ name }) => <option key={name}>{name}</option>)}</select>)}
        {field('Total tasks', <input name="total" type="number" min="0" max="9999" required defaultValue={project?.total ?? 0} className={inputClass}/>)}
        {field('Completed tasks', <input name="completed" type="number" min="0" max="9999" required defaultValue={project?.completed ?? 0} className={inputClass}/>)}
        {field('Due date', <input name="due" type="date" defaultValue={project?.due} className={inputClass}/>)}
        <label className="flex min-h-11 items-center gap-2 self-end text-sm font-medium"><input type="checkbox" name="urgent" defaultChecked={project?.urgent} className="size-4 accent-[#171719]"/> Mark as urgent</label>
      </div>
      <fieldset className="min-w-0"><legend className="text-sm font-medium">Assignees</legend><div className="flex flex-wrap gap-x-4">{people.map((person, id) => <label key={person.name} className="flex min-h-11 items-center gap-1.5 text-sm"><input type="checkbox" name="people" value={id} defaultChecked={project?.people.includes(id)} className="size-4 accent-[#171719]"/>{person.name}</label>)}</div></fieldset>
      <p className="text-sm text-[#626267]">Changes stay in this preview until you reload.</p>
      <div className="flex justify-end gap-2"><button type="button" onClick={cancel} className={`${pill} bg-[#f0f0f2] hover:bg-[#e6e6e8]`}>Cancel</button><button type="submit" className={`${pill} bg-[#171719] text-white hover:bg-[#343438]`}>{project ? 'Save changes' : 'Add project'}</button></div>
    </form>
  </dialog>
}

export default function ProjectsBoard() {
  const [projects, setProjects] = useState(initialProjects)
  const [page, setPage] = useState('Projects')
  const [view, setView] = useState<View>('Board')
  const [query, setQuery] = useState('')
  const [stageFilter, setStageFilter] = useState<Stage | ''>('')
  const [urgentOnly, setUrgentOnly] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [sort, setSort] = useState<Partial<Record<Stage, 'due' | 'name'>>>({})
  const [editor, setEditor] = useState<{ stage: Stage; project?: Project } | null>(null)
  const [notice, setNotice] = useState('')
  const rail = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const nextId = useRef(initialProjects.length + 1)
  const nav = (name: string) => { setPage(name); setMobileNav(false) }
  const edit = (project: Project) => setEditor({ stage: project.stage, project })
  const move = (project: Project, stage: Stage) => { setProjects((items) => items.map((item) => item.id === project.id ? { ...item, stage } : item)); setNotice(`${project.name} moved to ${stage}.`) }
  const filtering = Boolean(stageFilter || urgentOnly)
  const visible = projects.filter((p) => (!stageFilter || p.stage === stageFilter) && (!urgentOnly || p.urgent) && `${p.name} ${p.description} ${p.client}`.toLowerCase().includes(query.trim().toLowerCase()))
  const displayStages = stageFilter ? stages.filter((stage) => stage.name === stageFilter) : stages
  const totalTasks = projects.reduce((sum, project) => sum + project.total, 0)
  const completeTasks = projects.reduce((sum, project) => sum + project.completed, 0)
  const reset = () => { setStageFilter(''); setUrgentOnly(false); setQuery('') }
  const stageItems = (stage: Stage) => {
    const items = visible.filter((project) => project.stage === stage)
    if (sort[stage] === 'due') items.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))
    if (sort[stage] === 'name') items.sort((a, b) => a.name.localeCompare(b.name))
    return items
  }
  const save = (data: Omit<Project, 'id'>) => {
    if (!editor) return
    const project = { ...data, id: editor.project?.id ?? nextId.current++ }
    setProjects((items) => editor.project ? items.map((item) => item.id === project.id ? project : item) : [...items, project])
    if (!editor.project) reset()
    setNotice(`${project.name} ${editor.project ? 'updated' : 'added'}.`)
    setEditor(null)
  }
  const navItem = (name: string, icon: string) => {
    const badge = name === 'Projects' ? projects.length : name === 'Overview' ? stages.length : undefined
    return <button key={name} type="button" aria-label={name} aria-current={page === name ? 'page' : undefined} title={collapsed ? name : undefined} onClick={() => nav(name)} className={`flex min-h-[46px] w-full items-center gap-3 rounded-[13px] px-3.5 text-left text-[16px] ${collapsed ? 'lg:justify-center lg:px-0' : ''} ${page === name ? 'bg-[#f0f0ed] font-semibold text-[#111113]' : 'text-[#363639] hover:bg-[#f7f7f7]'}`}>
      <span className={page === name ? 'text-[#121213]' : 'text-[#727277]'}><Icon name={icon} size="size-5"/></span><span className={`flex-1 ${collapsed ? 'lg:hidden' : ''}`}>{name}</span>{badge !== undefined && <span className={`rounded-full px-1.5 py-0.5 text-xs leading-4 font-semibold ${collapsed ? 'lg:hidden' : ''} ${page === name ? 'bg-white' : 'bg-[#f0f0f0]'}`}>{badge}</span>}
    </button>
  }

  return <div className={`min-h-dvh bg-[#f3f3f5] text-[#171719] lg:grid lg:items-start ${collapsed ? 'lg:grid-cols-[76px_minmax(0,1fr)]' : 'lg:grid-cols-[clamp(224px,25.7vw,290px)_minmax(0,1fr)]'}`}>
    <aside className={`z-20 flex flex-col border-b border-[#ececee] bg-white px-4 lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:border-r lg:border-b-0 ${collapsed ? 'lg:px-2' : 'lg:px-5'}`} aria-label="Workspace sidebar">
      <div className={`hidden items-center gap-[8px] pt-[23px] pl-1 lg:flex ${collapsed ? 'lg:justify-center lg:gap-1 lg:pl-0' : ''}`} aria-hidden="true">
        {['bg-[#ed5a56]', 'bg-[#edb335]', 'bg-[#30b856]'].map((color) => <span key={color} className={`size-[13px] rounded-full border border-black/8 ${color} ${collapsed ? 'lg:size-2.5' : ''}`}/>)}
      </div>
      <div className={`flex min-h-[72px] items-center gap-3 border-[#efeff0] lg:mt-3 lg:min-h-[78px] lg:border-b lg:pb-2 ${collapsed ? 'lg:flex-col lg:gap-1 lg:pt-2' : ''}`}>
        <div className="grid size-[42px] shrink-0 place-items-center rounded-full bg-[#111113] text-white"><Icon name="dots" size="size-5"/></div>
        <div className={`min-w-0 flex-1 ${collapsed ? 'lg:hidden' : ''}`}><p className="text-[23px] leading-7 font-semibold tracking-[-0.055em]">maydin.co</p><p className="text-sm leading-5 text-[#626267]">Pro workspace</p></div>
        <button type="button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)} className="hidden size-11 shrink-0 place-items-center rounded-xl text-[#717178] hover:bg-[#f2f2f3] lg:grid"><Icon name="panel" size="size-5"/></button>
        <button type="button" aria-label={mobileNav ? 'Close workspace navigation' : 'Open workspace navigation'} aria-expanded={mobileNav} onClick={() => setMobileNav(!mobileNav)} className="grid size-11 place-items-center rounded-xl bg-[#f1f1f2] text-[#545459] lg:hidden"><Icon name={mobileNav ? 'close' : 'panel'} size="size-5"/></button>
      </div>
      <nav aria-label="Workspace" className={`${mobileNav ? 'block border-t border-[#efeff0] pb-3' : 'hidden'} lg:block lg:border-0 lg:pb-0`}>
        {sidebarGroups.map(({ name, items }) => <div key={name} className="mt-5 lg:mt-[21px]">
          <p className={`mb-2 text-sm font-medium uppercase text-[#66666b] ${collapsed ? 'lg:sr-only' : ''}`}>{name}</p>
          <div>{items.map((item) => navItem(item.name, item.icon))}</div>
        </div>)}
      </nav>
      <div className={`${mobileNav ? 'block' : 'hidden'} mt-auto pt-4 pb-[24px] lg:block`}>
        <div className="border-t border-[#efeff0] pt-4">{navItem('Settings', 'gear')}</div>
        {!collapsed && <div className="mt-5 rounded-[16px] bg-[#f0f0ed] px-4 py-4">
          <div className="flex justify-between gap-2 text-sm font-semibold"><span>Storage</span><span>72%</span></div>
          <div role="progressbar" aria-label="Storage usage" aria-valuenow={72} className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#dededb]"><span className="block h-full w-[72%] rounded-full bg-[#df4811]"/></div>
          <p className="mt-2 text-sm text-[#5c5c60]">36.2 GB of 50 GB used</p>
        </div>}
      </div>
    </aside>

    <main className="min-w-0 pb-8">
      <header className="px-4 pt-5 sm:px-7 lg:px-[34px] lg:pt-[29px]">
        <div className="inline-flex items-center gap-2.5 rounded-full border border-[#ececef] bg-[#fdfdfd] px-3 py-1.5 text-sm leading-5"><span className="text-[#626267]">Workspace</span><span className="text-[#737378]" aria-hidden="true">/</span><span className="font-semibold">{page}</span></div>
        <h1 className="mt-6 text-[clamp(2.15rem,4vw,2.625rem)] leading-tight font-semibold tracking-[-0.065em] lg:mt-[26px]">{page}</h1>
        {page === 'Projects' && <p className="mt-2.5 text-base text-[#515156]">{projects.length} projects across {stages.length} stages · Q4 2026</p>}
      </header>

      {page === 'Projects' ? <>
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 px-4 sm:px-7 lg:mt-[21px] lg:px-[34px]">
          <div role="tablist" aria-label="Project views" className="flex max-w-full items-center gap-0.5 rounded-full bg-[#e9e9ed] p-1" onKeyDown={(event) => {
            const index = views.findIndex((item) => item.name === view)
            const next = event.key === 'ArrowRight' ? (index + 1) % views.length : event.key === 'ArrowLeft' ? (index + views.length - 1) % views.length : event.key === 'Home' ? 0 : event.key === 'End' ? views.length - 1 : -1
            if (next >= 0) { event.preventDefault(); setView(views[next].name); event.currentTarget.querySelectorAll('button')[next].focus() }
          }}>
            {views.map((item) => <button key={item.name} type="button" id={`projects-${item.name}`} role="tab" aria-controls="project-view" aria-selected={view === item.name} tabIndex={view === item.name ? 0 : -1} onClick={() => setView(item.name)} className={`${pill} min-h-9 px-2.5 sm:px-3 ${view === item.name ? 'bg-white font-semibold shadow-[0_1px_4px_#18181b13]' : 'text-[#47474d] hover:bg-white/60'}`}><Icon name={item.icon} size="size-3.5"/>{item.name}</button>)}
          </div>
          <label className="flex min-h-11 w-[min(100%,14rem)] items-center gap-2 rounded-full border border-transparent bg-white px-3 text-[#68686d] focus-within:border-[#a6a6ab]">
            <Icon name="search" size="size-4"/><input ref={search} aria-label="Search projects" placeholder="Search projects" value={query} onChange={(event) => setQuery(event.target.value)} className="min-w-0 flex-1 text-sm text-[#171719] outline-none! placeholder:text-[#626267]"/>
            {!!query && <button type="button" aria-label="Clear search" className="-mr-2 grid size-8 shrink-0 place-items-center rounded-full hover:bg-[#f3f3f5]" onClick={() => { setQuery(''); search.current?.focus() }}><Icon name="close" size="size-3.5"/></button>}
          </label>
          <Popover id="project-filters" label="Filter projects" active={filtering} trigger={() => <><Icon name="filter" size="size-4"/>Filter</>} content={(close) => <>
            <p className="px-3 py-1.5 text-sm font-semibold">Stage</p>
            {(['', ...stages.map(({ name }) => name)] as const).map((stage) => <button type="button" key={stage} aria-pressed={stageFilter === stage} className={menuRow} onClick={() => { setStageFilter(stage); close() }}>{stage || 'All stages'}{stageFilter === stage && <Icon name="check"/>}</button>)}
            <button type="button" aria-pressed={urgentOnly} className={`${menuRow} border-t border-[#ededee]`} onClick={() => { setUrgentOnly(!urgentOnly); close() }}>Urgent only{urgentOnly && <Icon name="check"/>}</button>
          </>}/>
          {(filtering || query.trim()) && <button type="button" className={`${pill} text-[#55555a] hover:bg-white`} onClick={reset}>Clear filters</button>}
        </div>

        <div id="project-view" role="tabpanel" aria-labelledby={`projects-${view}`} className="mt-5 lg:mt-[23px]">
          {view === 'Board' ? <>
            <div ref={rail} tabIndex={0} role="region" aria-label="Project board, scroll horizontally to see all stages" className="overflow-x-auto px-4 pb-4 focus-visible:outline-2 focus-visible:outline-offset-[-3px] sm:px-7 lg:px-[34px]">
              <div className="grid w-max auto-cols-[min(20.75rem,calc(100vw-2.5rem))] grid-flow-col items-start gap-3 lg:auto-cols-[clamp(19rem,30.45vw,21.4rem)]">
                {displayStages.map(({ name, dot }) => {
                  const items = stageItems(name)
                  return <section key={name} aria-label={`${name} projects`} className="min-w-0 rounded-[20px] border border-[#e9e9eb] bg-[#eaeaed] px-2 pb-1.5 shadow-[0_4px_12px_#1b1b2405]">
                    <div className="flex min-h-[47px] items-center gap-2 pr-0.5 pl-2">
                      <span className={`size-2 shrink-0 rounded-full ${dot}`} aria-hidden="true"/><h2 className="text-sm font-semibold">{name}</h2><span className="rounded-full bg-white px-[7px] text-xs leading-[18px] font-semibold">{items.length}</span>
                      <div className="ml-auto flex items-center -space-x-2">
                        <button type="button" aria-label={`Add project to ${name}`} className="grid size-11 place-items-center rounded-full text-[#484850] hover:bg-black/5" onClick={() => setEditor({ stage: name })}><Icon name="plus" size="size-[17px]"/></button>
                        <Popover id={`stage-actions-${name.replaceAll(' ', '-')}`} label={`${name} options`} trigger={() => <Icon name="dots" size="size-4"/>} content={(close) => <>
                          <button type="button" className={menuRow} onClick={() => { setSort((previous) => ({ ...previous, [name]: 'name' })); close() }}>Sort by name {sort[name] === 'name' && <Icon name="check"/>}</button>
                          <button type="button" className={menuRow} onClick={() => { setSort((previous) => ({ ...previous, [name]: 'due' })); close() }}>Sort by due date {sort[name] === 'due' && <Icon name="check"/>}</button>
                        </>}/>
                      </div>
                    </div>
                    <div className="grid gap-2.5">
                      {items.map((project) => <Card key={project.id} project={project} edit={edit} move={move}/>)}
                      {!items.length && <p className="rounded-[13px] bg-white p-4 text-sm text-[#626267]">{query.trim() || filtering ? 'No matching projects.' : 'No projects in this stage yet.'}</p>}
                    </div>
                    <button type="button" className="mt-1 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-sm text-[#5d5d63] hover:bg-white/65" onClick={() => setEditor({ stage: name })}><Icon name="plus" size="size-3.5"/>Add project</button>
                  </section>
                })}
              </div>
            </div>
            {!stageFilter && <div className="flex justify-end gap-1 px-4 sm:px-7 lg:px-[34px] 2xl:hidden">
              <button type="button" onClick={() => rail.current?.scrollBy({ left: -350 })} aria-label="Scroll board left" className="grid size-11 place-items-center rounded-full bg-white hover:bg-[#eaeaed]"><Icon name="left"/></button><button type="button" onClick={() => rail.current?.scrollBy({ left: 350 })} aria-label="Scroll board right" className="grid size-11 place-items-center rounded-full bg-white hover:bg-[#eaeaed]"><Icon name="right"/></button>
            </div>}
          </> : <div className="px-4 sm:px-7 lg:px-[34px]">
            {view === 'List' ? <div className="overflow-x-auto rounded-[16px] border border-[#e7e7e9] bg-white" tabIndex={0} role="region" aria-label="Project list">
              <table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-[#ededf0]"><tr>{['Project', 'Stage', 'Due date', 'Progress'].map((label) => <th key={label} scope="col" className="px-4 py-3 font-medium">{label}</th>)}</tr></thead>
                <tbody>{displayStages.flatMap(({ name }) => stageItems(name)).map((p) => <tr key={p.id} className="border-t border-[#efeff1]"><td className="px-4"><button type="button" onClick={() => edit(p)} className="min-h-12 text-left font-semibold hover:underline">{p.name}</button></td><td className="px-4">{p.stage}</td><td className="px-4 whitespace-nowrap">{dateLabel(p.due)}</td><td className="w-48 px-4"><Progress project={p}/></td></tr>)}
                {!visible.length && <tr><td className="p-4 text-[#626267]" colSpan={4}>No matching projects.</td></tr>}</tbody>
              </table>
            </div> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {Array.from(new Set(visible.map((p) => p.due.slice(0, 7)))).sort((a, b) => (a || '9999').localeCompare(b || '9999')).map((month) => <section key={month} className="rounded-[17px] bg-[#eaeaed] p-2.5">
                <h2 className="px-2 py-2 text-sm font-semibold">{month ? new Date(`${month}-01T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : 'Unscheduled'}</h2>
                <div className="grid gap-1.5">{visible.filter((p) => p.due.slice(0, 7) === month).sort((a, b) => a.due.localeCompare(b.due)).map((p) => <button type="button" key={p.id} onClick={() => edit(p)} className="grid min-h-14 grid-cols-[1fr_auto] items-center gap-2 rounded-xl bg-white px-3 text-left text-sm hover:bg-[#fafafa]"><span className="font-medium">{p.name}</span><span className="whitespace-nowrap text-[#626267]">{dateLabel(p.due)}</span></button>)}</div>
              </section>)}
              {!visible.length && <p className="rounded-xl bg-white p-4 text-sm text-[#626267]">No matching projects.</p>}
            </div>}
            <button type="button" className={`${pill} mt-3 bg-white hover:bg-[#eaeaed]`} onClick={() => setEditor({ stage: stageFilter || 'To do' })}><Icon name="plus"/>Add project</button>
          </div>}
        </div>
      </> : <div className="mt-6 px-4 sm:px-7 lg:px-[34px]">
        {['Overview', 'Analytics', 'Reports'].includes(page) ? <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[['Projects', projects.length], ['Completed tasks', `${completeTasks}/${totalTasks}`], ['Done projects', projects.filter((project) => project.stage === 'Done').length]].map(([name, value]) => <div key={name} className="rounded-2xl border border-[#ececef] bg-white p-4"><p className="text-sm text-[#626267]">{name}</p><p className="mt-1 text-2xl font-semibold">{value}</p></div>)}
          </div>
          <div className="mt-4 flex flex-wrap gap-2"><button type="button" className={`${pill} bg-white hover:bg-[#eaeaed]`} onClick={() => nav('Projects')}><Icon name="folder"/>Open Projects</button>{page === 'Overview' && <a href="#teams" className={`${pill} bg-white hover:bg-[#eaeaed]`}><Icon name="users"/>Open Teams dashboard</a>}</div>
        </> : page === 'Users' || page === 'Staffs' ? <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{people.map((person, id) => <div key={person.name} className="flex items-center gap-2 rounded-xl bg-white p-4 text-sm font-medium"><Avatars ids={[id]}/><span>{person.name}<span className="block font-normal text-[#626267]">{projects.filter((p) => p.people.includes(id)).length} projects</span></span></div>)}</div>
          : <div className="rounded-2xl bg-white p-4 text-sm text-[#626267]">{page === 'Settings' ? 'maydin.co · Pro workspace. This preview does not connect to a live account.' : `${page} isn’t connected in this preview.`}</div>}
      </div>}
    </main>
    <div className="sr-only" role="status">{notice}</div>
    {editor && <ProjectForm project={editor.project} stage={editor.stage} cancel={() => setEditor(null)} save={save}/>}
  </div>
}
