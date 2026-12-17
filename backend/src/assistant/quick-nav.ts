import { allowedPages } from './access'
import type { ToolContext } from './types'

// "Take me to the products": a plain navigation request does not need the language model at all. It is recognised here (English, French, Arabic),
// so the page starts opening at once, nothing is spent from the model's per-minute token limit, and the answer can be spoken immediately.
// It is strict on purpose: after removing the verb, the page name and filler words NOTHING may be left. "show me the clients who owe money" still goes to the model.

/** Lower case, no accents / Arabic marks, one kind of alef/yeh/heh, punctuation turned into spaces. */
export const norm = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/(^| )لل/g, '$1ال').replace(/\s+/g, ' ').trim()

const ALIASES: Record<string, string[]> = {
  Dashboard: ['dashboard', 'home', 'overview', 'main page', 'accueil', 'tableau de bord', 'الرئيسية', 'لوحة القيادة', 'لوحة التحكم'],
  Clients: ['clients', 'client', 'customers', 'customer', 'العملاء', 'عملاء', 'الزبائن', 'زبناء'],
  Suppliers: ['suppliers', 'supplier', 'vendors', 'fournisseurs', 'fournisseur', 'الموردين', 'موردين', 'الموردون'],
  Products: ['products', 'product', 'catalog', 'produits', 'produit', 'المنتجات', 'منتجات'],
  Invoices: ['invoices', 'invoice', 'factures', 'facture', 'الفواتير', 'فواتير'],
  'Stock Overview': ['stock overview', 'stock', 'stocks', 'inventory', 'inventaire', 'المخزون', 'مخزون'],
  Expenses: ['expenses', 'expense', 'depenses', 'depense', 'المصاريف', 'مصاريف', 'المصروفات'],
  Payments: ['payments', 'payment', 'paiements', 'paiement', 'المدفوعات', 'الدفعات', 'دفعات'],
  'Financial Reports': ['financial reports', 'financial report', 'reports', 'report', 'rapports financiers', 'rapports', 'rapport', 'التقارير', 'تقارير'],
  Employees: ['employees', 'employee', 'staff', 'workers', 'employes', 'employe', 'personnel', 'الموظفين', 'موظفين', 'العمال'],
  Attendance: ['attendance', 'presence', 'presences', 'الحضور', 'حضور'],
  'Weekly Payroll': ['weekly payroll', 'payroll', 'paie', 'الرواتب'],
  'Users & Permissions': ['users and permissions', 'users', 'permissions', 'utilisateurs', 'المستخدمين'],
  Settings: ['settings', 'setting', 'parametres', 'reglages', 'الاعدادات'],
}
const VERBS = [
  'take me to', 'take me', 'bring me to', 'bring me', 'go to', 'go', 'open', 'show me', 'show', 'navigate to', 'navigate', 'switch to', 'i want to see', 'let me see', 'let s go to', 'check',
  'emmene moi a', 'emmene moi', 'amene moi', 'ouvre moi', 'ouvre', 'ouvrir', 'va a', 'va', 'aller a', 'aller', 'montre moi', 'affiche', 'je veux voir',
  'افتح', 'افتحي', 'خذني الي', 'خذني', 'وديني الي', 'وديني', 'روح الي', 'روح', 'اذهب الي', 'اذهب', 'ورني', 'اعرض',
].map(norm).sort((a, b) => b.length - a.length)
const FILLERS = new Set('the a an to page section tab screen module my please now ok okay hey hi can you could would will for me la le les l au aux de du des mes mon ma s il te vous plait svp stp moi الي من فضلك لو سمحت صفحه قسم لي يا'.split(' '))

const table = Object.entries(ALIASES)
  .flatMap(([page, list]) => list.map((a) => [norm(a), page] as const))
  .sort((a, b) => b[0].length - a[0].length)

const cut = (s: string, phrase: string): string | null => (s.includes(` ${phrase} `) ? s.replace(` ${phrase} `, ' ') : null)

/** The page named when the message is ONLY a request to open a page; otherwise null. */
export function pageFromText(text: string): string | null {
  if (text.length > 80) return null
  let s = ` ${norm(text)} `
  let page: string | null = null
  for (const [alias, title] of table) {
    const rest = cut(s, alias)
    if (rest != null) { page = title; s = rest; break }
  }
  if (!page) return null
  let verb = false
  for (const v of VERBS) {
    const rest = cut(s, v)
    if (rest != null) { verb = true; s = rest; break }
  }
  if (!verb) return null
  if (s.split(' ').some((w) => w && !FILLERS.has(w))) return null
  return page
}

/** The same, but only for a page this user may open (otherwise the model answers, e.g. "you cannot open that"). */
export async function quickNavigate(text: string, ctx: ToolContext): Promise<string | null> {
  const page = pageFromText(text)
  return page && (await allowedPages(ctx)).includes(page) ? page : null
}
