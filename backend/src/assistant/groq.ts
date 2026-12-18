import { env } from '../config/env'

// Minimal Groq client (OpenAI-compatible chat completions). Groq remembers nothing: every call carries the whole context.

export interface GroqToolCall { id: string; type: 'function'; function: { name: string; arguments: string } }
export type GroqMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: GroqToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string }

export class GroqError extends Error {
  constructor(public code: 'NOT_CONFIGURED' | 'RATE_LIMITED' | 'UNAVAILABLE', message: string) { super(message) }
}

export const groqConfigured = () => Boolean(env.GROQ_API_KEY)

const kb = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))
const approxTokens = (chars: number) => Math.round(chars / 3.3) // rough: real counts come back from Groq as `usage`

/** What is about to be sent to the model, in sizes only (never the words, unless ASSISTANT_DEBUG_CONTEXT=true on a dev machine). */
function describeContext(messages: GroqMessage[], tools: unknown[]) {
  const size = (m: GroqMessage) => (m.content?.length ?? 0) + ('tool_calls' in m && m.tool_calls ? JSON.stringify(m.tool_calls).length : 0)
  const system = messages.filter((m) => m.role === 'system').reduce((n, m) => n + size(m), 0)
  const toolsChars = JSON.stringify(tools).length
  const rest = messages.filter((m) => m.role !== 'system')
  const by = (role: string) => rest.filter((m) => m.role === role)
  const chars = (list: GroqMessage[]) => list.reduce((n, m) => n + size(m), 0)
  const total = system + toolsChars + chars(rest)
  const line = `system ${kb(system)} | ${tools.length} tools ${kb(toolsChars)} | history ${rest.length} msgs ${kb(chars(rest))} (user ${by('user').length}, assistant ${by('assistant').length}, tool results ${by('tool').length} = ${kb(chars(by('tool')))}) | ~${approxTokens(total)} tokens est.`
  if (env.ASSISTANT_DEBUG_CONTEXT) {
    const list = messages.map((m, i) => `   #${i} ${m.role.padEnd(9)} ${String(size(m)).padStart(6)} chars  ${JSON.stringify((m.content ?? '').slice(0, 70))}${'tool_calls' in m && m.tool_calls ? ' + tool_calls ' + m.tool_calls.map((c) => c.function.name).join(',') : ''}`)
    return `${line}\n${list.join('\n')}`
  }
  return line
}

export async function groqChat(messages: GroqMessage[], tools: unknown[], label = ''): Promise<{ content: string; toolCalls: GroqToolCall[]; tokens: number }> {
  if (!env.GROQ_API_KEY) throw new GroqError('NOT_CONFIGURED', 'The assistant is not configured yet (no GROQ_API_KEY on the server).')
  const body = {
    model: env.GROQ_MODEL,
    messages,
    temperature: 0.2,
    max_tokens: 450, // answers are short; Groq also counts the reserved answer size against the tokens-per-minute limit
    ...(tools.length ? { tools, tool_choice: 'auto' } : {}),
    ...(env.GROQ_MODEL.startsWith('openai/') ? { reasoning_effort: 'low' } : {}),
  }
  console.log(`[assistant:context] ${label} ${describeContext(messages, tools)}`)
  const post = async (payload: object): Promise<Response> => {
    try {
      return await fetch(`${env.GROQ_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GROQ_API_KEY}` },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30_000),
      })
    } catch {
      throw new GroqError('UNAVAILABLE', 'The assistant could not be reached. Try again in a moment.')
    }
  }
  let res = await post(body)
  // HTTP 400 "tool_use_failed": the model wrote a broken tool call (happens now and then). Ask again once; if it fails again, answer without tools.
  for (let attempt = 1; res.status === 400 && attempt <= 2; attempt++) {
    const err = (await res.json().catch(() => null)) as { error?: { code?: string; type?: string } } | null
    console.error(`[assistant] Groq answered HTTP 400 (${err?.error?.code ?? err?.error?.type ?? 'no code'})${err?.error?.code === 'tool_use_failed' ? ` - ${attempt === 1 ? 'asking again' : 'answering without tools'}` : ''}`)
    if (err?.error?.code !== 'tool_use_failed') throw new GroqError('UNAVAILABLE', 'The assistant could not answer right now. Try again in a moment.')
    const { tools: _t, tool_choice: _c, ...plain } = body as Record<string, unknown>
    res = await post(attempt === 1 ? { ...body, temperature: 0.4 } : plain)
  }
  // Tokens-per-minute limit (8,000 on this model): when Groq says the wait is short, wait and try once more instead of failing.
  if (res.status === 429) {
    const wait = Number(res.headers.get('retry-after'))
    if (wait > 0 && wait <= 12) { console.log(`[assistant:limit] waiting ${wait}s then trying again`); await new Promise((r) => setTimeout(r, wait * 1000 + 300)); res = await post(body) }
  }
  if (res.status === 429) {
    // Groq says which limit and how long: tokens per minute, requests per day... (headers only, no content)
    const h = (n: string) => res.headers.get(n) ?? '?'
    console.error(`[assistant:limit] HTTP 429 - retry in ${h('retry-after')}s | tokens/min left ${h('x-ratelimit-remaining-tokens')} of ${h('x-ratelimit-limit-tokens')} | requests left ${h('x-ratelimit-remaining-requests')} of ${h('x-ratelimit-limit-requests')} (resets ${h('x-ratelimit-reset-tokens')} / ${h('x-ratelimit-reset-requests')})`)
    throw new GroqError('RATE_LIMITED', 'The assistant is busy right now (usage limit reached). Try again in a minute.')
  }
  if (!res.ok) {
    // Log the status only; the body could echo request content.
    console.error(`[assistant] Groq answered HTTP ${res.status}`)
    throw new GroqError('UNAVAILABLE', 'The assistant could not answer right now. Try again in a moment.')
  }
  const json = (await res.json()) as { choices: { message: { content: string | null; tool_calls?: GroqToolCall[] } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } }
  console.log(`[assistant:tokens] ${label} prompt ${json.usage?.prompt_tokens ?? '?'} + answer ${json.usage?.completion_tokens ?? '?'} = ${json.usage?.total_tokens ?? '?'} (tokens/min left ${res.headers.get('x-ratelimit-remaining-tokens') ?? '?'} of ${res.headers.get('x-ratelimit-limit-tokens') ?? '?'})`)
  const m = json.choices[0].message
  // Some models print their reasoning inside <think> tags: never show that.
  const content = (m.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim()
  return { content, toolCalls: m.tool_calls ?? [], tokens: json.usage?.total_tokens ?? 0 }
}

const normLang = (l: string) => { const x = l.toLowerCase(); return x.startsWith('en') ? 'en' : x.startsWith('fr') ? 'fr' : x.startsWith('ar') ? 'ar' : x }
// A short Darija sentence: it nudges Whisper to write Moroccan speech in Arabic letters instead of guessing another language.
const DARIJA_PROMPT = 'مرحبا، وديني للفواتير. بغيت نشوف الزبناء والموردين والمخزون. شحال خاصني نخلص؟'

async function whisper(audio: Buffer, mime: string, opts: { model: string; language?: string; prompt?: string }) {
  const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') || mime.includes('aac') ? 'mp4' : mime.includes('wav') ? 'wav' : mime.includes('mpeg') ? 'mp3' : 'webm'
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(audio)], { type: mime }), `speech.${ext}`)
  form.append('model', opts.model)
  form.append('response_format', 'verbose_json')
  form.append('temperature', '0')
  if (opts.language) form.append('language', opts.language)
  if (opts.prompt) form.append('prompt', opts.prompt)
  let res: Response
  try {
    res = await fetch(`${env.GROQ_BASE_URL}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    throw new GroqError('UNAVAILABLE', 'The voice service could not be reached. Try again in a moment.')
  }
  if (res.status === 429) throw new GroqError('RATE_LIMITED', 'Voice is busy right now (usage limit reached). Try again in a minute.')
  if (!res.ok) {
    console.error(`[assistant] Groq transcription answered HTTP ${res.status}`)
    throw new GroqError('UNAVAILABLE', 'Could not understand the audio. Try again.')
  }
  const json = (await res.json()) as { text?: string; language?: string; segments?: { no_speech_prob?: number }[] }
  const text = (json.text ?? '').trim()
  // Whisper invents words ("Thank you.") on silence: when every segment is probably not speech, treat it as nothing said.
  const segs = json.segments ?? []
  const silent = segs.length > 0 && segs.every((s) => (s.no_speech_prob ?? 0) > 0.6)
  return { text: silent ? '' : text, language: json.language ?? opts.language ?? '' }
}

/**
 * Speech to text (Whisper on Groq). We speak English, French and Arabic (incl. Darija). The language is detected first; when Whisper
 * says it is something else (Darija is often heard as Icelandic, Urdu, Bengali...), the audio is heard again as Arabic with the
 * bigger model. `hint` is the language of the screen: with an Arabic screen we go straight to Arabic. Audio and text are never logged.
 */
export async function groqTranscribe(audio: Buffer, mime: string, hint?: 'en' | 'fr' | 'ar'): Promise<{ text: string; language: string }> {
  if (!env.GROQ_API_KEY) throw new GroqError('NOT_CONFIGURED', 'The assistant is not configured yet (no GROQ_API_KEY on the server).')
  const arabic = () => whisper(audio, mime, { model: env.GROQ_STT_MODEL_AR, language: 'ar', prompt: DARIJA_PROMPT })
  if (hint === 'ar') return arabic()
  const first = await whisper(audio, mime, { model: env.GROQ_STT_MODEL })
  if (!first.text) return first
  return ['en', 'fr', 'ar'].includes(normLang(first.language)) ? first : arabic()
}

// ---- Spoken voice (ElevenLabs, optional). The browser falls back to its own voices when this is off, out of credits, or failing.
export const speechConfigured = () => Boolean(env.ELEVENLABS_API_KEY)

export class SpeechError extends Error {
  constructor(public code: 'NOT_CONFIGURED' | 'QUOTA' | 'AUTH' | 'UNAVAILABLE', message: string) { super(message) }
}

/** Text -> mp3 (George, multilingual). The text is never logged. */
export async function elevenSpeak(text: string): Promise<Buffer> {
  if (!env.ELEVENLABS_API_KEY) throw new SpeechError('NOT_CONFIGURED', 'No ElevenLabs key on the server.')
  let res: Response
  try {
    res = await fetch(`${env.ELEVENLABS_BASE_URL}/v1/text-to-speech/${encodeURIComponent(env.ELEVENLABS_VOICE_ID)}?output_format=mp3_44100_64`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'xi-api-key': env.ELEVENLABS_API_KEY, Accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: env.ELEVENLABS_MODEL }),
      signal: AbortSignal.timeout(20_000),
    })
  } catch {
    throw new SpeechError('UNAVAILABLE', 'The voice service could not be reached.')
  }
  if (!res.ok) {
    console.error(`[assistant] ElevenLabs answered HTTP ${res.status}`)
    if (res.status === 401) throw new SpeechError('AUTH', 'The ElevenLabs key is not accepted.')
    if (res.status === 402 || res.status === 429) throw new SpeechError('QUOTA', 'Out of voice credits for now.')
    throw new SpeechError('UNAVAILABLE', 'The voice service could not answer.')
  }
  return Buffer.from(await res.arrayBuffer())
}
