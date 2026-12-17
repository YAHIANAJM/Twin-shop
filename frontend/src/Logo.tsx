/** Twin Shop mark. `light` = white tile with purple icon, for use on the purple brand background. */
export default function Logo({ light = false }: { light?: boolean }) {
  return <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${light ? 'bg-white text-erp-primary' : 'bg-erp-primary text-white'}`}><svg aria-hidden="true" viewBox="0 0 24 24" className="size-[23px]" fill="none"><path d="m12 2.8 9.2 5.3v7.8L12 21.2l-9.2-5.3V8.1L12 2.8Z" stroke="currentColor" strokeWidth="1.45"/><path d="m3 8.2 9 5.1 9-5.1m-9 5.1v7.4m-4.4-15L17 11" stroke="currentColor" strokeWidth="1.45"/></svg></span>
}
