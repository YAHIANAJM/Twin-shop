import { pool } from './pool'

const log = (msg: string) => console.log(`[db] ${msg}`)

/**
 * Runs before the HTTP server starts. Proves the database is reachable and the pool works,
 * and writes each step to the log. Throws (so the server does not start) if anything fails.
 */
export async function checkDatabase() {
  log('connecting to PostgreSQL ...')
  const started = Date.now()

  // 1. One real connection
  const client = await pool.connect()
  try {
    const { rows } = await client.query<{ version: string; db: string; usr: string }>(
      'select version() as version, current_database() as db, current_user as usr',
    )
    const v = rows[0]
    log(`connected OK in ${Date.now() - started} ms - database "${v.db}" as user "${v.usr}"`)
    log(`server: ${v.version.split(' on ')[0]}`)

    // 2. Schema is installed (migrations applied)
    const { rows: m } = await client.query<{ n: string; last: string | null }>(
      "select count(*)::text as n, max(name) as last from _migrations",
    )
    log(`migrations applied: ${m[0].n} (latest: ${m[0].last ?? 'none'})`)
    if (Number(m[0].n) === 0) throw new Error('No migrations applied - run "npm run db:migrate"')
  } finally {
    client.release()
  }

  // 3. The pool can serve several connections at once
  const parallel = 3
  const t = Date.now()
  await Promise.all(Array.from({ length: parallel }, () => pool.query('select pg_sleep(0.05)')))
  log(`pool OK - ${parallel} parallel queries in ${Date.now() - t} ms (max ${pool.options.max} connections; open now: ${pool.totalCount}, idle: ${pool.idleCount})`)
}
