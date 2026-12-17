import type { AccessClaims } from '../auth/tokens'

/** The categories are also the sub-folders of tools/. */
export type ToolCategory = 'clients' | 'suppliers' | 'products' | 'materials' | 'invoices' | 'payments' | 'expenses' | 'summary' | 'employees' | 'attendance' | 'shipments' | 'app'

/** Who is asking. Taken from the verified access token, never from the model. */
export interface ToolContext {
  user: AccessClaims
}

/** What a tool gives back to the model. `action` is for the browser (e.g. open a page); the model never sees it as data to edit. */
export interface ToolResult {
  /** JSON the model reads to write its answer. Keep it small: only fields useful for a reply. */
  data: unknown
  /** Instruction for the frontend, executed after the answer is shown. */
  action?: { type: 'navigate'; page: string }
  /** A ready-made card the chat window draws (e.g. the abilities card). The model only gets `data`, never the card. */
  card?: Card
}

/** The abilities card: one section per area, each with a "Dive deeper" button that sends `ask` as the user's next message. */
export interface Card {
  type: 'capabilities'
  title: string
  intro: string
  sections: { id: string; title: string; description: string; ask: string }[]
}

export interface Tool<Args = Record<string, unknown>> {
  /** snake_case name the model calls. */
  name: string
  /** Short label shown in the chat UI while/after the tool runs, e.g. "Search clients". */
  title: string
  category: ToolCategory
  /** Tells the model WHEN to use the tool. This is the main thing it chooses by. */
  description: string
  /** JSON-Schema of the arguments. */
  parameters: Record<string, unknown>
  /** Sidebar page the user must be allowed to open to use this tool (the same permission as in Users & Permissions). */
  requiresPage?: string
  run(args: Args, ctx: ToolContext): Promise<ToolResult>
}
