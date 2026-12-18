import { ar, arPatterns } from './ar'
import { fr, frPatterns } from './fr'

export type Lang = 'en' | 'fr' | 'ar'
export const LANGS: { code: Lang; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'ar', label: 'العربية' },
]

const KEY = 'twin-shop:lang'
const isLang = (v: unknown): v is Lang => v === 'en' || v === 'fr' || v === 'ar'

/** The language in use. Read by tr() everywhere; changed only through setLang() (which re-renders the app). */
let current: Lang = (() => {
  try { const v = localStorage.getItem(KEY); if (isLang(v)) return v } catch { /* private mode */ }
  return 'en'
})()

export const getLang = () => current
export const isRtl = () => current === 'ar'

const dicts: Record<Exclude<Lang, 'en'>, { map: Record<string, string>; patterns: [RegExp, string][] }> = {
  fr: { map: fr, patterns: frPatterns },
  ar: { map: ar, patterns: arPatterns },
}

/** Applies the language to the page itself: direction, lang attribute, tab title. */
export function applyLang(lang: Lang) {
  current = lang
  try { localStorage.setItem(KEY, lang) } catch { /* ignore */ }
  const html = document.documentElement
  html.lang = lang
  html.dir = lang === 'ar' ? 'rtl' : 'ltr'
}
applyLang(current)

/** Strings seen with no translation (dev only): window.__missing lists them so the dictionaries can be completed. */
const missing = new Set<string>()
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __missing: Set<string> }).__missing = missing

const cache: Record<string, Map<string, string>> = { fr: new Map(), ar: new Map() }

/** Translates one UI string. Exact match first, then the same text without surrounding spaces, then the patterns (numbers etc.). */
export function tr(text: string): string {
  if (current === 'en' || !text) return text
  const c = cache[current]
  const hit = c.get(text)
  if (hit !== undefined) return hit
  const d = dicts[current]
  let out: string | undefined = d.map[text]
  if (out === undefined) {
    const t = text.trim()
    if (t && t !== text && d.map[t] !== undefined) out = text.replace(t, () => d.map[t])
  }
  if (out === undefined) {
    // lower-case names built in code ("clients", "stock overview"): look up the capitalised form
    const t = text.trim()
    const cap = t.charAt(0).toUpperCase() + t.slice(1)
    const title = t.replace(/\b[a-z]/g, (c) => c.toUpperCase())
    const found = [cap, title].find((k) => k !== t && d.map[k] !== undefined)
    if (t && found) out = text.replace(t, () => d.map[found])
  }
  if (out === undefined) {
    const t = text.trim()
    for (const [re, to] of d.patterns) {
      const m = re.exec(t)
      if (m) { out = text.replace(t, () => to.replace(/\$(\d)/g, (_, i) => tr(m[+i]))); break } // the changing part is translated too
    }
  }
  if (out === undefined) {
    out = text
    if (import.meta.env.DEV && /[A-Za-z]{3,}/.test(text) && !/^[\w.+-]+@[\w.-]+$/.test(text.trim())) missing.add(text.trim())
  }
  c.set(text, out)
  return out
}

/** Date/number formatting follows the language but always uses Western digits (0-9), as in Morocco. */
export const locale = () => (current === 'ar' ? 'ar-MA-u-nu-latn' : current === 'fr' ? 'fr-FR' : 'en-US')
