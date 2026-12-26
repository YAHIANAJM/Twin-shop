import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { type CookieOptions, type Request, type Response, Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { env } from '../config/env'
import { pool } from '../db/pool'
import { authenticateToken } from './middleware'
import { MIN_PASSWORD, hashPassword } from './password'
import { createHash } from 'node:crypto'
import { type Role, signAccessToken, signRefreshToken, verifyRefreshToken } from './tokens'

export const authRouter = Router()

const COOKIE = 'ts_refresh'
const cookieOptions: CookieOptions = {
  httpOnly: true, // JavaScript in the page can never read the refresh token
  secure: env.NODE_ENV === 'production',
  sameSite: 'strict',
  path: '/api/auth', // sent only to the auth endpoints
  maxAge: env.REFRESH_TOKEN_MINUTES * 60 * 1000,
}

interface UserRow {
  id: string
  code: string
  full_name: string
  email: string
  password_hash: string
  role: Role
  status: 'active' | 'inactive'
  must_change_password: boolean
  pages: string[] | null // null = the role default
}

// Compared against when the email is unknown, so "unknown email" and "wrong password" take the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12)

// refreshing the session, signing out and asking who I am: 60 calls a minute from one address
const sessionLimiter = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false, handler: (_req, res) => { res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests, slow down a little.' } }) } })
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true, // only failed attempts count toward the limit
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    console.warn(`[auth] login rate limit hit ip=${req.ip}`)
    res.status(429).json({ error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many login attempts, try again in 15 minutes' } })
  },
})

const loginBody = z.object({ email: z.string().trim().min(3).max(254), password: z.string().min(1).max(200) })

const publicUser = (u: UserRow) => ({ id: u.id, code: u.code, name: u.full_name, email: u.email, role: u.role, mustChangePassword: u.must_change_password, pages: u.role === 'director' ? null : u.pages })

/** Issues an access token + a new refresh token row (and cookie). `familyId` stays the same across rotations. */
async function issueTokens(
  db: { query: typeof pool.query },
  user: UserRow,
  req: Request,
  res: Response,
  familyId: string = randomUUID(),
) {
  const jti = randomUUID()
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_MINUTES * 60 * 1000)
  await db.query(
    'insert into refresh_tokens (id, family_id, user_id, expires_at, user_agent, ip) values ($1,$2,$3,$4,$5,$6)',
    [jti, familyId, user.id, expiresAt, (req.get('user-agent') ?? '').slice(0, 300), req.ip ?? null],
  )
  res.cookie(COOKIE, signRefreshToken({ sub: user.id, jti, fam: familyId }), cookieOptions)
  const access = signAccessToken({ sub: user.id, code: user.code, email: user.email, name: user.full_name, role: user.role })
  return { jti, access }
}

const accessResponse = (user: UserRow, access: ReturnType<typeof signAccessToken>) => ({
  access_token: access.token,
  token_type: 'Bearer',
  issued_at: access.issuedAt.toISOString(),
  expires_at: access.expiresAt.toISOString(),
  expires_in: Math.round((access.expiresAt.getTime() - access.issuedAt.getTime()) / 1000),
  session_idle_seconds: env.REFRESH_TOKEN_MINUTES * 60, // the frontend signs out after this long without activity
  user: publicUser(user),
})

const invalidCredentials = (res: Response) =>
  res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } })

// POST /api/auth/login  { email, password }
authRouter.post('/login', loginLimiter, async (req, res) => {
  const body = loginBody.safeParse(req.body)
  if (!body.success) return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Email and password are required' } })
  const { email, password } = body.data

  try {
    const { rows } = await pool.query<UserRow>(
      'select id, code, full_name, email, password_hash, role, status, must_change_password, pages from users where lower(email) = lower($1)',
      [email],
    )
    const user = rows[0]
    const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH)
    if (!user || !ok) {
      console.warn(`[auth] login FAILED email=${email} ip=${req.ip}`)
      return invalidCredentials(res)
    }
    if (user.status !== 'active') {
      console.warn(`[auth] login BLOCKED (inactive) user=${user.code} ip=${req.ip}`)
      return res.status(403).json({ error: { code: 'ACCOUNT_DISABLED', message: 'This account is disabled. Ask the Director.' } })
    }

    const { access } = await issueTokens(pool, user, req, res)
    console.log(`[auth] login OK user=${user.code} role=${user.role} access token expires ${access.expiresAt.toISOString()}`)
    return res.json(accessResponse(user, access))
  } catch (err) {
    console.error('[auth] login error:', (err as Error).message)
    return res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong' } })
  }
})

// POST /api/auth/refresh  (refresh token comes from the httpOnly cookie)
// Rotation: the presented token is revoked and replaced. Presenting an already-revoked token means it was
// stolen or replayed, so the whole family is revoked and the user must log in again.
authRouter.post('/refresh', sessionLimiter, async (req, res) => {
  const fail = (code: string, message: string) => {
    res.clearCookie(COOKIE, { ...cookieOptions, maxAge: undefined })
    return res.status(401).json({ error: { code, message } })
  }

  const raw = req.cookies?.[COOKIE] as string | undefined
  if (!raw) return fail('REFRESH_MISSING', 'No refresh token')

  let claims
  try {
    claims = verifyRefreshToken(raw)
  } catch {
    return fail('REFRESH_INVALID', 'Invalid or expired refresh token')
  }

  const client = await pool.connect()
  try {
    await client.query('begin')
    // Row lock: two simultaneous refreshes with the same token cannot both succeed.
    const { rows } = await client.query<{ id: string; family_id: string; user_id: string; expires_at: Date; revoked_at: Date | null; replaced_by: string | null }>(
      'select id, family_id, user_id, expires_at, revoked_at, replaced_by from refresh_tokens where id = $1 for update',
      [claims.jti],
    )
    const row = rows[0]
    if (!row || row.user_id !== claims.sub) {
      await client.query('rollback')
      return fail('REFRESH_INVALID', 'Invalid or expired refresh token')
    }
    // Two tabs (or a retry) can present the same token within moments of each other. Inside the grace window
    // the second caller just gets a fresh token of the same family instead of being treated as a thief.
    const graceMs = env.REFRESH_GRACE_SECONDS * 1000
    const justRotated = row.revoked_at && row.replaced_by && Date.now() - row.revoked_at.getTime() < graceMs
    if (row.revoked_at && !justRotated) {
      await client.query('update refresh_tokens set revoked_at = now() where family_id = $1 and revoked_at is null', [row.family_id])
      await client.query('commit')
      console.warn(`[auth] refresh token REUSE detected family=${row.family_id} - all its tokens revoked`)
      return fail('REFRESH_REUSED', 'Session is no longer valid, please sign in again')
    }
    if (row.expires_at.getTime() <= Date.now()) {
      await client.query('rollback')
      return fail('REFRESH_EXPIRED', 'Session expired, please sign in again')
    }

    const { rows: users } = await client.query<UserRow>(
      'select id, code, full_name, email, password_hash, role, status, must_change_password, pages from users where id = $1',
      [row.user_id],
    )
    const user = users[0]
    if (!user || user.status !== 'active') {
      await client.query('update refresh_tokens set revoked_at = now() where family_id = $1 and revoked_at is null', [row.family_id])
      await client.query('commit')
      return fail('ACCOUNT_DISABLED', 'This account is disabled')
    }

    const { jti, access } = await issueTokens(client, user, req, res, row.family_id)
    if (!row.revoked_at) await client.query('update refresh_tokens set revoked_at = now(), replaced_by = $2 where id = $1', [row.id, jti])
    await client.query('commit')
    console.log(`[auth] refresh OK user=${user.code} new access token expires ${access.expiresAt.toISOString()}`)
    return res.json(accessResponse(user, access))
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    console.error('[auth] refresh error:', (err as Error).message)
    return res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong' } })
  } finally {
    client.release()
  }
})

// POST /api/auth/logout - revokes this browser's session (works even if the access token already expired)
authRouter.post('/logout', sessionLimiter, async (req, res) => {
  const raw = req.cookies?.[COOKIE] as string | undefined
  if (raw) {
    try {
      const { fam, sub } = verifyRefreshToken(raw)
      await pool.query('update refresh_tokens set revoked_at = now() where family_id = $1 and revoked_at is null', [fam])
      console.log(`[auth] logout user=${sub}`)
    } catch {
      /* invalid/expired token: nothing to revoke */
    }
  }
  res.clearCookie(COOKIE, { ...cookieOptions, maxAge: undefined })
  res.json({ message: 'Signed out' })
})

// GET /api/auth/me - who am I (from the access token)
authRouter.get('/me', sessionLimiter, authenticateToken, (req, res) => res.json({ user: req.user }))

// POST /api/auth/change-password  { current_password, new_password }
// Ends every other session of this user and starts a new one, so a stolen session cannot outlive a password change.
const changeBody = z.object({ current_password: z.string().min(1).max(200), new_password: z.string().min(MIN_PASSWORD).max(200) })
const changeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, handler: (_req, res) => { res.status(429).json({ error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many attempts, try again later' } }) } })

authRouter.post('/change-password', authenticateToken, changeLimiter, async (req, res) => {
  const body = changeBody.safeParse(req.body)
  if (!body.success) return res.status(400).json({ error: { code: 'WEAK_PASSWORD', message: `The new password must be at least ${MIN_PASSWORD} characters` } })
  const { current_password, new_password } = body.data
  if (current_password === new_password) return res.status(400).json({ error: { code: 'SAME_PASSWORD', message: 'Choose a password different from the current one' } })

  const client = await pool.connect()
  try {
    await client.query('begin')
    const { rows } = await client.query<UserRow>('select id, code, full_name, email, password_hash, role, status, must_change_password, pages from users where id = $1 for update', [req.user!.sub])
    const user = rows[0]
    if (!user || user.status !== 'active') { await client.query('rollback'); return res.status(403).json({ error: { code: 'ACCOUNT_DISABLED', message: 'This account is disabled' } }) }
    if (!(await bcrypt.compare(current_password, user.password_hash))) {
      await client.query('rollback')
      console.warn(`[auth] change-password WRONG current password user=${user.code}`)
      return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect' } })
    }
    await client.query('update users set password_hash = $2, must_change_password = false, version = version + 1 where id = $1', [user.id, await hashPassword(new_password)])
    await client.query('update refresh_tokens set revoked_at = now() where user_id = $1 and revoked_at is null', [user.id])
    user.must_change_password = false
    const { access } = await issueTokens(client, user, req, res)
    await client.query('commit')
    console.log(`[auth] password changed user=${user.code} (all older sessions revoked)`)
    return res.json(accessResponse(user, access))
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    console.error('[auth] change-password error:', (err as Error).message)
    return res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong' } })
  } finally {
    client.release()
  }
})

// ───────────── Accepting an invitation (public: the person has no account yet) ─────────────
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')
const inviteLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, handler: (_req, res) => { res.status(429).json({ error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many attempts, try again later' } }) } })
const badInvite = (res: Response) => res.status(404).json({ error: { code: 'INVITE_INVALID', message: 'This invitation is invalid, already used or expired. Ask the Director to send a new one.' } })

// POST /api/auth/invite/check  { token } -> who the invitation is for (so the page can greet them)
authRouter.post('/invite/check', inviteLimiter, async (req, res) => {
  const token = z.object({ token: z.string().min(20).max(200) }).safeParse(req.body)
  if (!token.success) return badInvite(res)
  const { rows } = await pool.query(
    'select i.full_name as name, i.email, i.role, i.pages, u.full_name as "invitedBy" from user_invitations i left join users u on u.id = i.invited_by where i.token_hash = $1 and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()',
    [tokenHash(token.data.token)],
  )
  return rows[0] ? res.json({ invitation: rows[0] }) : badInvite(res)
})

// POST /api/auth/accept-invite  { token, password } -> creates the account and signs the person in
const acceptBody = z.object({ token: z.string().min(20).max(200), password: z.string().min(MIN_PASSWORD).max(200) })
authRouter.post('/accept-invite', inviteLimiter, async (req, res) => {
  const body = acceptBody.safeParse(req.body)
  if (!body.success) return res.status(400).json({ error: { code: 'WEAK_PASSWORD', message: `The password must be at least ${MIN_PASSWORD} characters` } })
  const client = await pool.connect()
  try {
    await client.query('begin')
    // Row lock: the same link opened twice at once cannot create two accounts.
    const inv = (await client.query<{ id: string; email: string; full_name: string; role: Role; pages: string[] | null }>(
      'select id, email, full_name, role, pages from user_invitations where token_hash = $1 and accepted_at is null and revoked_at is null and expires_at > now() for update',
      [tokenHash(body.data.token)],
    )).rows[0]
    if (!inv) { await client.query('rollback'); return badInvite(res) }
    if ((await client.query('select 1 from users where lower(email) = lower($1)', [inv.email])).rowCount) {
      await client.query('rollback')
      return res.status(409).json({ error: { code: 'EMAIL_TAKEN', message: 'This email already has an account. Sign in instead.' } })
    }
    const { rows } = await client.query<UserRow>(
      'insert into users (full_name, email, password_hash, role, must_change_password, pages) values ($1,$2,$3,$4,false,$5) returning id, code, full_name, email, password_hash, role, status, must_change_password, pages',
      [inv.full_name, inv.email.toLowerCase(), await hashPassword(body.data.password), inv.role, inv.role === 'director' ? null : inv.pages],
    )
    await client.query('update user_invitations set accepted_at = now() where id = $1', [inv.id])
    const user = rows[0]
    const { access } = await issueTokens(client, user, req, res)
    await client.query('commit')
    console.log(`[auth] invitation accepted -> account ${user.code} (${user.role}) created`)
    return res.status(201).json(accessResponse(user, access))
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    console.error('[auth] accept-invite error:', (err as Error).message)
    return res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong' } })
  } finally {
    client.release()
  }
})
