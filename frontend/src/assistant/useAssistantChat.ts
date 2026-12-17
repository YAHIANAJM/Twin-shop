import { useCallback, useRef, useState } from 'react'
import { api, apiRaw, ApiError } from '../auth/AuthContext'

// Talks to /api/assistant. The answer streams in as events, so a tool shows up as "running" (orange) the moment the model
// asks for it and turns green (or red) when the server has run it.

export type ToolStatus = 'running' | 'ok' | 'failed'

/** The abilities card sent by the server ("what can you do?"). `ask` is what the Dive deeper button sends. */
export interface AbilityCard { type: 'capabilities'; title: string; intro: string; sections: { id: string; title: string; description: string; ask: string }[] }

export type ChatItem =
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string }
  | { kind: 'tool'; id: string; name: string; title: string; category: string; args: unknown; status: ToolStatus; ms?: number; summary?: string; result?: unknown }
  | { kind: 'card'; card: AbilityCard }
  | { kind: 'error'; text: string }

type ServerItem =
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string }
  | { kind: 'card'; card: AbilityCard }
  | { kind: 'tool'; id: string; name: string; title: string; category: string; args: unknown; ok: boolean; ms: number; summary: string; result: unknown }

type ServerEvent =
  | { type: 'tool_start'; id: string; name: string; title: string; category: string; args: unknown }
  | { type: 'tool_end'; id: string; ok: boolean; ms: number; summary: string; result: unknown }
  | { type: 'action'; action: { type: 'navigate'; page: string } }
  | { type: 'card'; card: AbilityCard }
  | { type: 'message'; text: string; lang: string; spoken?: string }
  | { type: 'error'; code: string; message: string }

/** The assistant's final answer: `spoken` is the short part to read aloud (only when the question came by voice or the speaker is on). */
export interface Reply { text: string; lang: string; spoken?: string }

export function useAssistantChat() {
  const [items, setItems] = useState<ChatItem[]>([])
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [configured, setConfigured] = useState(true)
  const [tts, setTts] = useState(false) // the server has a spoken voice (George)
  const sending = useRef(false)
  const navigated = useRef(false) // did this answer open a page? (the orb stays by the sidebar until the next answer that does not)

  const load = useCallback(async () => {
    try {
      const r = await api<{ configured: boolean; tts?: boolean; items: ServerItem[] }>('/api/assistant/session')
      setConfigured(r.configured); setTts(!!r.tts)
      setItems(r.items.map((i) => (i.kind === 'tool' ? { ...i, status: i.ok ? 'ok' : 'failed' } as ChatItem : i)))
    } catch {
      setItems([{ kind: 'error', text: 'Could not load the chat.' }])
    }
    setLoaded(true)
  }, [])

  const handle = useCallback((e: ServerEvent) => {
    if (e.type === 'tool_start') setItems((p) => [...p, { kind: 'tool', id: e.id, name: e.name, title: e.title, category: e.category, args: e.args, status: 'running' }])
    else if (e.type === 'tool_end') setItems((p) => p.map((i) => (i.kind === 'tool' && i.id === e.id ? { ...i, status: e.ok ? 'ok' : 'failed', ms: e.ms, summary: e.summary, result: e.result } : i)))
    else if (e.type === 'card') setItems((p) => [...p, { kind: 'card', card: e.card }])
    else if (e.type === 'message') setItems((p) => [...p, { kind: 'assistant', text: e.text }])
    else if (e.type === 'error') setItems((p) => [...p, { kind: 'error', text: e.message }])
    else if (e.type === 'action' && e.action.type === 'navigate') { navigated.current = true; window.dispatchEvent(new CustomEvent('twin-shop:guide', { detail: e.action.page })) } // the orb walks you to the sidebar item (see AssistantWidget)
  }, [])

  /** `onReply` is called the moment the answer arrives (before the stream closes) so speaking can start with the navigation. */
  const send = useCallback(async (text: string, voice = false, onReply?: (r: Reply) => void): Promise<Reply | null> => {
    const message = text.trim()
    if (!message || sending.current) return null
    let reply: Reply | null = null
    sending.current = true
    navigated.current = false
    setBusy(true)
    setItems((p) => [...p, { kind: 'user', text: message }])
    try {
      const res = await apiRaw('/api/assistant/chat', { method: 'POST', body: JSON.stringify({ message, voice }) })
      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let cut: number
        while ((cut = buffer.indexOf('\n\n')) >= 0) {
          const line = buffer.slice(0, cut).replace(/^data: /, '')
          buffer = buffer.slice(cut + 2)
          if (!line) continue
          const ev = JSON.parse(line) as ServerEvent
          if (ev.type === 'message') { reply = { text: ev.text, lang: ev.lang, spoken: ev.spoken }; onReply?.(reply) }
          handle(ev)
        }
      }
    } catch (err) {
      handle({ type: 'error', code: 'ERROR', message: err instanceof ApiError ? err.message : 'Could not reach the assistant.' })
    } finally {
      // A tool that never got its result (connection dropped) must not stay orange forever.
      setItems((p) => p.map((i) => (i.kind === 'tool' && i.status === 'running' ? { ...i, status: 'failed', summary: 'no result' } : i)))
      sending.current = false
      setBusy(false)
      window.dispatchEvent(new CustomEvent('twin-shop:answered', { detail: { navigated: navigated.current } }))
    }
    return reply
  }, [handle])

  const newChat = useCallback(async () => {
    if (sending.current) return
    await api('/api/assistant/new', { method: 'POST' }).catch(() => undefined)
    setItems([])
  }, [])

  return { items, busy, loaded, configured, tts, load, send, newChat }
}
