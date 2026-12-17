import { abilitySections } from '../../knowledge/capabilities'
import type { Tool } from '../../types'

// Category: app. No database. Draws the abilities card in the chat. The model never lists abilities itself: it calls this tool.
export const showCapabilities: Tool = {
  name: 'show_capabilities',
  title: 'Show what I can do',
  category: 'app',
  description: 'Call when asked what you can do, how you can help, or "help". It shows a card; then add at most one short sentence.',
  parameters: { type: 'object', properties: {} },
  async run(_args, ctx) {
    const { toolsFor } = await import('./../index') // lazy: index.ts imports this file
    const sections = abilitySections(await toolsFor(ctx))
    return {
      data: { shown_to_user: true, areas: sections.map((s) => s.title), note: 'A card listing these areas was shown to the user. Do not list them again.' },
      card: { type: 'capabilities', title: 'What I can do for you', intro: 'Pick a topic and I will dive in.', sections },
    }
  },
}
