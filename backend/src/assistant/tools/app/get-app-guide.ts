import { allowedPages } from '../../access'
import { APP_GUIDE } from '../../knowledge/app-guide'
import type { Tool } from '../../types'

// Category: app. No database. Returns the sidebar (in order) with one line per page, only the pages THIS user can open.
export const getAppGuide: Tool = {
  name: 'get_app_guide',
  title: 'Read app guide',
  category: 'app',
  description: 'The sidebar pages with one line each. Use when asked where something is or what a page does.',
  parameters: { type: 'object', properties: {} },
  async run(_args, ctx) {
    const allowed = new Set(await allowedPages(ctx))
    const sidebar: Record<string, { page: string; about: string }[]> = {}
    for (const p of APP_GUIDE) if (allowed.has(p.page)) (sidebar[p.section] ??= []).push({ page: p.page, about: p.about })
    return { data: { sidebar } }
  },
}
