import type { FormEvent, ReactNode } from 'react'
import Logo from '../Logo'
import { LanguageSwitch } from '../i18n/LangContext'

/** Brand panel on the left, floating white card on the right. Used by the sign-in and invitation pages. */
export default function AuthLayout({ onSubmit, children }: { onSubmit?: (e: FormEvent) => void; children: ReactNode }) {
  return <main className="relative min-h-dvh bg-[#141414] text-erp-text">
    {/* Left: brand panel */}
    <section className="relative flex min-h-dvh flex-col justify-between overflow-hidden bg-gradient-to-br from-erp-primary via-[#1A1A1A] to-[#1A1A1A] px-10 py-8 text-white max-[860px]:hidden">
      <svg aria-hidden="true" viewBox="0 0 540 540" className="pointer-events-none absolute -top-10 -left-10 h-[130%] w-auto text-[#B3B3B3] opacity-60">
        <defs><pattern id="login-weave" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M0 11 11 0m0 44 33-33M0 33 33 0m0 44 11-11M0 11l33 33M11 0l33 33M0 33l11 11M33 0l11 11" fill="none" stroke="currentColor" strokeOpacity=".37"/><circle cx="22" cy="22" r="1.5" fill="currentColor" fillOpacity=".6"/></pattern></defs>
        <path d="M231 0h309v540H52Z" fill="url(#login-weave)"/>
        <path d="m420 150 10 10-10 10-10-10Z" fill="#F0A44B"/><path d="m318 313 8 8-8 8-8-8Z" fill="#6CAA94"/><path d="m497 424 6 6-6 6-6-6Z" fill="#D0D0D0"/>
      </svg>
      <div className="relative z-10 flex items-center gap-2.5">
        <Logo light />
        <span className="text-[19px] font-semibold tracking-[-0.03em]">Twin Shop</span>
      </div>
      <div className="relative z-10 max-w-md pb-6">
        <h1 className="text-[34px] leading-[1.15] font-semibold tracking-[-0.04em]">Every process.<br />One platform.</h1>
        <p className="mt-3 text-[15px] text-white/75">Clients, suppliers, materials, samples, orders and stock — managed together in one workspace.</p>
      </div>
    </section>

    {/* Right: sign-in card */}
    <form onSubmit={onSubmit} className="relative z-20 grid content-center gap-3.5 bg-white p-6 shadow-[0_24px_60px_#14141459] min-[861px]:absolute min-[861px]:top-2.5 min-[861px]:end-2.5 min-[861px]:bottom-2.5 min-[861px]:w-[690px] min-[861px]:max-w-[calc(100%-20px)] min-[861px]:overflow-y-auto min-[861px]:rounded-[1.25rem] min-[861px]:px-6 max-[860px]:min-h-dvh">
      <div className="mb-2 min-[861px]:hidden"><span className="flex items-center gap-2.5"><Logo /><span className="text-[19px] font-semibold tracking-[-0.03em] text-erp-primary">Twin Shop</span></span></div>
      <div className="mx-auto grid w-full max-w-sm gap-3.5">{children}</div>
      <div className="mx-auto mt-2 w-full max-w-sm"><LanguageSwitch /></div>
    </form>
  </main>
}
