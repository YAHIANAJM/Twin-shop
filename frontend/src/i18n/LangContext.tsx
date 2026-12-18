import { createContext, useContext } from 'react'
import { LANGS, type Lang } from './translate'

interface LangState { lang: Lang; setLang: (l: Lang) => void }
export const LangContext = createContext<LangState>({ lang: 'en', setLang: () => undefined })
export const useLang = () => useContext(LangContext)

/** The language dropdown: English / Français / العربية. `dark` = on the purple panel. */
export function LanguageSwitch({ className = '' }: { className?: string }) {
  const { lang, setLang } = useLang()
  return <label className={`relative inline-flex items-center ${className}`}>
    <span className="sr-only">Language</span>
    <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute start-2.5 size-4 text-erp-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" /></svg>
    <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="lang-select min-h-10 cursor-pointer rounded-lg border border-erp-line bg-white py-1.5 ps-8 pe-7 text-sm font-medium text-erp-text hover:border-[#C4C4C4] focus:border-erp-primary focus:outline-none">
      {LANGS.map((l) => <option key={l.code} value={l.code} lang={l.code === 'ar' ? 'ar' : l.code}>{l.label}</option>)}
    </select>
    <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute end-2 size-4 text-erp-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 5 5 5-5" /></svg>
  </label>
}
