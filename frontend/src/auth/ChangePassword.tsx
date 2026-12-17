import { useState, type FormEvent } from 'react'
import { Modal, Field } from '../erpUI'
import { control, primary, button } from '../erpUI'
import { ApiError, useAuth } from './AuthContext'

const MIN = 10

/** Change-password form. `forced` = shown right after signing in with a temporary password: cannot be closed, only Sign out. */
export default function ChangePassword({ forced = false, close }: { forced?: boolean; close?: () => void }) {
  const { changePassword, logout } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (next.length < MIN) return setError(`The new password must be at least ${MIN} characters.`)
    if (next !== again) return setError('The two new passwords do not match.')
    setBusy(true)
    try {
      await changePassword(current, next)
      setDone(true)
      if (!forced) window.setTimeout(() => close?.(), 1200)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cannot reach the server.')
    } finally {
      setBusy(false)
    }
  }

  const form = <form onSubmit={submit} className="grid gap-3.5">
    {forced && <p className="rounded-lg bg-erp-primary-soft p-3 text-sm text-erp-text">You signed in with a temporary password. Choose your own password to continue.</p>}
    <Field label={forced ? 'Temporary password' : 'Current password'}><input type="password" autoComplete="current-password" required className={control} value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
    <Field label={`New password (min. ${MIN} characters)`}><input type="password" autoComplete="new-password" required minLength={MIN} className={control} value={next} onChange={(e) => setNext(e.target.value)} /></Field>
    <Field label="Repeat new password"><input type="password" autoComplete="new-password" required className={control} value={again} onChange={(e) => setAgain(e.target.value)} /></Field>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {done && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">Password changed. Your other sessions were signed out.</p>}
    <div className="flex flex-wrap justify-end gap-2">
      {forced ? <button type="button" className={button} onClick={() => void logout()}>Sign out</button> : <button type="button" className={button} onClick={close}>Cancel</button>}
      <button type="submit" disabled={busy || done} className={`${primary} disabled:opacity-60`}>{busy ? 'Saving…' : 'Change password'}</button>
    </div>
  </form>

  if (forced) return <div className="fixed inset-0 z-50 grid place-items-center bg-[#2A1B5C]/70 p-4"><div role="dialog" aria-modal="true" aria-label="Choose a new password" className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl"><h2 className="mb-3 text-lg font-semibold">Choose a new password</h2>{form}</div></div>
  return <Modal title="Change password" close={close ?? (() => undefined)}>{form}</Modal>
}
