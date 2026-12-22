import type { FormEvent, ReactNode } from 'react'
import { LanguageSwitch } from '../i18n/LangContext'

/** Sign-in and invitation pages: the form on one side, a rounded picture panel on the other. */
export default function AuthLayout({ onSubmit, children }: { onSubmit?: (e: FormEvent) => void; children: ReactNode }) {
  return <main className="grid h-dvh min-h-[34rem] grid-cols-1 bg-white text-erp-text min-[861px]:grid-cols-2">
    <form onSubmit={onSubmit} className="auth-form relative flex h-full flex-col overflow-y-auto px-6 py-8 min-[861px]:px-12">
      <div className="flex items-center justify-between gap-3">
        <span className="grid h-11 shrink-0 place-items-center rounded-xl bg-erp-primary px-3"><img src={`${import.meta.env.BASE_URL}twinshop-logo.png`} alt="Twin Shop" className="h-[28px] w-auto"/></span>
        <LanguageSwitch />
      </div>
      <div className="mx-auto grid w-full max-w-[22.5rem] flex-1 content-center gap-4 py-10">{children}</div>
      <div className="mx-auto grid w-full max-w-[22.5rem] gap-4">
        <p className="text-center text-xs tracking-wide text-erp-muted">© {new Date().getFullYear()} ALL RIGHTS RESERVED</p>
      </div>
    </form>
    <aside aria-hidden="true" className="p-[30px] max-[860px]:hidden">
      <div className="relative grid size-full place-items-center overflow-hidden rounded-[28px] bg-[#1b1f14]">
        <img src={`${import.meta.env.BASE_URL}login-bg.jpg`} alt="" className="absolute inset-0 size-full object-cover"/>
        <img src={`${import.meta.env.BASE_URL}twinshop-logo.png`} alt="" className="relative w-[58%] max-w-[27rem] drop-shadow-[0_6px_24px_rgba(0,0,0,.25)]"/>
      </div>
    </aside>
  </main>
}
