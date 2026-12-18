import { useEffect, useRef, useState } from 'react'
import { LanguageSwitch } from './i18n/LangContext'
import { Icon } from './erpUI'

const initials = (name: string) => name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()

/** Account card in the top bar: who is signed in, change password, sign out. Anchored right so it never overflows. */
export default function UserMenu({ name, code, roleLabel, onChangePassword, onSignOut }: { name: string; code: string; roleLabel: string; onChangePassword: () => void; onSignOut: () => void }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); root.current?.querySelector('button')?.focus() } }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [open])

  const item = 'flex min-h-11 w-full items-center px-3.5 text-start text-sm font-medium hover:bg-erp-bg'
  return <div ref={root} className="relative border-s border-erp-line ps-2 sm:ps-3">
    <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={`Signed in as ${name}. Open account menu`} onClick={() => setOpen(!open)} className="flex min-h-11 items-center gap-2 rounded-lg px-1.5 text-start hover:bg-erp-bg">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-erp-primary text-xs font-semibold text-white">{initials(name)}</span>
      <span className="hidden min-w-0 sm:block"><span className="block truncate text-sm leading-4 font-semibold">{name}</span><span className="block truncate text-xs leading-4 text-erp-muted">{roleLabel}</span></span>
      <Icon name="down" className={`size-4 text-erp-muted transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && <div role="menu" className="absolute top-full end-0 z-40 mt-2 w-64 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-erp-line bg-white shadow-xl">
      <div className="border-b border-erp-line bg-erp-bg px-3.5 py-2.5"><p className="truncate text-sm font-semibold">{name}</p><p className="truncate text-xs text-erp-muted">{code} · {roleLabel}</p></div>
      <div className="border-t border-erp-line p-2 sm:hidden"><LanguageSwitch className="w-full [&>select]:w-full" /></div>
      <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onChangePassword() }}>Change password</button>
      <button type="button" role="menuitem" className={`${item} border-t border-erp-line text-erp-primary`} onClick={() => { setOpen(false); onSignOut() }}>Sign out</button>
    </div>}
  </div>
}
