import type { Tool, ToolCategory } from '../types'

// The text of the abilities card ("what can you do?"). One section per tool category, in the order of the sidebar.
// A section only appears when the user may use at least one tool of that category, so the card never promises what the user cannot do.
// `ask` is what the "Dive deeper" button sends as the user's next message.

export interface AbilitySection { title: string; description: string; ask: string }

export const ABILITIES: Record<ToolCategory, AbilitySection> = {
  summary: {
    title: 'Business summary',
    description: 'Totals at a glance: clients, products, stock value, revenue, expenses and what is still owed to you or by you.',
    ask: 'Give me a business summary for this month',
  },
  clients: {
    title: 'Clients',
    description: 'Find a client, see their contact details, the products made for them and their open orders.',
    ask: 'Show me all our clients',
  },
  suppliers: {
    title: 'Suppliers',
    description: 'Who supplies our materials, their contact details and the materials they provide.',
    ask: 'List our suppliers',
  },
  products: {
    title: 'Products & stock',
    description: 'Current stock, minimum stock, prices, stage (sampling, accepted, rejected) and the recipe of each product.',
    ask: 'What products do we have and how much stock is there?',
  },
  materials: {
    title: 'Raw materials',
    description: 'Fabric, zippers, thread: how much is in stock and which materials are running low.',
    ask: 'Which raw materials are running low?',
  },
  shipments: {
    title: 'Deliveries',
    description: 'Shipments sent to clients on a given day, with their status and the products inside.',
    ask: 'Do we have any delivery today?',
  },
  invoices: {
    title: 'Invoices',
    description: 'Sales invoices with what was paid, what is left and which ones are overdue.',
    ask: 'Which invoices are unpaid or overdue?',
  },
  payments: {
    title: 'Payments',
    description: 'Money received from clients and paid to suppliers over the last days.',
    ask: 'Show me the payments of the last 7 days',
  },
  expenses: {
    title: 'Expenses',
    description: 'Running costs such as rent and electricity, in total and by category.',
    ask: 'What did we spend in the last 30 days?',
  },
  employees: {
    title: 'Employees',
    description: 'Find a staff member by first name, last name or code, with position and department.',
    ask: 'List our employees',
  },
  attendance: {
    title: 'Attendance',
    description: 'Who came to work on a day: present, absent, late, on leave, and overtime.',
    ask: 'Who came to work today?',
  },
  app: {
    title: 'Around the app',
    description: 'Explain what each page is for, tell you where things are, and open a page for you.',
    ask: 'Explain what each page of the app does',
  },
}

/** Sidebar order of the sections. */
const ORDER: ToolCategory[] = ['summary', 'clients', 'suppliers', 'products', 'materials', 'shipments', 'invoices', 'payments', 'expenses', 'employees', 'attendance', 'app']

export function abilitySections(tools: Tool<any>[]) {
  const has = new Set(tools.map((t) => t.category))
  return ORDER.filter((c) => has.has(c)).map((c) => ({ id: c, ...ABILITIES[c] }))
}
