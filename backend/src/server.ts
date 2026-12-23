import { app } from './app'
import { deleteExpiredSessions } from './assistant/chat'
import { groqConfigured } from './assistant/groq'
import { env } from './config/env'
import { checkDatabase } from './db/startup-check'
import { checkMail } from './mail/mailer'
import { pool } from './db/pool'

// A database hiccup (a dropped connection, too many connections) must never end the process: it is logged and the next request tries again.
process.on('unhandledRejection', (reason) => console.error('[process] unhandled rejection:', reason instanceof Error ? reason.message : reason))
process.on('uncaughtException', (err) => console.error('[process] uncaught exception:', err.message))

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
