import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { assistantRouter } from './assistant/routes'
import { deleteExpiredSessions } from './assistant/chat'
import { groqConfigured } from './assistant/groq'
import { authRouter } from './auth/routes'
import { usersRouter } from './users/routes'
import { env } from './config/env'
import { checkDatabase } from './db/startup-check'
import { checkMail } from './mail/mailer'
import { pool, query } from './db/pool'

const app = express()
app.set('trust proxy', 1) // behind the Vite proxy / a reverse proxy: req.ip is the real client
// One line per request: method, endpoint, status, time (and who, once signed in). Query strings, bodies, audio and tokens are never printed.
app.use((req, res, next) => {
  const t0 = Date.now()
  res.on('close', () => {
    const code = res.statusCode
    const color = code >= 500 ? '\x1b[31m' : code >= 400 ? '\x1b[33m' : '\x1b[32m'
    const who = req.user?.code ? ` ${req.user.code}` : ''
    const aborted = res.writableFinished ? '' : ' (connection closed early)'
    console.log(`[api] ${req.method} ${req.originalUrl.split('?')[0]} ${color}${code}\x1b[0m ${Date.now() - t0} ms${who}${aborted}`)
  })
  next()
})
app.use(helmet())
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true })) // credentials: lets the browser send the refresh cookie
app.use(express.json())
app.use(cookieParser())

app.get('/api/health', async (_req, res) => {
  try {
    await query('select 1')
    res.json({ status: 'ok', database: 'up' })
  } catch {
    res.status(503).json({ status: 'degraded', database: 'down' })
  }
})

app.use('/api/auth', authRouter)
app.use('/api/users', usersRouter)
app.use('/api/assistant', assistantRouter)

async function main() {
  console.log(`[boot] Twin Shop API starting (${env.NODE_ENV})`)
  console.log(`[boot] config OK - port ${env.PORT}, CORS origin ${env.CORS_ORIGIN}`)
  console.log(`[boot] auth: access token ${env.ACCESS_TOKEN_MINUTES} min (RS256), session idle timeout ${env.REFRESH_TOKEN_MINUTES} min (refresh token HS256, httpOnly cookie)`)

  // The server only starts listening once the database answers.
  await checkDatabase()
  await checkMail()
  console.log(groqConfigured() ? `[assistant] Groq ready (model ${env.GROQ_MODEL}, chats forgotten ${env.ASSISTANT_SESSION_HOURS} h after the first message)` : '[assistant] GROQ_API_KEY not set - the chat will answer "not configured"')
  await deleteExpiredSessions().catch((e) => console.error('[assistant] cleanup failed:', e.message))
  setInterval(() => deleteExpiredSessions().catch((e) => console.error('[assistant] cleanup failed:', e.message)), 3_600_000).unref() // hourly

  const server = await new Promise<import('node:http').Server>((resolve, reject) => {
    const srv = app.listen(env.PORT, () => resolve(srv))
    srv.once('error', reject)
  }).catch((err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') throw new Error(`port ${env.PORT} is already in use - the backend is probably already running in another terminal. Use that one, or stop it (Ctrl+C) and start again.`)
    throw err
  })
  console.log(`[boot] listening on http://localhost:${env.PORT}  (health: /api/health)`)

  const stop = (signal: string) => {
    console.log(`[boot] ${signal} received - shutting down`)
    server.close(() => pool.end().then(() => { console.log('[db] pool closed'); process.exit(0) }))
  }
  for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => stop(s))
}

main().catch((err) => {
  console.error(`[boot] FAILED to start: ${(err as Error).message}`)
  pool.end().finally(() => process.exit(1))
})
