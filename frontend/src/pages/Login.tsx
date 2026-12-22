import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ApiError, useAuth } from '../auth/AuthContext'
import AuthLayout from './AuthLayout'
import { control, primary } from '../erpUI'

/** Login screen: brand panel on the left, floating white card on the right. Signs in through POST /api/auth/login. */
export default function Login() {
  const navigate = useNavigate()
  // local development only: the dev server can pre-fill the form from the git-ignored .env.development.local (never part of a production build)
  const [email, setEmail] = useState(import.meta.env.DEV ? import.meta.env.VITE_DEV_LOGIN_EMAIL ?? '' : '')
  const [password, setPassword] = useState(import.meta.env.DEV ? import.meta.env.VITE_DEV_LOGIN_PASSWORD ?? '' : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { user, loading, login } = useAuth()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [showPassword, setShowPassword] = useState(false)
  const [forgot, setForgot] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login(email.trim(), password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cannot reach the server. Is the backend running?')
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  if (!loading && user) return <Navigate to="/" replace />

  return <AuthLayout onSubmit={submit}>
        <div className="mb-2">
          <h2 className="text-[34px] leading-tight font-semibold tracking-[-0.04em]">Welcome Back</h2>
          <p className="mt-3 text-[15px] leading-7 text-erp-muted">Today is a new day. It's your day. You shape it. Sign in to start managing your workshop.</p>
        </div>

        <label className="grid gap-1.5">
          <span className="text-[13px] font-semibold text-erp-muted">Email</span>
          <input type="email" required autoComplete="username" placeholder="Example@email.com" value={email} onChange={(e) => setEmail(e.target.value)} className={control} />
        </label>

        <label className="grid gap-1.5">
          <span className="text-[13px] font-semibold text-erp-muted">Password</span>
          <span className="relative block">
            <input type={showPassword ? 'text' : 'password'} required autoComplete="current-password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} className={`${control} pe-16`} />
            <button type="button" aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)} className="absolute top-1/2 end-2 -translate-y-1/2 rounded-md px-2 py-1 text-[13px] font-semibold text-[#2f6fde] hover:bg-erp-primary-soft">{showPassword ? 'Hide' : 'Show'}</button>
          </span>
        </label>

        <div className="flex items-center justify-end text-[13px]">
          <button type="button" onClick={() => setForgot(!forgot)} aria-expanded={forgot} className="font-medium text-[#2f6fde] hover:underline">Forgot password?</button>
        </div>
        {forgot && <p role="status" className="rounded-lg bg-erp-primary-soft p-3 text-[13px] text-erp-text">Passwords are managed by the Director / Admin. Ask them to reset yours from Users &amp; Permissions.</p>}

        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className={`${primary} w-full disabled:opacity-60`}>{busy ? 'Signing in…' : 'Sign in'}</button>
  </AuthLayout>
}
