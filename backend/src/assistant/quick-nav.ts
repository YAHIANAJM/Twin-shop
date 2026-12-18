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
  Dashboard: ['dashboard', 'home', 'overview', 'main page', 'accueil', 'tableau de bord', 'الرئيسية', 'لوحة القيادة', 'لوحة التحكم', 'الرئيسيه', 'dachboard', 'lawha', 'rakiza'],
  Clients: ['clients', 'client', 'customers', 'customer', 'العملاء', 'عملاء', 'الزبائن', 'زبناء', 'الزبناء', 'زبائن', 'zbayn', 'zbanaa', 'zboun', 'zabayn', 'clientat'],
  Suppliers: ['suppliers', 'supplier', 'vendors', 'fournisseurs', 'fournisseur', 'الموردين', 'موردين', 'الموردون', 'مورد', 'الموردين', 'mwaridin', 'mowaridin', 'mowarid', 'fournisseurs'],
  Products: ['products', 'product', 'catalog', 'produits', 'produit', 'المنتجات', 'منتجات', 'المنتوجات', 'منتوجات', 'سلع', 'السلع', 'montajat', 'montojat', 'muntajat', 'mntjat'],
  Deliveries: ['deliveries', 'shipments', 'shipment', 'delivery', 'delivery notes', 'delivery note', 'open delivery', 'delivery', 'bons de livraison', 'bon de livraison', 'livraisons', 'livraison', 'التوصيل', 'التسليم', 'سندات التسليم', 'الليفريزون', 'توصيل', 'تسليم', 'تسليمات', 'التسليمات', 'توصيلات', 'التوصيلات', 'ليفريزون', 'taslimat', 'taslim', 'tawsil', 'tawsilat', 'tawsilate', 'taslimate', 'livrezon'],
  Invoices: ['invoices', 'invoice', 'factures', 'facture', 'الفواتير', 'فواتير', 'فاتورة', 'الفاتورة', 'fawatir', 'fawatiir', 'fatoura', 'factura'],
  'Stock Overview': ['stock overview', 'stock', 'stocks', 'inventory', 'inventaire', 'المخزون', 'مخزون', 'الستوك', 'ستوك', 'السطوك', 'makhzoun', 'makhzon', 'makhzun'],
  Expenses: ['expenses', 'expense', 'depenses', 'depense', 'المصاريف', 'مصاريف', 'المصروفات', 'المصاريف', 'masarif', 'masarif', 'masrofat'],
  Payments: ['payments', 'payment', 'paiements', 'paiement', 'المدفوعات', 'الدفعات', 'دفعات', 'الاداءات', 'اداءات', 'الخلاص', 'madfoat', 'madfou3at', 'dafaat', 'dafa3at', 'khlas'],
  'Financial Reports': ['financial reports', 'financial report', 'reports', 'report', 'rapports financiers', 'rapports', 'rapport', 'التقارير', 'تقارير', 'taqarir', 'tkarir', 'taqrir'],
  Employees: ['employees', 'employee', 'staff', 'workers', 'employes', 'employe', 'personnel', 'الموظفين', 'موظفين', 'العمال', 'عمال', 'الخدامة', 'خدامة', '3ommal', 'ommal', 'amal', 'mowadafin', 'mawadafin', 'khdama'],
  Attendance: ['attendance', 'presence', 'presences', 'الحضور', 'حضور', 'الغياب', 'hodour', 'hodor', 'houdour', 'hudur'],
  'Weekly Payroll': ['weekly payroll', 'payroll', 'paie', 'الرواتب', 'رواتب', 'الاجور', 'اجور', 'الاجرة', 'rawatib', 'ojour', 'ujur'],
  'Users & Permissions': ['users and permissions', 'users', 'permissions', 'utilisateurs', 'المستخدمين', 'مستخدمين', 'المستعملين', 'مستعملين', 'mostakhdimin', 'mustakhdimin', 'mosta3mlin'],
  Settings: ['settings', 'setting', 'parametres', 'reglages', 'الاعدادات', 'اعدادات', 'الضبط', 'i3dadat', 'idadat', 'ida3dat'],
}
const VERBS = [
  'take me to', 'take me', 'bring me to', 'bring me', 'go to', 'go', 'open', 'show me', 'show', 'navigate to', 'navigate', 'switch to', 'i want to see', 'let me see', 'let s go to', 'check',
  'emmene moi a', 'emmene moi', 'amene moi', 'ouvre moi', 'ouvre', 'ouvrir', 'va a', 'va', 'aller a', 'aller', 'montre moi', 'affiche', 'je veux voir',
  'افتح', 'افتحي', 'خذني الي', 'خذني', 'وديني الي', 'وديني', 'روح الي', 'روح', 'اذهب الي', 'اذهب', 'ورني', 'اعرض', 'بغيت نشوف', 'بغيت', 'دخلني الي', 'دخلني', 'شوف', 'wdini', 'wedini', 'dkhelni', 'dkhlni', 'bghit nchouf', 'bghit', 'chouf', 'rouh', 'ouvrir',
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

/** For the model's open_page tool: finds the page from whatever the model (or the user) wrote, in any language: "Deliveries", "التسليمات", "تسليمات", "taslimat". */
export function resolvePage(wanted: string, pages: string[]): string | null {
  const w = norm(wanted)
  if (!w) return null
  const lower = pages.find((p) => norm(p) === w)
  if (lower) return lower
  const bare = (x: string) => x.replace(/(^| )ال/g, '$1')
  const wb = bare(w)
  const hit = table.find(([alias, page]) => pages.includes(page) && (alias === w || bare(alias) === wb))
  if (hit) return hit[1]
  if (w.length > 2) {
    const part = pages.find((p) => norm(p).includes(w))
    if (part) return part
    // "الي التسليمات" / "open deliveries please": a known alias inside the text
    const inside = table.find(([alias, page]) => pages.includes(page) && alias.length > 3 && ` ${w} `.includes(` ${alias} `))
    if (inside) return inside[1]
  }
  return null
}
