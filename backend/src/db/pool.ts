import { Pool } from 'pg'
import { env } from '../config/env'

// Supabase requires TLS. Its certificate chain is not in Node's trust store, hence rejectUnauthorized: false.
export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: process.env.VERCEL ? 3 : 4, // the database pool (Supavisor, session mode) allows only 15 connections for EVERYTHING: the live site, every local server and every script. Keep each process light
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
})

pool.on('error', (err) => console.error('Unexpected database error:', err.message))

export const query = <T extends object = Record<string, unknown>>(text: string, params?: unknown[]) => pool.query<T>(text, params)
