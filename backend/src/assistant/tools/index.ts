import { allowedPages } from '../access'
import type { Tool, ToolContext, ToolResult } from '../types'
import { getAppGuide } from './app/get-app-guide'
import { openPage } from './app/open-page'
import { showCapabilities } from './app/show-capabilities'
import { getAttendance } from './attendance/get-attendance'
import { searchClients } from './clients/search-clients'
import { searchEmployees } from './employees/search-employees'
import { getExpenses } from './expenses/get-expenses'
import { getInvoices } from './invoices/get-invoices'
import { getPayments } from './payments/get-payments'
import { getBusinessSummary } from './summary/get-business-summary'
import { searchSuppliers } from './suppliers/search-suppliers'
import { searchMaterials } from './materials/search-materials'
import { searchProducts } from './products/search-products'
import { getShipments } from './shipments/get-shipments'

/** What runTool gives back: the tool result plus whether it worked and how long it took (the chat UI shows both). */
export type ToolRun = ToolResult & { ok: boolean; ms: number }

// THE LIST OF EVERYTHING THE ASSISTANT CAN DO. To add a tool: create its file in the right category folder, import it, add it here.
// Every tool is read-only except open_page, which only asks the browser to navigate.
export const ALL_TOOLS: Tool<any>[] = [
  // business summary (dashboard / reports numbers)
  getBusinessSummary,
  // clients + suppliers
  searchClients,
  searchSuppliers,
  // products + materials (stock)
  searchProducts,
  searchMaterials,
  // deliveries
  getShipments,
  // money: invoices, payments, expenses
  getInvoices,
  getPayments,
  getExpenses,
  // employees + attendance
  searchEmployees,
  getAttendance,
  // app (abilities card, sidebar knowledge, navigation)
  showCapabilities,
  getAppGuide,
  openPage,
]

/** Tools this user may use: a tool that needs a page is hidden when the user cannot open that page. */
export async function toolsFor(ctx: ToolContext): Promise<Tool<any>[]> {
  const pages = new Set(await allowedPages(ctx))
  return ALL_TOOLS.filter((t) => !t.requiresPage || pages.has(t.requiresPage))
}

/** The format Groq (OpenAI-compatible) expects in the `tools` field. */
export const toGroqTools = (tools: Tool<any>[]) =>
  tools.map((t) => ({ type: 'function' as const, function: { name: t.name, description: t.description, parameters: t.parameters } }))

/**
 * Runs one tool call chosen by the model. Re-checks permission (the model only sees allowed tools, but never trust it),
 * logs one line per call so you can follow what happens, and turns failures into a result the model can explain.
 */
export async function runTool(name: string, rawArgs: unknown, ctx: ToolContext): Promise<ToolRun> {
  const started = Date.now()
  const done = (r: ToolResult, ok: boolean): ToolRun => ({ ...r, ok, ms: Date.now() - started })
  const tool = ALL_TOOLS.find((t) => t.name === name)
  const who = `${ctx.user.code}`
  if (!tool) {
    console.warn(`[assistant] ${who} unknown tool "${name}"`)
    return done({ data: { error: `Unknown tool ${name}` } }, false)
  }
  if (tool.requiresPage && !(await allowedPages(ctx)).includes(tool.requiresPage)) {
    console.warn(`[assistant] ${who} DENIED ${name} (needs page "${tool.requiresPage}")`)
    return done({ data: { error: `This user is not allowed to see ${tool.requiresPage}. Tell them they do not have access.` } }, false)
  }
  try {
    const args = typeof rawArgs === 'string' ? (rawArgs.trim() ? JSON.parse(rawArgs) : {}) : ((rawArgs as object) ?? {})
    const result = await tool.run(args, ctx)
    const count = (result.data as { count?: number })?.count
    console.log(`[assistant] ${who} ${tool.category}/${name} ${JSON.stringify(args)} -> ${count ?? 'ok'} (${Date.now() - started} ms)`)
    return done(result, true)
  } catch (err) {
    console.error(`[assistant] ${who} ${tool.category}/${name} FAILED: ${(err as Error).message}`)
    return done({ data: { error: 'The lookup failed. Say you could not check right now.' } }, false)
  }
}
