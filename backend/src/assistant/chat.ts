import type { AccessClaims } from '../auth/tokens'
import { env } from '../config/env'
import { query } from '../db/pool'
import { GroqError, type GroqMessage, type GroqToolCall, groqChat } from './groq'
import { ADDRESS, buildSystemPrompt } from './knowledge/identity'
import { acknowledgement, capabilitiesLines, navLine, detectLang, firstSentences, plainSpeech, splitSay, type Lang } from './speech'
import { quickNavigate } from './quick-nav'
import { ALL_TOOLS, runTool, toGroqTools, toolsFor } from './tools'
import type { Card, ToolContext } from './types'

// The conversation loop: user message -> model -> (tool calls -> model)* -> final answer.
// Every step is announced through `emit` so the chat UI can show it live (orange dot while a tool runs, green when it worked).

export type ChatEvent =
  | { type: 'tool_start'; id: string; name: string; title: string; category: string; args: unknown }
  | { type: 'tool_end'; id: string; ok: boolean; ms: number; summary: string; result: unknown }
  | { type: 'action'; action: { type: 'navigate'; page: string } }
  | { type: 'card'; card: Card }
  | { type: 'message'; text: string; lang: Lang; spoken?: string } // spoken: what to read aloud (voice mode only)
  | { type: 'error'; code: string; message: string }

const MAX_STEPS = 5 // model calls per question: stops a model that keeps calling tools forever
const MAX_TOOL_CHARS = 6000 // a tool result longer than this is cut before the model reads it

export interface ActiveSession { id: string; expiresAt: string }

export async function activeSession(userId: string): Promise<ActiveSession | null> {
  const { rows } = await query<{ id: string; expires_at: Date }>(
    'select id, expires_at from assistant_sessions where user_id = $1 and expires_at > now() order by started_at desc limit 1', [userId])
  return rows[0] ? { id: rows[0].id, expiresAt: rows[0].expires_at.toISOString() } : null
}

/** The session expires `ASSISTANT_SESSION_HOURS` after its FIRST message; the next message after that starts a fresh one. */
async function sessionFor(userId: string): Promise<ActiveSession> {
  const current = await activeSession(userId)
  if (current) return current
  void deleteExpiredSessions().catch(() => undefined) // a new chat starts: also tidy old ones (serverless has no hourly timer)
  const { rows } = await query<{ id: string; expires_at: Date }>(
    `insert into assistant_sessions (user_id, expires_at) values ($1, now() + make_interval(secs => $2)) returning id, expires_at`,
    [userId, env.ASSISTANT_SESSION_HOURS * 3600])
  return { id: rows[0].id, expiresAt: rows[0].expires_at.toISOString() }
}

export async function endSession(userId: string) {
  await query('delete from assistant_sessions where user_id = $1', [userId])
}

export async function deleteExpiredSessions() {
  const r = await query('delete from assistant_sessions where expires_at <= now()')
  if (r.rowCount) console.log(`[assistant] cleanup: ${r.rowCount} expired session(s) deleted`)
}

interface Row { role: 'user' | 'assistant' | 'tool'; content: string | null; tool_calls: GroqToolCall[] | null; tool_call_id: string | null }

const save = (sessionId: string, m: { role: string; content?: string | null; tool_calls?: unknown; tool_call_id?: string; tool_name?: string; ok?: boolean; ms?: number }) =>
  query(
    'insert into assistant_messages (session_id, role, content, tool_calls, tool_call_id, tool_name, ok, ms) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id',
    [sessionId, m.role, m.content ?? null, m.tool_calls ? JSON.stringify(m.tool_calls) : null, m.tool_call_id ?? null, m.tool_name ?? null, m.ok ?? null, m.ms ?? null])

/** The last N messages as the model expects them. It must never start in the middle of a tool exchange, so leading tool/assistant-tool rows are dropped. */
async function history(sessionId: string): Promise<GroqMessage[]> {
  const { rows } = await query<Row>(
    'select role, content, tool_calls, tool_call_id from (select id, role, content, tool_calls, tool_call_id from assistant_messages where session_id = $1 order by id desc limit $2) t order by id',
    [sessionId, env.ASSISTANT_HISTORY_MESSAGES])
  const firstUser = rows.findIndex((r) => r.role === 'user')
  return rows.slice(firstUser < 0 ? rows.length : firstUser).map((r): GroqMessage =>
    r.role === 'tool' ? { role: 'tool', tool_call_id: r.tool_call_id ?? '', content: r.content ?? '' }
    : r.role === 'assistant' ? { role: 'assistant', content: r.content, ...(r.tool_calls ? { tool_calls: r.tool_calls } : {}) }
    : { role: 'user', content: r.content ?? '' })
}

const summarize = (ok: boolean, data: unknown): string => {
  const d = data as { count?: number; error?: string; opened?: boolean; page?: string } | null
  if (!ok) return 'failed' // the reason is in the result (shown when the step is expanded)
  if (typeof d?.count === 'number') return d.count === 1 ? '1 result' : `${d.count} results`
  if (d?.opened === true) return `opened ${d.page}`
  if (d?.opened === false) return 'not available'
  return 'done'
}

/** Cuts what the UI receives for the "details" view (the model got the full, capped result). */
const forUi = (data: unknown) => {
  const s = JSON.stringify(data)
  return s.length > 3000 ? { truncated: true, preview: s.slice(0, 3000) } : data
}

/** Turns the model's raw answer into what the chat shows and what is read aloud. */
function shape(raw: string, voice: boolean): { text: string; spoken?: string } {
  const { say, rest } = splitSay(raw)
  const text = say && rest ? `${say}\n\n${rest}` : say || rest
  if (!voice) return { text }
  return { text, spoken: plainSpeech(say || firstSentences(rest)) }
}

export async function runChat(user: AccessClaims, text: string, emit: (e: ChatEvent) => void, isOpen: () => boolean, voice = false): Promise<void> {
  const ctx: ToolContext = { user }
  const lang = detectLang(text)
  const session = await sessionFor(user.sub)
  const questionId = (await save(session.id, { role: 'user', content: text })).rows[0].id

  // A plain "open <page>" needs no model: the page opens at once and the acknowledgement is spoken straight away (zero tokens spent).
  const quickPage = await quickNavigate(text, ctx)
  if (quickPage) {
    const id = 'quick_' + Math.random().toString(36).slice(2, 10)
    const args = JSON.stringify({ page: quickPage })
    const call: GroqToolCall = { id, type: 'function', function: { name: 'open_page', arguments: args } }
    emit({ type: 'tool_start', id, name: 'open_page', title: 'Open page', category: 'app', args: { page: quickPage } })
    const run = await runTool('open_page', args, ctx)
    emit({ type: 'tool_end', id, ok: run.ok, ms: run.ms, summary: summarize(run.ok, run.data), result: forUi(run.data) })
    if (run.action) emit({ type: 'action', action: run.action })
    const ack = navLine(lang, quickPage, ADDRESS)
    await save(session.id, { role: 'assistant', content: null, tool_calls: [call] })
    await save(session.id, { role: 'tool', content: JSON.stringify(run.data), tool_call_id: id, tool_name: 'open_page', ok: run.ok, ms: run.ms })
    await save(session.id, { role: 'assistant', content: ack })
    console.log(`[assistant] ${user.code} quick navigation -> ${quickPage} (no model call)`)
    emit({ type: 'message', text: ack, lang, ...(voice ? { spoken: ack } : {}) })
    return
  }

  const tools = await toolsFor(ctx)
  const system: GroqMessage = { role: 'system', content: buildSystemPrompt(user, tools, undefined, voice) }
  const messages: GroqMessage[] = [system, ...(await history(session.id))]
  // The model copies the language of the history and of the (English) instructions: remind it, on this turn only, which language the user just used.
  const last = messages[messages.length - 1]
  if (last.role === 'user' && lang !== 'en') last.content += lang === 'ar' ? '\n\n(ردّ بالحروف العربية وبكلمات بسيطة، بنفس أسلوبي.)' : '\n\n(Réponds en français.)'

  for (let step = 0; step < MAX_STEPS; step++) {
    if (!isOpen()) return // the browser went away: stop spending tokens
    const t0 = Date.now()
    let reply
    try {
      reply = await groqChat(messages, toGroqTools(tools), `${user.code} step ${step + 1}`)
    } catch (err) {
      const e = err as GroqError
      emit({ type: 'error', code: e.code ?? 'UNAVAILABLE', message: e.message })
      // Nothing was answered yet: forget the question, so a failed try (e.g. usage limit) does not pile up unanswered messages in the history.
      if (step === 0) await query('delete from assistant_messages where id = $1', [questionId]).catch(() => undefined)
      return
    }
    console.log(`[assistant] ${user.code} model ${env.GROQ_MODEL} step ${step + 1}: ${reply.toolCalls.length ? reply.toolCalls.map((c) => c.function.name).join(', ') : 'answer'} (${Date.now() - t0} ms, ${reply.tokens} tokens)`)

    if (!reply.toolCalls.length) {
      const shaped = shape(reply.content || (lang === 'ar' ? 'عذرا، ما لقيت جوابا.' : lang === 'fr' ? 'Désolé, je n’ai pas trouvé de réponse.' : 'Sorry, I could not find an answer.'), voice)
      await save(session.id, { role: 'assistant', content: shaped.text })
      emit({ type: 'message', ...shaped, text: shaped.text, lang })
      return
    }

    messages.push({ role: 'assistant', content: reply.content || null, tool_calls: reply.toolCalls })
    await save(session.id, { role: 'assistant', content: reply.content || null, tool_calls: reply.toolCalls })

    let capTitles: string[] | null = null // set when the ONLY thing asked was "what can you do" and the card was drawn
    let openedPage: string | null = null // set when the ONLY thing asked was to open a page, and it worked
    for (const call of reply.toolCalls) {
      const tool = ALL_TOOLS.find((t) => t.name === call.function.name)
      let args: unknown = {}
      try { args = call.function.arguments ? JSON.parse(call.function.arguments) : {} } catch { /* runTool reports it */ }
      emit({ type: 'tool_start', id: call.id, name: call.function.name, title: tool?.title ?? call.function.name, category: tool?.category ?? 'app', args })

      const run = await runTool(call.function.name, call.function.arguments, ctx)
      let content = JSON.stringify(run.data)
      if (content.length > MAX_TOOL_CHARS) content = JSON.stringify({ truncated: true, note: 'Result too long, ask the user to narrow the search.', preview: content.slice(0, MAX_TOOL_CHARS) })
      console.log(`[assistant:context] ${user.code} tool ${call.function.name} returned ${run.ok ? '' : '(failed) '}${JSON.stringify(run.data).length} chars${JSON.stringify(run.data).length > MAX_TOOL_CHARS ? ` -> cut to ${MAX_TOOL_CHARS}` : ''}`)
      messages.push({ role: 'tool', tool_call_id: call.id, content })
      await save(session.id, { role: 'tool', content, tool_call_id: call.id, tool_name: call.function.name, ok: run.ok, ms: run.ms })

      emit({ type: 'tool_end', id: call.id, ok: run.ok, ms: run.ms, summary: summarize(run.ok, run.data), result: forUi(run.data) })
      if (run.action) emit({ type: 'action', action: run.action })
      if (run.card) emit({ type: 'card', card: run.card })
      capTitles = reply.toolCalls.length === 1 && call.function.name === 'show_capabilities' && run.card ? run.card.sections.map((x) => x.title) : null
      openedPage = reply.toolCalls.length === 1 && call.function.name === 'open_page' && run.action ? run.action.page : null
    }

    // The card says it all: no second model call either; aloud only the titles are read.
    if (capTitles) {
      const line = capabilitiesLines(lang, capTitles)
      await save(session.id, { role: 'assistant', content: line.text })
      emit({ type: 'message', text: line.text, lang, ...(voice ? { spoken: line.spoken } : {}) })
      return
    }

    // Navigation needs no second model call (it would cost ~2,500 tokens to say "done"): answer directly.
    if (openedPage) {
      // The model already said it next to the call ("Yes sir, opening Invoices."), in the user's language; otherwise a short fixed line.
      const shaped = shape(reply.content || acknowledgement(lang, openedPage, ADDRESS), voice)
      await save(session.id, { role: 'assistant', content: shaped.text })
      emit({ type: 'message', ...shaped, text: shaped.text, lang })
      return
    }
  }
  const msg = lang === 'ar' ? 'ما قدرت نكمل هادشي. عاود سولني بطريقة أبسط.' : lang === 'fr' ? 'Je n’ai pas pu terminer. Reformulez plus simplement, s’il vous plaît.' : 'I could not finish that. Please ask in a simpler way.'
  await save(session.id, { role: 'assistant', content: msg })
  emit({ type: 'message', text: msg, lang, ...(voice ? { spoken: msg } : {}) })
}

/** What the chat window shows when it opens: the current session rebuilt as UI items (user / assistant / tool steps). */
export type UiItem =
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string }
  | { kind: 'card'; card: Card }
  | { kind: 'tool'; id: string; name: string; title: string; category: string; args: unknown; ok: boolean; ms: number; summary: string; result: unknown }

export async function sessionItems(sessionId: string, ctx: ToolContext): Promise<UiItem[]> {
  const { rows } = await query<Row & { ok: boolean | null; ms: number | null }>(
    'select role, content, tool_calls, tool_call_id, ok, ms from assistant_messages where session_id = $1 order by id', [sessionId])
  const results = new Map(rows.filter((r) => r.role === 'tool').map((r) => [r.tool_call_id, r]))
  const items: UiItem[] = []
  for (const r of rows) {
    if (r.role === 'user') items.push({ kind: 'user', text: r.content ?? '' })
    else if (r.role === 'assistant') {
      // A row that calls tools may carry a little lead-in text; the answer that follows is what is shown.
      if (r.content && !r.tool_calls?.length) items.push({ kind: 'assistant', text: splitSay(r.content).say ? shape(r.content, false).text : r.content })
      for (const c of r.tool_calls ?? []) {
        const res = results.get(c.id)
        let args: unknown = {}
        try { args = JSON.parse(c.function.arguments || '{}') } catch { /* keep {} */ }
        let data: unknown = null
        try { data = res?.content ? JSON.parse(res.content) : null } catch { /* keep null */ }
        const ok = res?.ok ?? false
        const tool = ALL_TOOLS.find((t) => t.name === c.function.name)
        items.push({ kind: 'tool', id: c.id, name: c.function.name, title: tool?.title ?? c.function.name, category: tool?.category ?? 'app', args, ok, ms: res?.ms ?? 0, summary: res ? summarize(ok, data) : 'no result', result: forUi(data) })
        // The abilities card is not stored: it is drawn again from what this user may use today.
        if (ok && tool?.name === 'show_capabilities') {
          const again = await tool.run({}, ctx).catch(() => null)
          if (again?.card) items.push({ kind: 'card', card: again.card })
        }
      }
    }
  }
  return items
}

