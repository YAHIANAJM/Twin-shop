import { pool, query } from '../db/pool'

// Read-only connectivity check. Prints server info and existing tables, never credentials.
async function main() {
  const info = await query<{ version: string; db: string; usr: string }>('select version() as version, current_database() as db, current_user as usr')
  console.log('Connected:', info.rows[0].db, 'as', info.rows[0].usr)
  console.log(info.rows[0].version.split(' on ')[0])
  const tables = await query<{ table_schema: string; table_name: string }>(
    "select table_schema, table_name from information_schema.tables where table_schema = 'public' order by table_name",
  )
  console.log(tables.rows.length ? `Tables in public: ${tables.rows.map((t) => t.table_name).join(', ')}` : 'No tables in public schema yet (empty database).')
}

main()
  .catch((err) => { console.error('Connection failed:', err.code ?? '', err.message); process.exitCode = 1 })
  .finally(() => pool.end())
