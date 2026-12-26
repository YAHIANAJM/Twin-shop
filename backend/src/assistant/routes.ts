import express, { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { authenticateToken } from '../auth/middleware'
import { readLimit, writeLimit } from '../people/parties'
import { activeSession, endSession, runChat, sessionItems, type ChatEvent } from './chat'
import { GroqError, SpeechError, elevenSpeak, groqConfigured, groqTranscribe, speechConfigured } from './groq'

export const assistantRouter = Router()
assistantRouter.use(authenticateToken)

const fail = (res: import('express').Response, status: number, code: string, message: string) => res.status(status).json({ error: { code, message } })

// Protects the free Groq quota: a person cannot send more than 12 questions a minute.
const limiter = rateLimit({
  windowMs: 60_000,
  limit: 12,
  keyGenerator: (req) => req.user?.sub ?? 'anon',
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => fail(res, 429, 'RATE_LIMITED', 'Slow down a little: too many questions in a minute.'),
})

/** One question at a time per user, so the saved history never interleaves. */
const busy = new Set<string>()

// The current chat (if any) so the window can show it when it opens.
assistantRouter.get('/session', readLimit(), async (req, res) => {
  try {
    const s = await activeSession(req.user!.sub)
    res.json({ configured: groqConfigured(), tts: speechConfigured(), session: s, items: s ? await sessionItems(s.id, { user: req.user! }) : [] })
  } catch (err) {
    console.error('[assistant] session load failed:', (err as Error).message)
    fail(res, 500, 'SERVER_ERROR', 'Could not load the chat')
  }
})

// "New chat": forget the current conversation now.
assistantRouter.post('/new', writeLimit(), async (req, res) => {
  await endSession(req.user!.sub)
  res.json({ ok: true })
})

// Ask a question. The answer arrives as a stream of events (Server-Sent Events): tool_start, tool_end, action, message / error.
assistantRouter.post('/chat', limiter, async (req, res) => {
  const user = req.user!
  const text = typeof req.body?.message === 'string' ? req.body.message.trim() : ''
  if (!text) return fail(res, 400, 'VALIDATION', 'Write a message first')
  if (text.length > 1000) return fail(res, 400, 'VALIDATION', 'Message too long (1000 characters max)')
  if (!groqConfigured()) return fail(res, 503, 'NOT_CONFIGURED', 'The assistant is not configured yet (the server has no GROQ_API_KEY).')
  if (busy.has(user.sub)) return fail(res, 409, 'BUSY', 'Still answering your previous question')

  busy.add(user.sub)
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
  let open = true
  res.on('close', () => { open = false })
  const emit = (e: ChatEvent) => { if (open) res.write(`data: ${JSON.stringify(e)}\n\n`) }
  try {
    await runChat(user, text, emit, () => open, req.body?.voice === true)
  } catch (err) {
    console.error(`[assistant] ${user.code} chat failed:`, (err as Error).message)
    emit({ type: 'error', code: 'SERVER_ERROR', message: 'Something went wrong on the server. Try again.' })
  } finally {
    busy.delete(user.sub)
    if (open) res.end()
  }
})

// Voice input: the browser sends one recorded sentence, Groq's Whisper turns it into text (any language), the text then goes to /chat like a typed message.
const voiceLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  keyGenerator: (req) => req.user?.sub ?? 'anon',
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => fail(res, 429, 'RATE_LIMITED', 'Slow down a little: too much speaking in a minute.'),
})
const audioBody = express.raw({ type: ['audio/*', 'video/webm', 'application/octet-stream'], limit: '6mb' })

assistantRouter.post('/transcribe', voiceLimiter, audioBody, async (req, res) => {
  const audio = req.body as Buffer
  if (!Buffer.isBuffer(audio) || audio.length < 1000) return fail(res, 400, 'VALIDATION', 'No audio received')
  if (!groqConfigured()) return fail(res, 503, 'NOT_CONFIGURED', 'The assistant is not configured yet (the server has no GROQ_API_KEY).')
  const t0 = Date.now()
  try {
    const mime = (req.headers['content-type'] ?? 'audio/webm').split(';')[0]
    const h = String(req.query.lang ?? '')
    const out = await groqTranscribe(audio, mime, h === 'en' || h === 'fr' || h === 'ar' ? h : undefined)
    console.log(`[assistant] ${req.user!.code} voice ${audio.length} bytes, language ${out.language || '?'}, ${out.text ? 'heard' : 'nothing heard'} (${Date.now() - t0} ms)`) // never the audio or the words
    res.json(out)
  } catch (err) {
    const e = err as GroqError
    fail(res, e.code === 'RATE_LIMITED' ? 429 : 502, e.code ?? 'UNAVAILABLE', e.message)
  }
})

// Spoken answer: short text in, mp3 out (George from ElevenLabs). 503 NOT_CONFIGURED / 429 QUOTA tell the browser to use its own voice instead.
const speakLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  keyGenerator: (req) => req.user?.sub ?? 'anon',
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => fail(res, 429, 'RATE_LIMITED', 'Slow down a little.'),
})

assistantRouter.post('/speak', speakLimiter, async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  if (!text) return fail(res, 400, 'VALIDATION', 'Nothing to say')
  if (text.length > 400) return fail(res, 400, 'VALIDATION', 'Too long to speak (400 characters max)')
  if (!speechConfigured()) return fail(res, 503, 'NOT_CONFIGURED', 'No spoken voice is set up on the server.')
  const t0 = Date.now()
  try {
    const mp3 = await elevenSpeak(text)
    console.log(`[assistant] ${req.user!.code} voice-out ${text.length} chars -> ${mp3.length} bytes (${Date.now() - t0} ms)`)
    res.setHeader('Content-Type', 'audio/mpeg')
    res.setHeader('Cache-Control', 'no-store')
    res.send(mp3)
  } catch (err) {
    const e = err as SpeechError
    fail(res, e.code === 'QUOTA' ? 429 : e.code === 'AUTH' ? 401 : 502, e.code === 'AUTH' ? 'VOICE_AUTH' : e.code ?? 'UNAVAILABLE', e.message)
  }
})
