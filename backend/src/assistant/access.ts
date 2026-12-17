import { query } from '../db/pool'
import { APP_GUIDE } from './knowledge/app-guide'
import type { ToolContext } from './types'

/**
 * Pages the current user may open. Director: all. Assistant: the rows of role_page_access
 * (the same permissions the Director edits in Users & Permissions). Checked on the server on every tool call,
 * so the model cannot be talked into reading something the user could not open themselves.
 */
export async function allowedPages(ctx: ToolContext): Promise<string[]> {
  if (ctx.user.role === 'director') return APP_GUIDE.map((p) => p.page)
  const { rows } = await query<{ page: string }>("select page from role_page_access where role = 'assistant'")
  const allowed = new Set(rows.map((r) => r.page))
  return APP_GUIDE.filter((p) => !p.directorOnly && allowed.has(p.page)).map((p) => p.page)
}

export async function canOpen(ctx: ToolContext, page: string): Promise<boolean> {
  return (await allowedPages(ctx)).includes(page)
}
