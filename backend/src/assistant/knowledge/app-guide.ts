// What the assistant knows about the app itself. It is NOT put in the system prompt: the model fetches it
// with the get_app_guide tool only when the user asks "where is...", "what does X page do", "take me to...".
// Keep `page` identical to the sidebar titles (they are also the keys in role_page_access).

export interface GuidePage {
  page: string
  section: string
  /** One short line: what the page is for. */
  about: string
  /** Pages only the Director can open, whatever the permissions table says. */
  directorOnly?: boolean
}

// Same order as the sidebar.
export const APP_GUIDE: GuidePage[] = [
  { section: 'Overview', page: 'Dashboard', about: 'Business overview: totals, revenue vs expenses, client payment status.' },
  { section: 'Business Management', page: 'Clients', about: 'Client directory: contacts, what they ordered, balances.' },
  { section: 'Business Management', page: 'Suppliers', about: 'Who supplies our materials: contacts and balances.' },
  { section: 'Business Management', page: 'Products', about: 'Product catalog: designs, samples, recipes, prices and stock.' },
  { section: 'Business Management', page: 'Deliveries', about: 'Opening a delivery for a client: products and quantities, marked delivered (stock goes out then), then the invoice and its payments.' },
  { section: 'Business Management', page: 'Invoices', about: 'Sales invoices to clients and their payment status.' },
  { section: 'Business Management', page: 'Workshops', about: 'Work we send to outside workshops (finition, retouche...) and work we receive from outside, paid per piece.' },
  { section: 'Inventory', page: 'Stock Overview', about: 'Current stock of materials and products, low-stock alerts.' },
  { section: 'Financial Management', page: 'Expenses', about: 'Running costs: rent, electricity, transport...' },
  { section: 'Financial Management', page: 'Payments', about: 'Money received from clients and paid to suppliers.' },
  { section: 'Financial Management', page: 'Financial Reports', about: 'Reports and exports on sales, expenses and balances.' },
  { section: 'Workforce', page: 'Employees', about: 'Staff directory: positions, departments, status.' },
  { section: 'Workforce', page: 'Attendance', about: 'Daily presence of each employee, overtime.' },
  { section: 'Workforce', page: 'Weekly Payroll', about: 'Weekly pay calculated from approved attendance.' },
  { section: 'Administration', page: 'Users & Permissions', about: 'Create/invite users and choose what assistants can open.', directorOnly: true },
  { section: 'Administration', page: 'Settings', about: 'Workspace settings.', directorOnly: true },
]
