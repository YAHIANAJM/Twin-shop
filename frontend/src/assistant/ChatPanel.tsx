import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import Orb, { type Mood } from './Orb'
import { type AbilityCard, type ChatItem, useAssistantChat } from './useAssistantChat'
import { ApiError } from '../auth/AuthContext'
import { byeLine, canListen, canSpeak, isHangUp, listen, MicDenied, speak, stopSpeaking, transcribe } from './voice'

type Phase = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking'
const PHASE_TEXT: Record<Phase, string> = { idle: '', listening: 'Listening… say "enough" to stop', transcribing: 'Understanding…', thinking: 'Thinking…', speaking: 'Speaking… tap the mic to stop' }
const SPEAK_KEY = 'twin-shop:speak'

type Tool = Extract<ChatItem, { kind: 'tool' }>

const dot = { running: 'bg-amber-500 animate-pulse', ok: 'bg-emerald-500', failed: 'bg-red-500' } as const
const dotLabel = { running: 'Running', ok: 'Done', failed: 'Failed' } as const

/** "Atlas · open orders" from the arguments the model sent. */
const argsLine = (args: unknown) =>
  args && typeof args === 'object'
    ? Object.values(args as Record<string, unknown>).filter((v) => v !== '' && v != null && v !== false).map(String).join(' · ')
    : ''

/** One tool the assistant used: a dot that is orange while it runs, green when it worked, red if it failed. Click to see what it sent and got back. */
function ToolStep({ t }: { t: Tool }) {
  const [open, setOpen] = useState(false)
  const line = argsLine(t.args)
  return (
    <div className="rounded-lg border border-erp-line bg-white text-xs">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full min-w-0 items-center gap-2 px-2.5 py-2 text-left">
        <span role="img" aria-label={dotLabel[t.status]} className={`size-2.5 shrink-0 rounded-full ${dot[t.status]}`} />
        <span className="shrink-0 font-semibold text-erp-text">{t.title}</span>
        {line && <span className="min-w-0 truncate text-erp-primary">{line}</span>}
        <span className="ml-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap text-erp-muted">
          {t.status === 'running' ? 'running…' : <>{t.summary}{t.ms != null && <span> · {t.ms} ms</span>}</>}
          <svg viewBox="0 0 20 20" className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 5 5 5-5" /></svg>
        </span>
      </button>
      {open && (
        <div className="space-y-2 border-t border-erp-line px-2.5 py-2">
          <div><span className="rounded bg-erp-primary-soft px-1.5 py-0.5 font-medium text-erp-primary">{t.category}</span> <span className="font-mono text-erp-muted">{t.name}</span></div>
          <div><p className="mb-0.5 font-medium text-erp-muted">Asked with</p><pre className="max-h-24 overflow-auto rounded bg-erp-bg p-1.5 whitespace-pre-wrap">{JSON.stringify(t.args, null, 2)}</pre></div>
          {t.status !== 'running' && <div><p className="mb-0.5 font-medium text-erp-muted">Got back</p><pre className="max-h-40 overflow-auto rounded bg-erp-bg p-1.5 whitespace-pre-wrap">{JSON.stringify(t.result, null, 2)}</pre></div>}
        </div>
      )}
    </div>
  )
}

/** **bold** and `code` inside one line. Plain React nodes only (nothing from the model is ever injected as HTML). */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong>
    : part.startsWith('`') && part.endsWith('`') && part.length > 2 ? <code key={i} className="rounded bg-erp-bg px-1 font-mono text-xs">{part.slice(1, -1)}</code>
    : part)
}

/** The assistant's answer: paragraphs, bullet / numbered lines and bold. */
function Answer({ text }: { text: string }) {
  return <div className="space-y-1">{text.split('\n').map((line, i) => {
    const item = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/.exec(line)
    if (item) return <div key={i} className="flex gap-1.5"><span className="shrink-0 text-erp-muted">{item[1] ? item[1] + '.' : '•'}</span><span>{inline(item[2])}</span></div>
    return line.trim() ? <p key={i}>{inline(line)}</p> : <div key={i} className="h-1" />
  })}</div>
}

/** "What can you do?": a title, then one block per area (title, smaller description, Dive deeper at the bottom right), a straight line between blocks. */
const PAGE = 3 // sections shown first, and added by each "Load more" (UI only: the server sends them all)

function Abilities({ card, busy, onAsk }: { card: AbilityCard; busy: boolean; onAsk: (text: string) => void }) {
  const [shown, setShown] = useState(PAGE)
  const rest = card.sections.length - shown
  return (
    <div className="overflow-hidden rounded-xl border border-erp-line bg-white shadow-sm">
      <div className="px-4 pt-3 pb-3">
        <h3 className="text-base font-semibold text-erp-text">{card.title}</h3>
        <p className="mt-0.5 text-xs text-erp-muted">{card.intro}</p>
      </div>
      <ul className="divide-y divide-erp-line border-t border-erp-line">
        {card.sections.slice(0, shown).map((s) => (
          <li key={s.id} className="px-4 py-3">
            <h4 className="text-sm font-semibold text-erp-text">{s.title}</h4>
            <p className="mt-0.5 text-xs leading-relaxed text-erp-muted">{s.description}</p>
            <div className="mt-2.5 flex justify-end">
              <button type="button" disabled={busy} onClick={() => onAsk(s.ask)} title={s.ask}
                className="inline-flex items-center gap-1 rounded-md border border-erp-primary/30 px-2.5 py-1 text-xs font-medium text-erp-primary hover:bg-erp-primary-soft disabled:opacity-40">
                Dive deeper
                <svg viewBox="0 0 20 20" className="size-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10h12m-5-5 5 5-5 5" /></svg>
              </button>
            </div>
          </li>
        ))}
      </ul>
      {rest > 0 && (
        <div className="border-t border-erp-line px-4 py-2.5 text-center">
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className="rounded-md px-3 py-1 text-xs font-medium text-erp-primary hover:bg-erp-primary-soft">
            Load more <span className="text-erp-muted">({rest} left)</span>
          </button>
        </div>
      )}
    </div>
  )
}

const iconBtn = 'grid size-8 place-items-center rounded-md text-erp-muted hover:bg-erp-bg hover:text-erp-text focus-visible:outline-2 focus-visible:outline-erp-primary'

export default function ChatPanel({ onClose, onMood }: { onClose: () => void; onMood?: (m: Mood) => void }) {
  const { items, busy, loaded, configured, tts, load, send, newChat } = useAssistantChat()
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)

  const [phase, setPhase] = useState<Phase>('idle')
  const [speakOn, setSpeakOn] = useState(() => localStorage.getItem(SPEAK_KEY) === '1')
  const [voiceError, setVoiceError] = useState('')
  const [level, setLevel] = useState(0)
  const hearing = useRef<{ stop?: () => void }>({}) // lets the mic button end the current recording by hand
  const convo = useRef<AbortController | null>(null) // set while a hands-free conversation is running

  // The orb lives in the chat header while the chat is open and shows what the assistant is doing: listening, thinking, talking.
  const mood: Mood = phase === 'listening' ? 'listening' : phase === 'speaking' ? 'talking' : phase !== 'idle' || busy ? 'thinking' : 'idle'

  useEffect(() => { void load() }, [load])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [items, busy])
  useEffect(() => { if (loaded) input.current?.focus() }, [loaded])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onClose() }
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  // The orb (owned by the widget, standing beside the chat box) shows what the assistant is doing.
  useEffect(() => { onMood?.(mood) }, [mood, onMood])
  useEffect(() => () => onMood?.('idle'), [onMood])

  // Leaving the chat (or closing it) ends any listening / speaking.
  useEffect(() => () => { convo.current?.abort(); stopSpeaking() }, [])

  const toggleSpeak = () => {
    const next = !speakOn
    setSpeakOn(next); localStorage.setItem(SPEAK_KEY, next ? '1' : '0')
    if (!next) stopSpeaking()
  }

  /** Reads an answer aloud (if there is something to say) while the orb glows. */
  const say = async (r: { spoken?: string; lang: string } | null) => {
    if (!r?.spoken) return
    setPhase('speaking')
    await speak(r.spoken, r.lang, tts)
  }

  /** Hands-free talking: listen -> understand -> answer (written and spoken) -> listen again. Ends with the mic button, silence twice, or an error. */
  const converse = async () => {
    const ctl = new AbortController()
    convo.current = ctl
    setVoiceError('')
    let quiet = 0
    let gaveUp = false
    try {
      while (!ctl.signal.aborted) {
        if (quiet >= 2) { gaveUp = true; break }
        setPhase('listening')
        hearing.current = {}
        const audio = await listen(ctl.signal, setLevel, hearing.current)
        if (ctl.signal.aborted) break
        const heard = audio ? (setPhase('transcribing'), await transcribe(audio)) : ''
        if (ctl.signal.aborted) break
        if (!heard) { quiet++; continue }
        quiet = 0
        // "Okay, that's enough": ends the talking by voice, no question sent.
        if (isHangUp(heard)) { const bye = byeLine(heard); setPhase('speaking'); await speak(bye.text, bye.lang, tts); break }
        setPhase('thinking')
        // Speaking starts the moment the answer arrives, together with the page moving (not after the stream closes).
        const talk: { p?: Promise<void> } = {}
        const reply = await send(heard, true, (r) => { talk.p = say(r) })
        await talk.p
        if (ctl.signal.aborted || !reply) break
        if (ctl.signal.aborted) break
        await new Promise((r) => setTimeout(r, 350)) // let the speaker go quiet before the mic opens again
      }
      if (gaveUp) setVoiceError('I could not hear you. Check that the right microphone is selected, then tap the mic and talk.')
    } catch (err) {
      setVoiceError(err instanceof MicDenied || err instanceof ApiError ? err.message : 'Voice did not work. You can still type.')
    } finally {
      if (convo.current === ctl) convo.current = null
      stopSpeaking(); setLevel(0); setPhase('idle')
      input.current?.focus()
    }
  }

  const onMic = () => {
    if (convo.current) { convo.current.abort(); stopSpeaking(); setLevel(0); setPhase('idle'); return } // Stop: ends everything at once
    if (busy) return
    stopSpeaking()
    void converse()
  }

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!text.trim() || busy || convo.current) return
    const message = text
    setText(''); stopSpeaking()
    const talk: { p?: Promise<void> } = {}
    await send(message, speakOn, (r) => { if (speakOn && !convo.current) talk.p = say(r) })
    if (talk.p) { await talk.p; setPhase('idle') }
  }

  return (
    // On a wide screen the orb stands alone to the left of the chat box; on a phone there is no room, so it stays in the header.
    <div className="pointer-events-none fixed inset-x-2 bottom-2 z-30 flex items-start gap-2 sm:inset-x-auto sm:right-4 sm:bottom-4 print:hidden">
    <section role="dialog" aria-label="Twin Assistant chat" className="pointer-events-auto flex h-[min(34rem,calc(100dvh-1rem))] w-full flex-col overflow-hidden rounded-xl border border-erp-line bg-white shadow-2xl sm:h-[min(38rem,calc(100dvh-2rem))] sm:w-[25rem]">
      <header className="flex items-center gap-2 border-b border-erp-line bg-erp-primary-soft py-1 pr-2 pl-3 sm:py-2 max-sm:pl-2">
        <Orb mood={mood} size={64} className="shrink-0 sm:hidden" />
        <div className="min-w-0"><h2 className="text-sm font-semibold text-erp-text">Twin Assistant</h2><p className="flex items-center gap-1 text-xs text-erp-muted"><span className="size-1.5 rounded-full bg-emerald-500" />Online</p></div>
        <span className="ml-auto" />
        {canSpeak() && (
          <button type="button" onClick={toggleSpeak} aria-pressed={speakOn} title={speakOn ? 'Speaking answers: on' : 'Speak answers aloud'} aria-label="Speak answers aloud" className={iconBtn + (speakOn ? ' bg-erp-primary-soft text-erp-primary' : '')}>
            <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8v4h3l4 3.5v-11L6 8H3Z" />{speakOn ? <path d="M13 7.5a3.5 3.5 0 0 1 0 5M15.5 5a7 7 0 0 1 0 10" /> : <path d="m13.5 8 4 4m0-4-4 4" />}</svg>
          </button>
        )}
        <button type="button" onClick={() => void newChat()} disabled={busy} title="New chat" aria-label="New chat" className={iconBtn}>
          <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 10a6 6 0 1 1-2-4.5M16 3v3.5h-3.5" /></svg>
        </button>
        <button type="button" onClick={onClose} title="Close" aria-label="Close chat" className={iconBtn}>
          <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m5 5 10 10M15 5 5 15" /></svg>
        </button>
      </header>

      <div className="flex-1 space-y-2.5 overflow-x-hidden overflow-y-auto bg-erp-bg/60 p-3" aria-live="polite">
        {!loaded && <p className="text-center text-xs text-erp-muted">Loading…</p>}
        {loaded && !items.length && (
          <div className="rounded-lg bg-white p-3 text-sm text-erp-text shadow-sm">
            <p className="font-semibold">Hi, I'm your Twin Assistant.</p>
            <p className="mt-1 text-erp-muted">Ask me about clients, product and material stock, deliveries, employees or who came to work today. I can also open a page for you.</p>
            {!configured && <p className="mt-2 rounded bg-amber-50 p-2 text-xs text-amber-800">The assistant is not switched on yet: the server has no Groq key.</p>}
          </div>
        )}
        {items.map((it, i) =>
          it.kind === 'user' ? <div key={i} className="ml-8 rounded-2xl rounded-br-sm bg-erp-primary px-3 py-2 text-sm text-white">{it.text}</div>
          : it.kind === 'assistant' ? <div key={i} className="mr-8 rounded-2xl rounded-bl-sm bg-white px-3 py-2 text-sm text-erp-text shadow-sm"><Answer text={it.text} /></div>
          : it.kind === 'card' ? <Abilities key={i} card={it.card} busy={busy} onAsk={(t) => void send(t)} />
          : it.kind === 'error' ? <div key={i} role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{it.text}</div>
          : <ToolStep key={it.id} t={it} />)}
        {busy && !items.some((i) => i.kind === 'tool' && i.status === 'running') && <p className="text-xs text-erp-muted"><span className="inline-block size-2 animate-pulse rounded-full bg-amber-500 align-middle" /> Thinking…</p>}
        <div ref={end} />
      </div>

      {(phase !== 'idle' || voiceError) && (
        <div className="flex items-center gap-2 border-t border-erp-line bg-erp-primary-soft px-3 py-1.5 text-xs" role="status">
          {voiceError ? <span className="text-red-700">{voiceError}</span> : <>
            <span className={'size-2 rounded-full bg-erp-primary ' + (phase === 'listening' ? '' : 'animate-pulse')} style={phase === 'listening' ? { transform: 'scale(' + (1 + level * 1.5).toFixed(2) + ')' } : undefined} />
            <span className="min-w-0 flex-1 truncate text-erp-text">{PHASE_TEXT[phase]}</span>
            {phase === 'listening' && <button type="button" onClick={() => hearing.current.stop?.()} className="shrink-0 rounded-md border border-erp-primary/40 bg-white px-2 py-0.5 font-medium text-erp-primary hover:bg-erp-primary-soft">Send now</button>}
            <button type="button" onClick={onMic} className="shrink-0 rounded-md bg-red-600 px-2 py-0.5 font-medium text-white hover:bg-red-700">Stop</button>
          </>}
        </div>
      )}
      <form onSubmit={submit} className="flex items-end gap-2 border-t border-erp-line bg-white p-2">
        <textarea ref={input} value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={1000} placeholder="Ask me anything…" aria-label="Message"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void submit() } }}
          className="max-h-24 min-h-10 flex-1 resize-none rounded-lg border border-erp-line px-3 py-2 text-sm outline-none focus:border-erp-primary" />
        {canListen() && (
          <button type="button" onClick={onMic} disabled={busy && phase === 'idle'} aria-pressed={phase !== 'idle'} title={phase === 'idle' ? 'Talk to me' : 'Stop talking'} aria-label={phase === 'idle' ? 'Talk to the assistant' : 'Stop talking'}
            className={'grid size-10 place-items-center rounded-lg border disabled:opacity-40 ' + (phase === 'idle' ? 'border-erp-line text-erp-primary hover:bg-erp-primary-soft' : 'border-erp-primary bg-erp-primary text-white')}>
            {phase === 'idle'
              ? <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="7" y="2" width="6" height="10" rx="3" /><path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v3" /></svg>
              : <svg viewBox="0 0 20 20" className="size-4" fill="currentColor"><rect x="5" y="5" width="10" height="10" rx="2" /></svg>}
          </button>
        )}
        <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="grid size-10 place-items-center rounded-lg bg-erp-primary text-white hover:bg-erp-primary-hover disabled:opacity-40">
          <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10 17 3l-4 14-3-6-7-1Z" /></svg>
        </button>
      </form>
    </section>
    </div>
  )
}
