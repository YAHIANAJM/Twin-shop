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

export async function groqChat(messages: GroqMessage[], tools: unknown[]): Promise<{ content: string; toolCalls: GroqToolCall[]; tokens: number }> {
  if (!env.GROQ_API_KEY) throw new GroqError('NOT_CONFIGURED', 'The assistant is not configured yet (no GROQ_API_KEY on the server).')
  const body = {
    model: env.GROQ_MODEL,
    messages,
    temperature: 0.2,
    max_tokens: 700,
    ...(tools.length ? { tools, tool_choice: 'auto' } : {}),
    ...(env.GROQ_MODEL.startsWith('openai/') ? { reasoning_effort: 'low' } : {}),
  }
  let res: Response
  try {
    res = await fetch(`${env.GROQ_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GROQ_API_KEY}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    throw new GroqError('UNAVAILABLE', 'The assistant could not be reached. Try again in a moment.')
  }
  if (res.status === 429) throw new GroqError('RATE_LIMITED', 'The assistant is busy right now (usage limit reached). Try again in a minute.')
  if (!res.ok) {
    // Log the status only; the body could echo request content.
    console.error(`[assistant] Groq answered HTTP ${res.status}`)
    throw new GroqError('UNAVAILABLE', 'The assistant could not answer right now. Try again in a moment.')
  }
  const json = (await res.json()) as { choices: { message: { content: string | null; tool_calls?: GroqToolCall[] } }[]; usage?: { total_tokens?: number } }
  const m = json.choices[0].message
  // Some models print their reasoning inside <think> tags: never show that.
  const content = (m.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim()
  return { content, toolCalls: m.tool_calls ?? [], tokens: json.usage?.total_tokens ?? 0 }
}

/** Speech to text (Whisper on Groq). The language is detected by the model, so English, French, Arabic... all work. Audio and text are never logged. */
export async function groqTranscribe(audio: Buffer, mime: string): Promise<{ text: string; language: string }> {
  if (!env.GROQ_API_KEY) throw new GroqError('NOT_CONFIGURED', 'The assistant is not configured yet (no GROQ_API_KEY on the server).')
  const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') || mime.includes('aac') ? 'mp4' : mime.includes('wav') ? 'wav' : mime.includes('mpeg') ? 'mp3' : 'webm'
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(audio)], { type: mime }), `speech.${ext}`)
  form.append('model', env.GROQ_STT_MODEL)
  form.append('response_format', 'verbose_json')
  form.append('temperature', '0')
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
  if (segs.length && segs.every((s) => (s.no_speech_prob ?? 0) > 0.6)) return { text: '', language: json.language ?? '' }
  return { text, language: json.language ?? '' }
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
