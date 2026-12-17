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

export async function sendInviteEmail(p: { to: string; name: string; inviter: string; role: string; link: string; expiresAt: Date }) {
  if (!transporter) throw new Error('SMTP is not configured')
  const roleText = p.role === 'director' ? 'Director / Admin' : 'Assistant'
  const until = p.expiresAt.toUTCString()
  await transporter.sendMail({
    from: env.MAIL_FROM,
    to: p.to,
    subject: 'You have been invited to Twin Shop',
    text: `Hello ${p.name},\n\n${p.inviter} invited you to Twin Shop as ${roleText}.\n\nOpen this link to choose your password and sign in:\n${p.link}\n\nThe link works once and expires on ${until}.\nIf you were not expecting this, ignore this email.\n`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#1c2333">
<h2 style="color:#7C4DFF;margin:0 0 12px">Twin Shop</h2>
<p>Hello ${esc(p.name)},</p>
<p><strong>${esc(p.inviter)}</strong> invited you to Twin Shop as <strong>${esc(roleText)}</strong>.</p>
<p><a href="${esc(p.link)}" style="display:inline-block;background:#7C4DFF;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">Accept invitation</a></p>
<p style="font-size:13px;color:#667085">Or paste this link in your browser:<br>${esc(p.link)}</p>
<p style="font-size:13px;color:#667085">The link works once and expires on ${esc(until)}. If you were not expecting this, ignore this email.</p></div>`,
  })
}
