import type { FormEvent, ReactNode } from 'react'
import Logo from '../Logo'
import { LanguageSwitch } from '../i18n/LangContext'

/** Sign-in and invitation pages: the form on one side, a rounded picture panel on the other. */
export default function AuthLayout({ onSubmit, children }: { onSubmit?: (e: FormEvent) => void; children: ReactNode }) {
  return <main className="grid h-dvh min-h-[34rem] grid-cols-1 bg-white text-erp-text min-[861px]:grid-cols-2">
    <form onSubmit={onSubmit} className="auth-form relative flex h-full flex-col overflow-y-auto px-6 py-8 min-[861px]:px-12">
      <span className="flex items-center gap-2.5"><Logo /><span className="text-[19px] font-semibold tracking-[-0.03em] text-erp-primary">Twin Shop</span></span>
      <div className="mx-auto grid w-full max-w-[22.5rem] flex-1 content-center gap-4 py-10">{children}</div>
      <div className="mx-auto grid w-full max-w-[22.5rem] gap-4">
        <LanguageSwitch />
        <p className="text-center text-xs tracking-wide text-erp-muted">© {new Date().getFullYear()} ALL RIGHTS RESERVED</p>
      </div>
    </form>
    <aside aria-hidden="true" className="p-[30px] max-[860px]:hidden">
      <div className="relative size-full overflow-hidden rounded-[28px]"><img src={`${import.meta.env.BASE_URL}login-art.jpg`} alt="" className="absolute inset-0 size-full object-cover object-[55%_center]"/></div>
    </aside>
  </main>
}
