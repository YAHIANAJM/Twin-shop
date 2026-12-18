import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { pool } from '../db/pool'

// First data: which pages assistants may open, and the first Director account. Safe to run twice (it skips what exists).
const DIRECTOR = { fullName: 'Alex Morgan', email: 'alex@twinshop.com' }

// Pages an assistant can open by default (the Director can change this later). Users & Permissions and Settings stay Director-only.
const ASSISTANT_PAGES = ['Dashboard', 'Clients', 'Suppliers', 'Products', 'Deliveries', 'Invoices', 'Stock Overview', 'Expenses', 'Payments', 'Financial Reports', 'Employees', 'Attendance', 'Weekly Payroll']

function randomPassword(length = 16) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  return Array.from(crypto.randomBytes(length), (b) => chars[b % chars.length]).join('')
}

async function main() {
  const client = await pool.connect()
  try {
    await client.query('begin')

    let added = 0
    for (const page of ASSISTANT_PAGES) {
      const r = await client.query("insert into role_page_access (role, page) values ('assistant', $1) on conflict do nothing", [page])
      added += r.rowCount ?? 0
    }
    console.log(`role_page_access: ${added} page(s) added for assistants`)

    const existing = await client.query("select code from users where role = 'director' limit 1")
    if (existing.rowCount) {
      console.log(`Director already exists (${existing.rows[0].code}), left unchanged.`)
    } else {
      const password = randomPassword()
      const hash = await bcrypt.hash(password, 12)
      const r = await client.query(
        "insert into users (full_name, email, password_hash, role, must_change_password) values ($1, $2, $3, 'director', false) returning code",
        [DIRECTOR.fullName, DIRECTOR.email, hash],
      )
      // The password is written to a git-ignored local file and never printed.
      const file = path.resolve(__dirname, '../../.initial-director.txt')
      fs.writeFileSync(file, `Twin Shop first Director account\nemail: ${DIRECTOR.email}\npassword: ${password}\n\nChange this password after the first login, then delete this file.\n`, { mode: 0o600 })
      console.log(`Director created: ${r.rows[0].code} (${DIRECTOR.email}). Temporary password saved in backend/.initial-director.txt`)
    }
    await client.query('commit')
  } catch (e) {
    await client.query('rollback')
    throw e
  } finally {
    client.release()
  }
}

main().catch((e) => { console.error('Seed failed:', e.message); process.exitCode = 1 }).finally(() => pool.end())
