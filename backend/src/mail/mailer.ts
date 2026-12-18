import nodemailer from 'nodemailer'
import { env } from '../config/env'

export const mailEnabled = Boolean(env.SMTP_HOST && env.MAIL_FROM)

const transporter = mailEnabled
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
    })
  : null

/** Boot-time check. Never stops the server: a bad SMTP setting only disables sending, and the Director gets the link instead. */
export async function checkMail() {
  if (!transporter) {
    console.log('[mail] SMTP not configured - invitation links will be shown to the Director to send by hand (set SMTP_HOST and MAIL_FROM in .env)')
    return
  }
  try {
    await transporter.verify()
    console.log(`[mail] SMTP OK - ${env.SMTP_HOST}:${env.SMTP_PORT}${env.SMTP_SECURE ? ' (TLS)' : ''}, sending as ${env.MAIL_FROM}`)
  } catch (err) {
    console.warn(`[mail] SMTP check FAILED (${(err as Error).message}) - invitations will fall back to a copyable link`)
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function appUrl() {
  return (env.APP_URL ?? env.CORS_ORIGIN).replace(/\/+$/, '')
}

const BRAND = '#2B2B2B'

export async function sendInviteEmail(p: { to: string; name: string; inviter: string; role: string; pages: string[] | null; link: string; expiresAt: Date }) {
  if (!transporter) throw new Error('SMTP is not configured')
  const roleText = p.role === 'director' ? 'Director / Admin' : 'Assistant'
  const until = p.expiresAt.toUTCString()
  const everything = p.role === 'director'
  const list = everything ? [] : (p.pages ?? [])
  const accessText = everything ? 'Full access to every page.' : p.pages === null ? 'The default Assistant pages.' : list.length ? '' : 'No page yet - the Director will give you access.'
  const checks = list.map((pg) => `<tr><td style="padding:3px 10px 3px 0;color:${BRAND};font-size:16px;line-height:20px">&#9745;</td><td style="padding:3px 0;font-size:14px;line-height:20px;color:#1c2333">${esc(pg)}</td></tr>`).join('')
  await transporter.sendMail({
    from: env.MAIL_FROM,
    to: p.to,
    subject: `${p.inviter} invited you to Twin Shop`,
    text: `Hello ${p.name},\n\n${p.inviter} invited you to Twin Shop with the role: ${roleText}.\n${everything || p.pages === null || !list.length ? accessText : 'Pages you can open: ' + list.join(', ') + '.'}\n\nOpen your invitation:\n${p.link}\n\nThe link works once and expires on ${until}.\nIf you were not expecting this, ignore this email.\n`,
    html: `<div style="background:#f2f2f2;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#1c2333">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:auto;border-radius:16px;overflow:hidden;background:#ffffff;border:1px solid #e3e3e3">
<tr><td bgcolor="${BRAND}" style="background:${BRAND};background-image:linear-gradient(135deg,#2B2B2B,#1A1A1A);padding:26px 28px;color:#ffffff">
<div style="font-size:20px;font-weight:700;letter-spacing:-0.3px;color:#ffffff !important"><font color="#ffffff">Twin Shop</font></div>
<div style="margin-top:6px;font-size:13px;color:#ffffff !important"><font color="#ffffff">Every process. One platform.</font></div></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 4px;font-size:24px;line-height:30px;color:#1c2333;border-bottom:2px solid #F0A44B;display:inline-block;padding-bottom:4px">Hello ${esc(p.name)}</h1>
<p style="margin:18px 0 0;font-size:15px;line-height:23px"><strong>${esc(p.inviter)}</strong> invited you to Twin Shop with the role:</p>
<p style="margin:10px 0 0"><span style="display:inline-block;background:#E8E8E8;color:#1A1A1A;font-weight:700;font-size:14px;padding:6px 14px;border-radius:999px">${esc(roleText)}</span></p>
<p style="margin:22px 0 8px;font-size:13px;font-weight:700;color:#566375;text-transform:uppercase;letter-spacing:.6px">Pages you can open</p>
${accessText ? `<p style="margin:0;font-size:14px;color:#1c2333">${esc(accessText)}</p>` : `<table role="presentation" cellpadding="0" cellspacing="0">${checks}</table>`}
<p style="margin:28px 0 0"><a href="${esc(p.link)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;padding:13px 26px;border-radius:10px;font-weight:700;font-size:15px">Open invitation</a></p>
<p style="margin:22px 0 0;font-size:12px;line-height:18px;color:#667085">Button not working? Paste this link in your browser:<br><span style="word-break:break-all">${esc(p.link)}</span></p>
<p style="margin:12px 0 0;font-size:12px;line-height:18px;color:#667085">The link works once and expires on ${esc(until)}. If you were not expecting this, ignore this email.</p>
</td></tr></table></div>`,
  })
}
