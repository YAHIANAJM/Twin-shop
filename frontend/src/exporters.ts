import { cash, pretty, type Entry } from './erpData'
import { tr, getLang, isRtl } from './i18n/translate'
import type { Column } from './erpUI'

// Export the rows a page is showing as PDF, Excel, Word or CSV. No libraries: Excel and Word open an HTML table
// (they read it as a sheet / a document), and PDF uses the browser's print dialog ("Save as PDF").
export type ExportFormat = 'pdf' | 'excel' | 'word' | 'csv'

const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const cell = (r: Entry, c: Column) => c.type === 'cash' ? cash(Number(r[c.key]) || 0) : c.type === 'date' ? pretty(String(r[c.key] ?? '')) : String(r[c.key] === '' ? 'None' : r[c.key] ?? 'None')

function table(rows: Entry[], cols: Column[]) {
  return `<table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;border-color:#d9d8d4;font-size:12px">`
    + `<thead><tr>${cols.map((c) => `<th style="background:#f2f1ef;text-align:start">${esc(tr(c.label))}</th>`).join('')}</tr></thead>`
    + `<tbody>${rows.map((r) => `<tr>${cols.map((c) => `<td>${esc(cell(r, c))}</td>`).join('')}</tr>`).join('')}</tbody></table>`
}

function page(title: string, body: string) {
  const dir = isRtl() ? 'rtl' : 'ltr'
  return `<!DOCTYPE html><html lang="${getLang()}" dir="${dir}"><head><meta charset="utf-8"><title>${esc(title)}</title>`
    + `<style>body{font-family:Segoe UI,Arial,sans-serif;color:#2B2B2B;margin:24px}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 16px;color:#64635f;font-size:12px}</style></head>`
    + `<body><h1>${esc(title)}</h1><p>Twin Shop · ${esc(new Date().toLocaleDateString())}</p>${body}</body></html>`
}

function save(content: string, type: string, filename: string) {
  const blob = new Blob(['\uFEFF', content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 500)
}

export function exportRows(format: ExportFormat, name: string, rows: Entry[], cols: Column[]) {
  const title = tr(name)
  const file = name.replace(/[^\w\-]+/g, '_')
  if (format === 'csv') {
    const q = (v: unknown, num: boolean) => { const t = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(t) && !num ? `'${t}` : t).replaceAll('"', '""')}"` }
    save([cols.map((c) => q(tr(c.label), false)).join(','), ...rows.map((r) => cols.map((c) => q(cell(r, c), c.type === 'cash')).join(','))].join('\r\n'), 'text/csv;charset=utf-8', `${file}.csv`)
  } else if (format === 'excel') {
    save(`<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body>${table(rows, cols)}</body></html>`, 'application/vnd.ms-excel', `${file}.xls`)
  } else if (format === 'word') {
    save(page(title, table(rows, cols)), 'application/msword', `${file}.doc`)
  } else {
    // PDF: print a clean copy from a hidden frame; the print dialog's "Save as PDF" makes the file.
    const frame = document.createElement('iframe')
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0'
    frame.srcdoc = page(title, table(rows, cols))
    frame.onload = () => { frame.contentWindow?.focus(); frame.contentWindow?.print(); setTimeout(() => frame.remove(), 60000) }
    document.body.appendChild(frame)
  }
}
