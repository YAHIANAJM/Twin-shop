import { allowedPages } from '../../access'
import type { Tool } from '../../types'

// Category: app. No database. Does not open anything itself: it returns a `navigate` action that the frontend executes.
export const openPage: Tool<{ page?: string }> = {
  name: 'open_page',
  title: 'Open page',
  category: 'app',
  description: 'Open an app page ("open clients", "take me to products"). Call it directly with the page name: it finds the page itself, so do NOT call get_app_guide first.',
  parameters: { type: 'object', properties: { page: { type: 'string', description: 'Sidebar title, e.g. "Stock Overview".' } }, required: ['page'] },
  async run(args, ctx) {
    const wanted = String(args.page ?? '').trim().toLowerCase()
    const pages = await allowedPages(ctx)
    const page = pages.find((p) => p.toLowerCase() === wanted) ?? pages.find((p) => p.toLowerCase().includes(wanted) && wanted.length > 2)
    if (!page) return { data: { opened: false, note: 'No such page, or this user is not allowed to open it. Tell them.', available: pages } }
    return { data: { opened: true, page }, action: { type: 'navigate', page } }
  },
}
