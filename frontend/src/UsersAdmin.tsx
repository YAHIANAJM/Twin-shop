import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError, api } from './auth/AuthContext'
import { toast } from './erpToast'
import { type Entry } from './erpData'
import { navigation } from './erpModules'
import UserActivity from './UserActivity'
import { locale } from './i18n/translate'
import { Badge, Field, Icon, Modal, Table, button, control, primary, type Column } from './erpUI'

/** Invitations by email are switched off for now: accounts are created with Add User (email + password). Set to true to bring them back. */
const INVITES = false
interface Invitation { id: string; email: string; name: string; role: 'director' | 'assistant'; pages: string[] | null; invitedBy: string | null; expiresAt: string }
/** What the server answers after sending (or trying to send) an invitation email. */
interface InviteResult { invitation: Invitation; emailSent: boolean; reason?: 'SMTP_NOT_CONFIGURED' | 'SEND_FAILED'; link?: string }
interface ApiUser { id: string; code: string; name: string; email: string; role: 'director' | 'assistant'; status: 'active' | 'inactive'; version: number; mustChangePassword: boolean; pages: string[] | null }

const roleLabel = (r: ApiUser['role']) => (r === 'director' ? 'Director / Admin' : 'Assistant')
const columns: Column[] = [
  { key: 'code', label: 'User ID' }, { key: 'name', label: 'Name' }, { key: 'email', label: 'Email' },
  { key: 'roleLabel', label: 'Role' }, { key: 'statusLabel', label: 'Status', type: 'badge' }, { key: 'note', label: 'Password' },
]
/** Pages that can be given to an Assistant (User management and Settings stay Director only). */
const GRANTABLE = navigation.flatMap((g) => g.items.map(([n]) => String(n))).filter((n) => !['Users & Permissions', 'Settings'].includes(n))
const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Cannot reach the server.')

/** Users & Permissions: the real accounts, stored in the database. Director only. */
export default function UsersAdmin({ currentCode, logs }: { currentCode: string; logs: Entry[] }) {
  const [activityOf, setActivityOf] = useState<ApiUser | null>(null) // the person whose actions are shown in the side box
  const [users, setUsers] = useState<ApiUser[]>([])
  const setError = (message: string) => { if (message) toast(message, true) } // errors show as a toast, never inside the form
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<ApiUser | 'new' | null>(null)
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [inviting, setInviting] = useState(false)
  const [viewing, setViewing] = useState<Invitation | null>(null)
  const [inviteResult, setInviteResult] = useState<InviteResult | null>(null)
  const [secret, setSecret] = useState<{ name: string; code: string; email: string; password: string; reset: boolean } | null>(null)

  const load = useCallback(async () => {
    try {
      setUsers((await api<{ users: ApiUser[] }>('/api/users')).users)
      if (INVITES) setInvitations((await api<{ invitations: Invitation[] }>('/api/users/invitations')).invitations)
      setError('')
    }
    catch (e) { setError(errorText(e)) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  // Invited people show in the same list as "Pending" and turn "Active" when they accept (they then become a real user row).
  const rows: Entry[] = [
    ...invitations.map((i) => ({ id: `inv:${i.id}`, code: '—', name: i.name, email: i.email, roleLabel: roleLabel(i.role), statusLabel: 'Pending', note: `Invited by ${i.invitedBy ?? 'the Director'}` })),
    ...users.map((u) => ({
      id: u.id, code: u.code, name: u.name, email: u.email, roleLabel: roleLabel(u.role),
      statusLabel: u.status === 'active' ? 'Active' : 'Inactive',
      note: u.mustChangePassword ? 'Temporary - must change' : 'Set by user',
    })),
  ]

  async function resend(i: Invitation) {
    try { setInviteResult(await api<InviteResult>(`/api/users/invitations/${i.id}/resend`, { method: 'POST' })); void load() }
    catch (e) { setError(errorText(e)) }
  }
  async function revoke(i: Invitation) {
    if (!window.confirm(`Revoke the invitation for ${i.name}? Their link will stop working.`)) return
    try { await api(`/api/users/invitations/${i.id}`, { method: 'DELETE' }); void load() }
    catch (e) { setError(errorText(e)) }
  }

  return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-erp-muted">{loading ? 'Loading users…' : `${users.length} account${users.length === 1 ? '' : 's'}${invitations.length ? ` · ${invitations.length} pending invitation${invitations.length === 1 ? '' : 's'}` : ''} · changes are saved to the database`}</p>
      <div className="flex flex-wrap gap-2">
        {INVITES && <button type="button" className={button} onClick={() => setInviting(true)}><Icon name="arrow" />Invite user</button>}
        <button type="button" className={primary} onClick={() => setEditing('new')}><Icon name="plus" />Add User</button>
      </div>
    </div>
    <Table name="Users" rows={rows} columns={columns} action={(row) => { const inv = invitations.find((i) => `inv:${i.id}` === row.id); if (inv) setViewing(inv); else setEditing(users.find((u) => u.id === row.id) ?? null) }}
      menu={(row) => { const inv = invitations.find((i) => `inv:${i.id}` === row.id); const u = users.find((x) => x.id === row.id); return inv ? [{ label: 'See invitation', icon: 'eye', run: () => setViewing(inv) }] : [{ label: 'See activity', icon: 'clock', run: () => { if (u) setActivityOf(u) } }, { label: 'Edit user', icon: 'edit', run: () => setEditing(u ?? null) }] }} />
    {activityOf && <UserActivity name={activityOf.name} code={activityOf.code} logs={logs} close={() => setActivityOf(null)} />}
    {viewing && <PendingModal inv={viewing} close={() => setViewing(null)} resend={() => { const i = viewing; setViewing(null); void resend(i) }} revoke={() => { const i = viewing; setViewing(null); void revoke(i) }} />}
    {inviting && <InviteForm close={() => setInviting(false)} done={(res) => { setInviting(false); setInviteResult(res); void load() }} />}
    {inviteResult && <InviteResultModal result={inviteResult} close={() => setInviteResult(null)} />}
    {editing && <UserForm user={editing === 'new' ? null : editing} isSelf={editing !== 'new' && editing.code === currentCode ? true : false} close={() => setEditing(null)}
      done={(u, password, reset) => { setEditing(null); void load(); if (password) setSecret({ name: u.name, code: u.code, email: u.email, password, reset: Boolean(reset) }) }} />}
    {secret && <Modal title={secret.reset ? 'Password reset' : 'User created'} close={() => setSecret(null)}>
      <div className="grid gap-3 text-sm">
        <p><strong>{secret.name}</strong> ({secret.code}) · {secret.email}</p>
        <p>Give them this temporary password. <strong>It is shown only once</strong> and they must choose their own at first sign-in.</p>
        <code className="select-all rounded-lg bg-erp-bg p-3 text-center text-lg font-semibold tracking-wider">{secret.password}</code>
        <div className="flex justify-end gap-2">
          <button type="button" className={button} onClick={() => void navigator.clipboard?.writeText(secret.password)}>Copy</button>
          <button type="button" className={primary} onClick={() => setSecret(null)}>Done</button>
        </div>
      </div>
    </Modal>}
  </div>
}

function UserForm({ user, isSelf, close, done }: { user: ApiUser | null; isSelf: boolean; close: () => void; done: (u: ApiUser, temporaryPassword?: string, reset?: boolean) => void }) {
  const setError = (message: string) => { if (message) toast(message, true) } // errors show as a toast, never inside the form
  const [busy, setBusy] = useState(false)
  const [role, setRole] = useState<ApiUser['role']>(user?.role ?? 'assistant')
  const [pages, setPages] = useState<string[]>(user?.pages ?? (user ? GRANTABLE : ['Dashboard'])) // an existing user with no personal list = the Assistant default (every page except the admin ones); a new one starts with the Dashboard

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const typed = String(f.get('password') ?? '').trim()
    const data = { name: String(f.get('name')).trim(), email: String(f.get('email')).trim(), role: isSelf && user ? user.role : role, ...(user ? { status: String(f.get('status')), ...(role === 'assistant' ? { pages } : {}) } : { ...(typed ? { password: typed } : {}), ...(role === 'assistant' ? { pages } : {}) }) }
    setBusy(true); setError('')
    try {
      if (user) {
        const res = await api<{ user: ApiUser }>(`/api/users/${user.id}`, { method: 'PATCH', body: JSON.stringify({ ...data, version: user.version }) })
        done(res.user)
      } else {
        const res = await api<{ user: ApiUser; temporaryPassword: string }>('/api/users', { method: 'POST', body: JSON.stringify(data) })
        done(res.user, res.temporaryPassword, false)
      }
    } catch (err) { setError(errorText(err)); setBusy(false) }
  }

  async function reset() {
    if (!user || !window.confirm(`Reset the password of ${user.name}? They will be signed out everywhere.`)) return
    setBusy(true); setError('')
    try {
      const res = await api<{ user: ApiUser; temporaryPassword: string }>(`/api/users/${user.id}/reset-password`, { method: 'POST' })
      done(res.user, res.temporaryPassword, true)
    } catch (err) { setError(errorText(err)); setBusy(false) }
  }

  return <Modal title={user ? `Edit ${user.code}` : 'Add User'} close={close}>
    <form onSubmit={submit} className="grid gap-3.5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Full name"><input name="name" required minLength={2} defaultValue={user?.name} className={control} /></Field>
        <Field label="Email (used to sign in)"><input name="email" type="email" required defaultValue={user?.email} className={control} /></Field>
        <Field label="Role"><select name="role" value={role} onChange={(e) => setRole(e.target.value as ApiUser['role'])} disabled={isSelf} className={control}><option value="assistant">Assistant</option><option value="director">Director / Admin</option></select></Field>
        {user && <Field label="Status"><select name="status" defaultValue={user.status} disabled={isSelf} className={control}><option value="active">Active</option><option value="inactive">Inactive (cannot sign in)</option></select></Field>}
      </div>
      {role === 'assistant' && <PagePicker value={pages} onChange={setPages} />}
      {isSelf && <p className="text-sm text-erp-muted">This is your own account: you cannot change your role or disable it.</p>}
      {!user && <Field label="Password (optional)"><input name="password" type="text" autoComplete="off" minLength={10} placeholder="Leave empty to generate one" className={control} /></Field>}
      {!user && <p className="text-sm text-erp-muted">You give them this email and password to sign in. If you leave it empty, a password is generated and shown once after saving.</p>}
      {user && <div className="flex items-center gap-2 text-sm"><Badge value={user.status === 'active' ? 'Active' : 'Inactive'} /><button type="button" className={button} onClick={reset} disabled={busy}>Reset password</button></div>}
      <div className="flex justify-end gap-2"><button type="button" className={button} onClick={close}>Cancel</button><button type="submit" disabled={busy} className={`${primary} disabled:opacity-60`}>{busy ? 'Saving…' : 'Save'}</button></div>
    </form>
  </Modal>
}

/** Checkboxes: which pages an Assistant can see and open. */
function PagePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const toggle = (p: string) => onChange(value.includes(p) ? value.filter((x) => x !== p) : [...value, p])
  return <fieldset className="grid gap-2">
    <legend className="flex w-full items-center justify-between gap-2 text-[13px] font-semibold text-erp-muted"><span>Pages they can see and open</span>
      <span className="flex gap-3 text-[13px] font-semibold text-erp-primary"><button type="button" onClick={() => onChange(GRANTABLE)}>All</button><button type="button" onClick={() => onChange([])}>None</button></span></legend>
    <div className="grid gap-x-3 sm:grid-cols-2">{GRANTABLE.map((p) => <label key={p} className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" checked={value.includes(p)} onChange={() => toggle(p)} className="size-4 accent-[#2B2B2B]" />{p}</label>)}</div>
  </fieldset>
}

function InviteForm({ close, done }: { close: () => void; done: (res: InviteResult) => void }) {
  const setError = (message: string) => { if (message) toast(message, true) } // errors show as a toast, never inside the form
  const [busy, setBusy] = useState(false)
  const [role, setRole] = useState<'assistant' | 'director'>('assistant')
  const [pages, setPages] = useState<string[]>(['Dashboard'])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setError('')
    try {
      done(await api<InviteResult>('/api/users/invite', { method: 'POST', body: JSON.stringify({ firstName: String(f.get('firstName')).trim(), lastName: String(f.get('lastName')).trim(), email: String(f.get('email')).trim(), role, pages }) }))
    } catch (err) { setError(errorText(err)); setBusy(false) }
  }
  return <Modal title="Invite user" close={close}>
    <form onSubmit={submit} className="grid gap-3.5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First name"><input name="firstName" required maxLength={60} autoComplete="off" className={control} /></Field>
        <Field label="Last name"><input name="lastName" required maxLength={60} autoComplete="off" className={control} /></Field>
        <Field label="Email"><input name="email" type="email" required className={control} /></Field>
        <Field label="Role"><select value={role} onChange={(e) => setRole(e.target.value as typeof role)} className={control}><option value="assistant">Assistant</option><option value="director">Director / Admin</option></select></Field>
      </div>
      {role === 'assistant' ? <PagePicker value={pages} onChange={setPages} /> : <p className="rounded-lg bg-erp-primary-soft p-3 text-sm text-erp-primary">A Director / Admin can open every page.</p>}
      <p className="text-sm text-erp-muted">They receive an email saying you invited them, with their role and these pages. They open the invitation page and click Accept: the status changes from Pending to Active.</p>
      <div className="flex justify-end gap-2"><button type="button" className={button} onClick={close}>Cancel</button><button type="submit" disabled={busy} className={`${primary} disabled:opacity-60`}>{busy ? 'Sending…' : 'Send invitation'}</button></div>
    </form>
  </Modal>
}

function PendingModal({ inv, close, resend, revoke }: { inv: Invitation; close: () => void; resend: () => void; revoke: () => void }) {
  return <Modal title="Pending invitation" close={close}>
    <div className="grid gap-3 text-sm">
      <p><strong>{inv.name}</strong> · {inv.email}</p>
      <p className="flex flex-wrap items-center gap-2"><Badge value="Pending" /><span>{roleLabel(inv.role)}</span><span className="text-erp-muted">· invited by {inv.invitedBy ?? 'the Director'} · expires {new Date(inv.expiresAt).toLocaleDateString(locale())}</span></p>
      <div><p className="mb-1 text-[13px] font-semibold text-erp-muted">Pages</p>
        {inv.role === 'director' ? <p>Every page.</p> : inv.pages?.length ? <ul className="grid gap-1 sm:grid-cols-2">{inv.pages.map((p) => <li key={p}>☑ {p}</li>)}</ul> : <p>{inv.pages ? 'None yet.' : 'Default Assistant pages.'}</p>}</div>
      <p className="text-erp-muted">The status becomes Active as soon as they open the link and accept.</p>
      <div className="flex flex-wrap justify-end gap-2"><button type="button" className={button} onClick={revoke}>Revoke</button><button type="button" className={button} onClick={resend}>Resend email</button><button type="button" className={primary} onClick={close}>Close</button></div>
    </div>
  </Modal>
}

function InviteResultModal({ result, close }: { result: InviteResult; close: () => void }) {
  const { invitation: i } = result
  return <Modal title={result.emailSent ? 'Invitation sent' : 'Invitation created'} close={close}>
    <div className="grid gap-3 text-sm">
      {result.emailSent
        ? <p>The invitation email was sent to <strong>{i.email}</strong>. The link works once and expires on {new Date(i.expiresAt).toLocaleDateString(locale())}.</p>
        : <>
          <p role="status" className="rounded-lg bg-amber-50 p-3 text-amber-900">{result.reason === 'SMTP_NOT_CONFIGURED' ? 'Email sending is not set up on the server yet, so nothing was emailed.' : 'The email could not be sent.'} Copy this link and send it to <strong>{i.email}</strong> yourself. It is shown only now.</p>
          <code className="break-all rounded-lg bg-erp-bg p-3 text-xs select-all">{result.link}</code>
          <div className="flex justify-end"><button type="button" className={button} onClick={() => void navigator.clipboard?.writeText(result.link ?? '')}>Copy link</button></div>
        </>}
      <div className="flex justify-end"><button type="button" className={primary} onClick={close}>Done</button></div>
    </div>
  </Modal>
}
