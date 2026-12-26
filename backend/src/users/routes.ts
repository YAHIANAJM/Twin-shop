import { createHash, randomBytes } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { authenticateToken, requireRole } from '../auth/middleware'
import { MIN_PASSWORD, hashPassword, temporaryPassword } from '../auth/password'
import { env } from '../config/env'
import { pool } from '../db/pool'
import { readLimit, writeLimit } from '../people/parties'
import { APP_GUIDE } from '../assistant/knowledge/app-guide'
import { appUrl, mailEnabled, sendInviteEmail } from '../mail/mailer'

export const usersRouter = Router()
usersRouter.use(authenticateToken, requireRole('director'))
const readCalls = readLimit(), writeCalls = writeLimit() // reading: 120 calls a minute, changing: 20 a minute, per person
usersRouter.use((req, res, next) => (req.method === 'GET' ? readCalls : writeCalls)(req, res, next))

const COLUMNS = 'id, code, full_name as name, email, role, status, version, must_change_password as "mustChangePassword", pages, created_at as "createdAt"'
const fail = (res: import('express').Response, status: number, code: string, message: string) => res.status(status).json({ error: { code, message } })
/** Pages an assistant can be given (the sidebar titles). User management and Settings stay Director only. */
const GRANTABLE = APP_GUIDE.filter((p) => !p.directorOnly).map((p) => p.page)
const pagesList = z.array(z.string()).max(50).transform((l) => GRANTABLE.filter((p) => l.includes(p))) // unknown names are dropped, order follows the sidebar

const isUniqueEmailError = (err: unknown) => (err as { code?: string }).code === '23505'

const createBody = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.enum(['director', 'assistant']).default('assistant'),
  // Optional: when omitted the server generates a temporary password and returns it once.
  password: z.string().min(MIN_PASSWORD).max(200).optional(),
  pages: pagesList.optional(), // the pages an Assistant can open (a Director always has every page)
})
const updateBody = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().toLowerCase().email().max(254).optional(),
  role: z.enum(['director', 'assistant']).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  pages: pagesList.nullable().optional(), // undefined = unchanged, null = back to the role default
  version: z.number().int().positive(), // optimistic lock: the version the screen was showing
})

// GET /api/users
usersRouter.get('/', async (_req, res) => {
  const { rows } = await pool.query(`select ${COLUMNS} from users order by code limit 500`)
  res.json({ users: rows })
})

// POST /api/users  -> new account (always must change the password at first sign-in)
usersRouter.post('/', async (req, res) => {
  const body = createBody.safeParse(req.body)
  if (!body.success) return fail(res, 400, 'BAD_REQUEST', 'Name, a valid email and a role are required')
  const { name, email, role, password } = body.data
  const pages = role === 'director' ? null : body.data.pages ?? null // no list = the Assistant default
  const temp = password ?? temporaryPassword()
  try {
    const { rows } = await pool.query(
      `insert into users (full_name, email, password_hash, role, must_change_password, pages) values ($1,$2,$3,$4,true,$5) returning ${COLUMNS}`,
      [name, email, await hashPassword(temp), role, pages],
    )
    console.log(`[users] ${req.user!.code} created ${rows[0].code} (${role})`)
    res.status(201).json({ user: rows[0], temporaryPassword: temp }) // shown once, never stored in plain text
  } catch (err) {
    if (isUniqueEmailError(err)) return fail(res, 409, 'EMAIL_TAKEN', 'Another user already has this email')
    console.error('[users] create error:', (err as Error).message)
    fail(res, 500, 'SERVER_ERROR', 'Something went wrong')
  }
})

// Runs inside a transaction: locks the director rows so two simultaneous edits cannot remove the last active Director.
async function lastDirectorGuard(client: import('pg').PoolClient, targetId: string, stillActiveDirector: boolean) {
  if (stillActiveDirector) return true
  const { rows } = await client.query("select id from users where role = 'director' and status = 'active' for update")
  return rows.some((r) => r.id !== targetId)
}

// PATCH /api/users/:id  { name?, email?, role?, status?, version }
usersRouter.patch('/:id', async (req, res) => {
  const body = updateBody.safeParse(req.body)
  if (!body.success) return fail(res, 400, 'BAD_REQUEST', 'Invalid user data')
  const id = String(req.params.id)
  const b = body.data
  const client = await pool.connect()
  try {
    await client.query('begin')
    const { rows: cur } = await client.query('select id, role, status, version from users where id = $1 for update', [id])
    const user = cur[0]
    if (!user) { await client.query('rollback'); return fail(res, 404, 'NOT_FOUND', 'User not found') }
    if (user.version !== b.version) { await client.query('rollback'); return fail(res, 409, 'VERSION_CONFLICT', 'This user was changed by someone else. Reload and try again.') }

    const role = b.role ?? user.role
    const status = b.status ?? user.status
    if (id === req.user!.sub && (role !== 'director' || status !== 'active')) {
      await client.query('rollback')
      return fail(res, 400, 'SELF_LOCKOUT', 'You cannot remove your own Director access or disable your own account')
    }
    if (!(await lastDirectorGuard(client, id, role === 'director' && status === 'active'))) {
      await client.query('rollback')
      return fail(res, 400, 'LAST_DIRECTOR', 'There must always be at least one active Director')
    }

    const { rows } = await client.query(
      `update users set full_name = coalesce($2, full_name), email = coalesce($3, email), role = $4, status = $5, pages = case when $6::boolean then $7::text[] else pages end, version = version + 1 where id = $1 returning ${COLUMNS}`,
      [id, b.name ?? null, b.email ?? null, role, status, b.pages !== undefined, b.pages ?? null],
    )
    // A disabled account is signed out everywhere right away. (A role change reaches an open session on its next refresh, within 15 min.)
    if (status !== 'active') await client.query('update refresh_tokens set revoked_at = now() where user_id = $1 and revoked_at is null', [id])
    await client.query('commit')
    console.log(`[users] ${req.user!.code} updated ${rows[0].code}`)
    res.json({ user: rows[0] })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    if (isUniqueEmailError(err)) return fail(res, 409, 'EMAIL_TAKEN', 'Another user already has this email')
    console.error('[users] update error:', (err as Error).message)
    fail(res, 500, 'SERVER_ERROR', 'Something went wrong')
  } finally {
    client.release()
  }
})

// POST /api/users/:id/reset-password -> new temporary password (shown once); user is signed out everywhere and must change it
usersRouter.post('/:id/reset-password', async (req, res) => {
  const id = String(req.params.id)
  const temp = temporaryPassword()
  const client = await pool.connect()
  try {
    await client.query('begin')
    const { rows } = await client.query(
      `update users set password_hash = $2, must_change_password = true, version = version + 1 where id = $1 returning ${COLUMNS}`,
      [id, await hashPassword(temp)],
    )
    if (!rows[0]) { await client.query('rollback'); return fail(res, 404, 'NOT_FOUND', 'User not found') }
    await client.query('update refresh_tokens set revoked_at = now() where user_id = $1 and revoked_at is null', [id])
    await client.query('commit')
    console.log(`[users] ${req.user!.code} reset the password of ${rows[0].code}`)
    res.json({ user: rows[0], temporaryPassword: temp })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    console.error('[users] reset error:', (err as Error).message)
    fail(res, 500, 'SERVER_ERROR', 'Something went wrong')
  } finally {
    client.release()
  }
})

// ───────────── Invitations ─────────────
// The Director invites by email. The person opens the link, chooses a password and is signed in (see /api/auth/accept-invite).

const inviteBody = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.enum(['director', 'assistant']).default('assistant'),
  pages: pagesList.default([]), // only used for an Assistant; a Director always has every page
})
const newToken = () => randomBytes(32).toString('base64url')
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

const INVITE_COLUMNS = 'id, email, full_name as name, role, pages, (select u.full_name from users u where u.id = invited_by) as "invitedBy", expires_at as "expiresAt", created_at as "createdAt"'

/** Sends the email. Never throws: if email cannot be sent, the Director gets the link to pass on by hand. */
async function deliver(inv: { id: string; email: string; name: string; role: string; pages: string[] | null; expiresAt: Date }, token: string, inviter: string) {
  const link = `${appUrl()}/invitation#${token}` // the token is after the #, so the browser never sends it to a server until the person clicks Accept
  if (!mailEnabled) return { emailSent: false, reason: 'SMTP_NOT_CONFIGURED', link }
  try {
    await sendInviteEmail({ to: inv.email, name: inv.name, inviter, role: inv.role, pages: inv.pages, link, expiresAt: inv.expiresAt })
    console.log(`[mail] invitation sent to ${inv.email}`)
    return { emailSent: true as const }
  } catch (err) {
    console.warn(`[mail] invitation to ${inv.email} FAILED: ${(err as Error).message}`)
    return { emailSent: false, reason: 'SEND_FAILED', link }
  }
}

// GET /api/users/invitations  -> open invitations (not accepted, not revoked)
usersRouter.get('/invitations', async (_req, res) => {
  const { rows } = await pool.query(`select ${INVITE_COLUMNS} from user_invitations where accepted_at is null and revoked_at is null order by created_at desc`)
  res.json({ invitations: rows, emailConfigured: mailEnabled })
})

// POST /api/users/invite  { name, email, role }
usersRouter.post('/invite', async (req, res) => {
  const body = inviteBody.safeParse(req.body)
  if (!body.success) return fail(res, 400, 'BAD_REQUEST', 'Name, a valid email and a role are required')
  const { firstName, lastName, email, role } = body.data
  const name = `${firstName} ${lastName}`
  const pages = role === 'director' ? null : body.data.pages
  const token = newToken()
  const expiresAt = new Date(Date.now() + env.INVITE_DAYS * 24 * 60 * 60 * 1000)
  const client = await pool.connect()
  try {
    await client.query('begin')
    const exists = await client.query('select 1 from users where lower(email) = $1', [email])
    if (exists.rowCount) { await client.query('rollback'); return fail(res, 409, 'EMAIL_TAKEN', 'This email already has an account') }
    await client.query('update user_invitations set revoked_at = now() where lower(email) = $1 and accepted_at is null and revoked_at is null', [email])
    const { rows } = await client.query(
      `insert into user_invitations (email, full_name, role, pages, token_hash, invited_by, expires_at) values ($1,$2,$3,$4,$5,$6,$7) returning ${INVITE_COLUMNS}`,
      [email, name, role, pages, hashToken(token), req.user!.sub, expiresAt],
    )
    await client.query('commit')
    console.log(`[users] ${req.user!.code} invited ${email} as ${role}`)
    const sent = await deliver({ id: rows[0].id, email, name, role, pages, expiresAt }, token, req.user!.name)
    res.status(201).json({ invitation: rows[0], ...sent })
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    console.error('[users] invite error:', (err as Error).message)
    fail(res, 500, 'SERVER_ERROR', 'Something went wrong')
  } finally {
    client.release()
  }
})

// POST /api/users/invitations/:id/resend  -> new link (the old one stops working) + email again
usersRouter.post('/invitations/:id/resend', async (req, res) => {
  const token = newToken()
  const expiresAt = new Date(Date.now() + env.INVITE_DAYS * 24 * 60 * 60 * 1000)
  const { rows } = await pool.query(
    `update user_invitations set token_hash = $2, expires_at = $3 where id = $1 and accepted_at is null and revoked_at is null returning ${INVITE_COLUMNS}`,
    [String(req.params.id), hashToken(token), expiresAt],
  )
  if (!rows[0]) return fail(res, 404, 'NOT_FOUND', 'Invitation not found or already used')
  const sent = await deliver({ id: rows[0].id, email: rows[0].email, name: rows[0].name, role: rows[0].role, pages: rows[0].pages, expiresAt }, token, req.user!.name)
  res.json({ invitation: rows[0], ...sent })
})

// DELETE /api/users/invitations/:id  -> revoke
usersRouter.delete('/invitations/:id', async (req, res) => {
  const r = await pool.query('update user_invitations set revoked_at = now() where id = $1 and accepted_at is null and revoked_at is null', [String(req.params.id)])
  if (!r.rowCount) return fail(res, 404, 'NOT_FOUND', 'Invitation not found or already used')
  console.log(`[users] ${req.user!.code} revoked an invitation`)
  res.json({ message: 'Invitation revoked' })
})
