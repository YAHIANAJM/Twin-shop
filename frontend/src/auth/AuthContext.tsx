import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export interface AuthUser { id: string; code: string; name: string; email: string; role: 'director' | 'assistant'; mustChangePassword: boolean; pages: string[] | null }
interface TokenResponse { access_token: string; expires_at: string; session_idle_seconds: number; user: AuthUser }

/**
 * Where the tokens live:
 *  - access token  -> JavaScript memory only (this variable). Never localStorage, so a script injected into the page cannot steal it.
 *                     A page reload loses it; it is restored silently through the refresh cookie.
 *  - refresh token -> httpOnly cookie set by the server. The page cannot read it; the browser sends it to /api/auth/* only.
 */
let accessToken: string | null = null
let refreshing: Promise<TokenResponse | null> | null = null
let lastActivity = Date.now() // last click / key / touch / scroll in this tab

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}

async function errorFrom(res: Response) {
  const body = await res.json().catch(() => ({}))
  return new ApiError(res.status, body?.error?.code ?? 'ERROR', body?.error?.message ?? 'Something went wrong')
}

/** One refresh at a time: parallel callers share the same request (the server revokes a refresh token that is used twice). */
function refresh(): Promise<TokenResponse | null> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then(async (res) => (res.ok ? ((await res.json()) as TokenResponse) : null))
    .catch(() => null)
    .finally(() => { refreshing = null })
  return refreshing
}

/** fetch() for the API: adds the Bearer token, and on an expired token refreshes once and retries. */
export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  return (await apiRaw(path, init)).json() as Promise<T>
}

/** Same as api() but returns the raw Response (for streaming). Throws ApiError when the status is not ok. */
export async function apiRaw(path: string, init: RequestInit = {}): Promise<Response> {
  const run = () => fetch(path, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init.headers, ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
  })
  let res = await run()
  if (res.status === 401) {
    // Only an expired/missing access token is worth a refresh. A 401 such as "wrong current password" is a real answer.
    const code = (await res.clone().json().catch(() => null))?.error?.code
    if (code === 'TOKEN_EXPIRED' || code === 'TOKEN_INVALID' || code === 'TOKEN_MISSING') {
      const renewed = await refresh()
      if (renewed) { accessToken = renewed.access_token; res = await run() }
    }
  }
  if (!res.ok) throw await errorFrom(res)
  return res
}

interface AuthState {
  user: AuthUser | null
  loading: boolean // true while the saved session is being restored on page load
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  changePassword: (current: string, next: string) => Promise<void>
  acceptInvite: (token: string, password: string) => Promise<void>
}
const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const timer = useRef<number>(undefined)
  const idleTimer = useRef<number>(undefined)
  const session = useRef({ issuedAt: 0, expiresAt: 0, idleMs: 0 })

  const endSession = useCallback(() => {
    window.clearTimeout(timer.current); window.clearTimeout(idleTimer.current)
    accessToken = null
    setUser(null) // the protected route sends the user back to /login
  }, [])

  /**
   * Idle timeout. The server gives a refresh token that lasts `session_idle_seconds` (30 min) and is replaced on every renewal.
   * We renew only while the person is actually using the app; if they stop, the session simply runs out and they are signed out.
   */
  const accept = useCallback((t: TokenResponse) => {
    accessToken = t.access_token
    setUser(t.user)
    const now = Date.now()
    session.current = { issuedAt: now, expiresAt: new Date(t.expires_at).getTime(), idleMs: t.session_idle_seconds * 1000 }
    window.clearTimeout(timer.current); window.clearTimeout(idleTimer.current)
    // 1 minute before the access token expires: renew quietly, but only if the person was active since the last renewal.
    timer.current = window.setTimeout(async () => {
      if (lastActivity < session.current.issuedAt) return // idle: let it run out
      const next = await refresh()
      if (next) accept(next); else endSession()
    }, Math.max(session.current.expiresAt - now - 60_000, 5_000))
    // No renewal happened for the whole idle period: sign out.
    idleTimer.current = window.setTimeout(endSession, session.current.idleMs)
  }, [endSession])

  // Activity: any interaction counts. If the access token is about to expire (or did, e.g. computer was asleep), renew right away.
  useEffect(() => {
    if (!user) return
    let busy = false
    const onActivity = async () => {
      const now = Date.now(); lastActivity = now
      if (busy || now < session.current.expiresAt - 60_000) return
      busy = true
      const next = await refresh()
      busy = false
      if (next) accept(next); else endSession()
    }
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const
    for (const e of events) window.addEventListener(e, onActivity, { passive: true })
    return () => { for (const e of events) window.removeEventListener(e, onActivity) }
  }, [user, accept, endSession])

  // On page load: try to restore the session from the refresh cookie.
  useEffect(() => {
    let cancelled = false
    refresh().then((t) => { if (!cancelled) { if (t) accept(t); setLoading(false) } })
    return () => { cancelled = true; window.clearTimeout(timer.current); window.clearTimeout(idleTimer.current) }
  }, [accept])

  const login = useCallback(async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
    if (!res.ok) throw await errorFrom(res)
    accept((await res.json()) as TokenResponse)
  }, [accept])

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => undefined)
    endSession()
  }, [endSession])

  // Changing the password ends every other session and returns a fresh token for this one.
  const changePassword = useCallback(async (current: string, next: string) => {
    accept(await api<TokenResponse>('/api/auth/change-password', { method: 'POST', body: JSON.stringify({ current_password: current, new_password: next }) }))
  }, [accept])

  // Invitation link: creates the account with the password the person chose and signs them in.
  const acceptInvite = useCallback(async (token: string, password: string) => {
    const res = await fetch('/api/auth/accept-invite', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password }) })
    if (!res.ok) throw await errorFrom(res)
    accept((await res.json()) as TokenResponse)
  }, [accept])

  const value = useMemo(() => ({ user, loading, login, logout, changePassword, acceptInvite }), [user, loading, login, logout, changePassword, acceptInvite])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

export interface InvitationInfo { name: string; email: string; role: 'director' | 'assistant'; pages: string[] | null; invitedBy: string | null }
/** Who an invitation link is for (public call). Throws ApiError INVITE_INVALID when the link is wrong, used or expired. */
export async function checkInvite(token: string): Promise<InvitationInfo> {
  const res = await fetch('/api/auth/invite/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
  if (!res.ok) throw await errorFrom(res)
  return (await res.json()).invitation as InvitationInfo
}
