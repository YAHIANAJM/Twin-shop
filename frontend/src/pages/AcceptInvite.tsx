import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ApiError, checkInvite, useAuth, type InvitationInfo } from '../auth/AuthContext'
import { control, primary } from '../erpUI'
import AuthLayout from './AuthLayout'

const MIN = 10

/** Opened from the invitation email: /invitation#<token> (old links /accept-invite#<token> still work). The token is in the # part, so it is never sent to any server by the browser. */
export default function AcceptInvite() {
  const navigate = useNavigate()
  const { acceptInvite } = useAuth()
  const [token] = useState(() => window.location.hash.slice(1))
  const [info, setInfo] = useState<InvitationInfo | null>(null)
  const [state, setState] = useState<'checking' | 'ok' | 'invalid'>(token ? 'checking' : 'invalid')
  const [message, setMessage] = useState('')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (!token) return
    checkInvite(token).then((i) => { setInfo(i); setState('ok') }).catch((e) => { setMessage(e instanceof ApiError ? e.message : 'Cannot reach the server.'); setState('invalid') })
  }, [token])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setMessage('')
    if (password.length < MIN) return setMessage(`Choose a password of at least ${MIN} characters.`)
    if (password !== again) return setMessage('The two passwords do not match.')
    setBusy(true)
    try {
      await acceptInvite(token, password)
      setDone(true)
      window.history.replaceState(null, '', '/invitation') // remove the used token from the address bar
      navigate('/', { replace: true })
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Cannot reach the server.')
      setBusy(false)
    }
  }

  if (done) return <Navigate to="/" replace />
  return <AuthLayout onSubmit={submit}>
    {state === 'checking' && <p className="text-[15px] text-erp-muted">Checking your invitation…</p>}
    {state === 'invalid' && <>
      <div><h2 className="inline-block border-b-2 border-erp-amber pr-3 pb-1 text-[30px] leading-tight font-semibold tracking-[-0.04em]">Invitation not valid</h2></div>
      <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">{message || 'This invitation link is missing or incomplete. Open the link from your email again.'}</p>
      <Link to="/login" className={`${primary} w-full`}>Go to sign in</Link>
    </>}
    {state === 'ok' && info && <>
      <div className="mb-1">
        <h2 className="inline-block border-b-2 border-erp-amber pr-3 pb-1 text-[30px] leading-tight font-semibold tracking-[-0.04em]">Welcome, {info.name.split(' ')[0]}</h2>
        <p className="mt-3 text-[15px] text-erp-muted"><strong className="text-erp-text">{info.invitedBy ?? 'The Director'}</strong> invited you to Twin Shop with the role <strong className="text-erp-text">{info.role === 'director' ? 'Director / Admin' : 'Assistant'}</strong>.</p>
      </div>
      <div className="rounded-xl bg-erp-primary-soft p-3.5">
        <p className="mb-1.5 text-[12px] font-bold tracking-wide text-erp-primary uppercase">Pages you can open</p>
        {info.role === 'director' ? <p className="text-[14px]">Every page.</p>
          : info.pages?.length ? <ul className="grid gap-x-3 gap-y-1 text-[14px] sm:grid-cols-2">{info.pages.map((p) => <li key={p} className="flex items-center gap-1.5"><span aria-hidden="true" className="text-erp-primary">☑</span>{p}</li>)}</ul>
          : <p className="text-[14px]">{info.pages ? 'None yet - the Director will give you access.' : 'The default Assistant pages.'}</p>}
      </div>
      <p className="text-[14px] text-erp-muted">Choose a password for your account, then accept the invitation.</p>
      <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-erp-muted">Email</span><input type="email" value={info.email} readOnly autoComplete="username" className={`${control} bg-erp-bg`} /></label>
      <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-erp-muted">Choose a password (min. {MIN} characters)</span>
        <span className="relative block"><input type={show ? 'text' : 'password'} required minLength={MIN} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${control} pr-16`} />
          <button type="button" aria-pressed={show} onClick={() => setShow(!show)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md px-2 py-1 text-[13px] font-semibold text-erp-primary hover:bg-erp-primary-soft">{show ? 'Hide' : 'Show'}</button></span>
      </label>
      <label className="grid gap-1.5"><span className="text-[13px] font-semibold text-erp-muted">Repeat the password</span><input type={show ? 'text' : 'password'} required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className={control} /></label>
      {message && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">{message}</p>}
      <button type="submit" disabled={busy} className={`${primary} w-full disabled:opacity-60`}>{busy ? 'Accepting…' : 'Accept invitation'}</button>
    </>}
  </AuthLayout>
}
