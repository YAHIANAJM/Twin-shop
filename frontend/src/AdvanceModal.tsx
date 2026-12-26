import { useState, type FormEvent } from 'react'
import { Field, Icon, Modal, button, control, primary } from './erpUI'
import { cash, day, offset, pretty, round, type Entry } from './erpData'

/** Advance payment (tasbee9): money given to an employee before payday. It is saved as a record and taken off his net salary in the weekly payroll of that week. */
export default function AdvanceModal({ employees, advances, payroll, employee, date: day0, close, save }: { employees: Entry[]; advances: Entry[]; payroll: Entry[]; employee: string; date?: string; close: () => void; save: (input: { employee: string; date: string; amount: number; note: string }) => string }) {
  const [who, setWho] = useState(employee)
  const [date, setDate] = useState(day0 || day())
  const [error, setError] = useState('')
  const person = employees.find((e) => e.id === who)
  // what he already took in the week of the chosen day
  const week = payroll.find((p) => date >= String(p.week) && date <= offset(6, String(p.week)))?.week as string | undefined
  const from = String(week ?? offset(-((new Date(date).getDay() + 6) % 7), date))
  const taken = round(advances.filter((a) => a.employee === who && String(a.date) >= from && String(a.date) <= offset(6, from)).reduce((n, a) => n + Number(a.amount || 0), 0))
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    const amount = Number(f.get('amount'))
    if (!who) return setError('Choose the employee.')
    if (!(amount > 0)) return setError('Enter the amount of the advance.')
    const problem = save({ employee: who, date, amount, note: String(f.get('note') ?? '').trim() })
    if (problem) setError(problem)
  }
  return <Modal title="Advance payment" close={close} width="w-[min(94vw,30rem)]">
    <form onSubmit={submit} className="grid gap-3.5">
      <Field label="Employee" required><select className={control} value={who} onChange={(e) => setWho(e.target.value)} required><option value="">Select…</option>{employees.filter((e) => e.status === 'Active' || e.id === who).map((e) => <option key={String(e.id)} value={String(e.id)}>{`${e.name} · ${e.id}`}</option>)}</select></Field>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Amount (DH)" required><input name="amount" className={control} type="number" min="1" step=".01" required autoFocus/></Field>
        <Field label="Date" required><input className={control} type="date" required value={date} onChange={(e) => e.target.value && setDate(e.target.value)}/></Field>
      </div>
      <Field label="Note"><input name="note" className={control} maxLength={120} placeholder="Optional"/></Field>
      {person && <p className="rounded-lg bg-erp-bg p-3 text-sm">Already taken in the week of {pretty(from)}: <strong>{cash(taken)}</strong>. The advance is taken off his net salary in that week's payroll.</p>}
      {error && <p role="alert" className="text-sm font-medium text-[#b3261e]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={close} className={button}>Cancel</button><button type="submit" className={primary}><Icon name="check"/>Save advance</button></div>
    </form>
  </Modal>
}
