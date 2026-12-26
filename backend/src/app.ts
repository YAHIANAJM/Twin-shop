import './async-errors' // a failed database call inside a route answers 500 instead of stopping the server
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { assistantRouter } from './assistant/routes'
import { authRouter } from './auth/routes'
import { alertsRouter } from './people/alerts'
import { employeesRouter } from './people/employees'
import { clientsRouter, suppliersRouter } from './people/parties'
import { productsRouter } from './people/products'
import { deliveriesRouter } from './sales/deliveries'
import { materialsRouter } from './sales/materials'
import { recordsRouter } from './sales/records'
import { stockRouter } from './sales/stock'
import { usersRouter } from './users/routes'
import { env } from './config/env'
import { query } from './db/pool'
import { workshopsRouter } from './workshops/routes'

// The whole API without listening: server.ts runs it as a normal server, api/index.js (Vercel) runs it as a serverless function.
export const app = express()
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
// clients, suppliers, employees and products may carry a small uploaded picture
for (const path of ['/api/clients', '/api/suppliers', '/api/employees', '/api/products']) app.use(path, express.json({ limit: '200kb' }))
// a purchase may carry the supplier's quote (up to 3 MB as a file): room for it on this route only (serverless platforms cap bodies at 4.5 MB)
app.use('/api/materials', express.json({ limit: '4400kb' }))
app.use('/api/workshops', express.json({ limit: '4400kb' })) // a payment of sent-out work carries its proof (a PDF or a picture, 3 MB at most)
app.use('/api/erp', express.json({ limit: '4400kb' })) // saved records may carry an attached file (up to 2 MB each)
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
app.use('/api/clients', clientsRouter)
app.use('/api/suppliers', suppliersRouter)
app.use('/api/employees', employeesRouter)
app.use('/api/products', productsRouter)
app.use('/api/deliveries', deliveriesRouter)
app.use('/api/stock', stockRouter)
app.use('/api/materials', materialsRouter)
app.use('/api/workshops', workshopsRouter)
app.use('/api/erp', recordsRouter)
app.use('/api/alerts', alertsRouter)
app.use('/api/assistant', assistantRouter)

// last resort: any error that reached here (a route that threw, a database call that failed) is answered, never left hanging
app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) return next(err)
  const code = (err as { code?: string })?.code
  console.error('[api] unhandled error:', err instanceof Error ? err.message : err)
  const busy = code === 'ECONNRESET' || code === 'EMAXCONNSESSION' || /EMAXCONNSESSION|timeout|ECONN/i.test(String((err as Error)?.message ?? ''))
  res.status(busy ? 503 : 500).json({ error: { code: busy ? 'DB_BUSY' : 'SERVER_ERROR', message: busy ? 'The database is busy. Try again in a moment.' : 'Something went wrong. Try again.' } })
})


export default app
