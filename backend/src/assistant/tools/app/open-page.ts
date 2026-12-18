import { allowedPages } from '../../access'
import { resolvePage } from '../../quick-nav'
import type { Tool } from '../../types'

// Category: app. No database. Does not open anything itself: it returns a `navigate` action that the frontend executes.
export const openPage: Tool<{ page?: string }> = {
  name: 'open_page',
  title: 'Open page',
  category: 'app',
  description: 'Open an app page ("open clients", "take me to products"). Call it directly with the page name exactly as the user said it (English, French, Arabic or Darija): it finds the page itself, so do NOT call get_app_guide first.',
  parameters: { type: 'object', properties: { page: { type: 'string', description: 'Sidebar title, e.g. "Stock Overview".' } }, required: ['page'] },
  async run(args, ctx) {
    const pages = await allowedPages(ctx)
    const page = resolvePage(String(args.page ?? ''), pages)
    if (!page) return { data: { opened: false, note: 'No such page, or this user is not allowed to open it. Tell them.', available: pages } }
    return { data: { opened: true, page }, action: { type: 'navigate', page } }
  },
}
