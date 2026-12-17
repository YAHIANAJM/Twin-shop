import fs from 'node:fs'
import path from 'node:path'
import { pool } from '../db/pool'

// Applies every migrations/*.sql file that has not been applied yet, in name order.
// Each file runs in its own transaction (all or nothing). An advisory lock stops two runs at the same time.
const MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations')
const LOCK_KEY = 726_001

async function main() {
  const client = await pool.connect()
  try {
    await client.query('select pg_advisory_lock($1)', [LOCK_KEY])
    await client.query('create table if not exists _migrations (name text primary key, applied_at timestamptz not null default now())')
    const done = new Set((await client.query<{ name: string }>('select name from _migrations')).rows.map((r) => r.name))
    const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()
    let applied = 0
    for (const file of files) {
      if (done.has(file)) { console.log(`skip   ${file} (already applied)`); continue }
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8')
      try {
        await client.query('begin')
        await client.query(sql)
        await client.query('insert into _migrations (name) values ($1)', [file])
        await client.query('commit')
        console.log(`apply  ${file}`)
        applied++
      } catch (err) {
        await client.query('rollback')
        throw new Error(`${file} failed and was rolled back: ${(err as Error).message}`)
      }
    }
    console.log(applied ? `Done: ${applied} migration(s) applied.` : 'Database is up to date.')
  } finally {
    await client.query('select pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => undefined)
    client.release()
  }
}

main().catch((e) => { console.error(e.message); process.exitCode = 1 }).finally(() => pool.end())
