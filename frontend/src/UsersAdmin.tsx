import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError, api } from './auth/AuthContext'
import { type Entry } from './erpData'
import { Badge, Field, Icon, Modal, Table, button, control, primary, type Column } from './erpUI'

interface Invitation { id: string; email: string; name: string; role: 'director' | 'assistant'; expiresAt: string }
/** What the server answers after sending (or trying to send) an invitation email. */
interface InviteResult { invitation: Invitation; emailSent: boolean; reason?: 'SMTP_NOT_CONFIGURED' | 'SEND_FAILED'; link?: string }
interface ApiUser { id: string; code: string; name: string; email: string; role: 'director' | 'assistant'; status: 'active' | 'inactive'; version: number; mustChangePassword: boolean }

const roleLabel = (r: ApiUser['role']) => (r === 'director' ? 'Director / Admin' : 'Assistant')
const columns: Column[] = [
  { key: 'code', label: 'User ID' }, { key: 'name', label: 'Name' }, { key: 'email', label: 'Email' },
  { key: 'roleLabel', label: 'Role' }, { key: 'statusLabel', label: 'Status', type: 'badge' }, { key: 'note', label: 'Password' },
]
const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Cannot reach the server.')

/** Users & Permissions: the real accounts, stored in the database. Director only. */
export default function UsersAdmin({ currentCode }: { currentCode: string }) {
  const [users, setUsers] = useState<ApiUser[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<ApiUser | 'new' | null>(null)
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [inviting, setInviting] = useState(false)
  const [inviteResult, setInviteResult] = useState<InviteResult | null>(null)
  const [secret, setSecret] = useState<{ name: string; code: string; email: string; password: string; reset: boolean } | null>(null)

  const load = useCallback(async () => {
    try {
      setUsers((await api<{ users: ApiUser[] }>('/api/users')).users)
      setInvitations((await api<{ invitations: Invitation[] }>('/api/users/invitations')).invitations)
      setError('')
    }
    catch (e) { setError(errorText(e)) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  const rows: Entry[] = users.map((u) => ({
    id: u.id, code: u.code, name: u.name, email: u.email, roleLabel: roleLabel(u.role),
    statusLabel: u.status === 'active' ? 'Active' : 'Inactive',
    note: u.mustChangePassword ? 'Temporary - must change' : 'Set by user',
  }))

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
      <p className="text-sm text-erp-muted">{loading ? 'Loading users…' : `${users.length} account${users.length === 1 ? '' : 's'} · changes are saved to the database`}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => setInviting(true)}><Icon name="arrow" />Invite user</button>
        <button type="button" className={primary} onClick={() => setEditing('new')}><Icon name="plus" />Add User</button>
      </div>
    </div>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <Table name="Users" rows={rows} columns={columns} action={(row) => setEditing(users.find((u) => u.id === row.id) ?? null)} />
    {invitations.length > 0 && <section className="rounded-xl border border-erp-line bg-white p-4" aria-label="Pending invitations">
      <h2 className="font-semibold">Pending invitations</h2>
      <p className="mb-2 text-sm text-erp-muted">Invited people appear in the list above once they open their link and choose a password.</p>
      <ul className="grid divide-y divide-erp-line">
        {invitations.map((i) => <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span className="min-w-0"><strong className="block truncate">{i.name}</strong><span className="block truncate text-erp-muted">{i.email} · {i.role === 'director' ? 'Director / Admin' : 'Assistant'} · expires {new Date(i.expiresAt).toLocaleDateString()}</span></span>
          <span className="flex gap-2">
            <button type="button" className={button} onClick={() => void resend(i)}>Resend</button>
            <button type="button" className={button} onClick={() => void revoke(i)}>Revoke</button>
          </span>
        </li>)}
      </ul>
    </section>}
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
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const typed = String(f.get('password') ?? '').trim()
    const data = { name: String(f.get('name')).trim(), email: String(f.get('email')).trim(), role: String(f.get('role')), ...(user ? { status: String(f.get('status')) } : typed ? { password: typed } : {}) }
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
        <Field label="Role"><select name="role" defaultValue={user?.role ?? 'assistant'} disabled={isSelf} className={control}><option value="assistant">Assistant</option><option value="director">Director / Admin</option></select></Field>
        {user && <Field label="Status"><select name="status" defaultValue={user.status} disabled={isSelf} className={control}><option value="active">Active</option><option value="inactive">Inactive (cannot sign in)</option></select></Field>}
      </div>
      {isSelf && <p className="text-sm text-erp-muted">This is your own account: you cannot change your role or disable it.</p>}
      {!user && <Field label="Password (optional)"><input name="password" type="text" autoComplete="off" minLength={10} placeholder="Leave empty to generate one" className={control} /></Field>}
      {!user && <p className="text-sm text-erp-muted">You give them this email and password to sign in. If you leave it empty, a password is generated and shown once after saving.</p>}
      {user && <div className="flex items-center gap-2 text-sm"><Badge value={user.status === 'active' ? 'Active' : 'Inactive'} /><button type="button" className={button} onClick={reset} disabled={busy}>Reset password</button></div>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" className={button} onClick={close}>Cancel</button><button type="submit" disabled={busy} className={`${primary} disabled:opacity-60`}>{busy ? 'Saving…' : 'Save'}</button></div>
    </form>
  </Modal>
}

function InviteForm({ close, done }: { close: () => void; done: (res: InviteResult) => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setError('')
    try {
      done(await api<InviteResult>('/api/users/invite', { method: 'POST', body: JSON.stringify({ name: String(f.get('name')).trim(), email: String(f.get('email')).trim(), role: String(f.get('role')) }) }))
    } catch (err) { setError(errorText(err)); setBusy(false) }
  }
  return <Modal title="Invite user" close={close}>
    <form onSubmit={submit} className="grid gap-3.5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Full name"><input name="name" required minLength={2} className={control} /></Field>
        <Field label="Email"><input name="email" type="email" required className={control} /></Field>
        <Field label="Role"><select name="role" defaultValue="assistant" className={control}><option value="assistant">Assistant</option><option value="director">Director / Admin</option></select></Field>
      </div>
      <p className="text-sm text-erp-muted">We email them a link. They open it, choose their own password and are signed in. You never see their password.</p>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" className={button} onClick={close}>Cancel</button><button type="submit" disabled={busy} className={`${primary} disabled:opacity-60`}>{busy ? 'Sending…' : 'Send invitation'}</button></div>
    </form>
  </Modal>
}

function InviteResultModal({ result, close }: { result: InviteResult; close: () => void }) {
  const { invitation: i } = result
  return <Modal title={result.emailSent ? 'Invitation sent' : 'Invitation created'} close={close}>
    <div className="grid gap-3 text-sm">
      {result.emailSent
        ? <p>An email with the sign-up link was sent to <strong>{i.email}</strong>. The link works once and expires on {new Date(i.expiresAt).toLocaleDateString()}.</p>
        : <>
          <p role="status" className="rounded-lg bg-amber-50 p-3 text-amber-900">{result.reason === 'SMTP_NOT_CONFIGURED' ? 'Email sending is not set up on the server yet, so nothing was emailed.' : 'The email could not be sent.'} Copy this link and send it to <strong>{i.email}</strong> yourself. It is shown only now.</p>
          <code className="break-all rounded-lg bg-erp-bg p-3 text-xs select-all">{result.link}</code>
          <div className="flex justify-end"><button type="button" className={button} onClick={() => void navigator.clipboard?.writeText(result.link ?? '')}>Copy link</button></div>
        </>}
      <div className="flex justify-end"><button type="button" className={primary} onClick={close}>Done</button></div>
    </div>
  </Modal>
}
