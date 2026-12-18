import { ApiError, apiRaw } from '../auth/AuthContext'
import { getLang } from '../i18n/translate'

// Voice for the assistant. Hearing: the browser records ONE sentence (it stops by itself when you stop talking) and the server turns it into text
// (Whisper, any language). Speaking: the browser's own voices (free, works offline, picks the voice of the answer's language).
// The microphone only works on https:// or localhost.

export const canListen = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

const MIMES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
const MAX_MS = 30_000 // one question never lasts longer than this
const NO_SPEECH_MS = 8_000 // nobody started talking: stop listening
const SILENCE_MS = 1_250 // this long a pause after talking = the sentence is over
const MIN_SPEECH_MS = 250 // shorter than this is a click or a cough

export class MicDenied extends Error {}

/** Records until the person stops talking. Returns null when nothing was said (or it was cancelled with the signal). */
export async function listen(signal: AbortSignal, onLevel?: (level: number) => void, handle?: { stop?: () => void }): Promise<Blob | null> {
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
  } catch (err) {
    const name = (err as DOMException).name
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new MicDenied('Microphone blocked. Allow it in the browser (lock icon next to the address) and try again.')
    throw new MicDenied('No microphone found.')
  }
  if (signal.aborted) { stream.getTracks().forEach((t) => t.stop()); return null }

  const mime = MIMES.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }

  const ctx = new AudioContext()
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024
  ctx.createMediaStreamSource(stream).connect(analyser)
  const buf = new Float32Array(analyser.fftSize)

  return new Promise<Blob | null>((resolve) => {
    const t0 = performance.now()
    let floor = 0, calib = 0, calibN = 0 // background noise measured in the first 400 ms
    let speechStart = 0, lastLoud = 0
    let finished = false

    const finish = (keep: boolean) => {
      if (finished) return
      finished = true
      clearInterval(timer)
      signal.removeEventListener('abort', onAbort)
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        void ctx.close().catch(() => undefined)
        resolve(keep && chunks.length ? new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }) : null)
      }
      if (rec.state !== 'inactive') rec.stop(); else rec.onstop?.(new Event('stop'))
      onLevel?.(0)
    }
    const onAbort = () => finish(false)
    // "I am done" pressed by hand: send what was recorded (unless it is only a blink long).
    if (handle) handle.stop = () => finish(performance.now() - t0 > 700)
    signal.addEventListener('abort', onAbort)

    const timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(buf)
      let sum = 0
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
      const rms = Math.sqrt(sum / buf.length)
      const now = performance.now()
      onLevel?.(Math.min(1, rms * 12))

      if (now - t0 < 400) { calib += rms; calibN++; floor = calib / calibN; return }
      const loud = rms > Math.max(0.008, floor * 2.5)
      if (loud) {
        if (!speechStart) speechStart = now
        lastLoud = now
      }
      if (speechStart && now - lastLoud > SILENCE_MS) finish(lastLoud - speechStart >= MIN_SPEECH_MS)
      else if (!speechStart && now - t0 > NO_SPEECH_MS) finish(false)
      else if (now - t0 > MAX_MS) finish(!!speechStart)
    }, 50)

    rec.start(250)
  })
}

/** Audio -> text (any language) through our server. Returns '' when nothing understandable was said. */
export async function transcribe(blob: Blob): Promise<string> {
  const res = await apiRaw(`/api/assistant/transcribe?lang=${getLang()}`, { method: 'POST', body: blob, headers: { 'Content-Type': blob.type || 'audio/webm' } })
  const out = (await res.json()) as { text?: string }
  return (out.text ?? '').trim()
}

// ---------------------------------------------------------------------------------------------------------------------

let voices: SpeechSynthesisVoice[] = []
const loadVoices = () => { voices = window.speechSynthesis.getVoices() }
if (canSpeak()) { loadVoices(); window.speechSynthesis.addEventListener('voiceschanged', loadVoices) }

/** Best installed voice for a language: "Natural"/"Online" voices sound the most human. */
function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const own = voices.filter((v) => v.lang.toLowerCase().startsWith(lang))
  return own.find((v) => /natural/i.test(v.name)) ?? own.find((v) => /online|google/i.test(v.name)) ?? own.find((v) => v.default) ?? own[0]
}

const BCP: Record<string, string> = { en: 'en-US', fr: 'fr-FR', ar: 'ar-SA' }

// Two voices: George from ElevenLabs (through our server, the key never reaches the browser) and the browser's own voices.
// George is tried first when the server has a key; if it is out of credits or fails, the browser voice speaks and George is retried later.
let serverDownUntil = 0
let stopCurrent: (() => void) | null = null

function speakInBrowser(text: string, lang: string): Promise<void> {
  const synth = window.speechSynthesis
  synth.cancel()
  if (!voices.length) loadVoices()
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = BCP[lang] ?? lang
    const v = pickVoice(lang)
    if (v) u.voice = v
    u.rate = 1.02
    const done = () => { clearInterval(keepAlive); stopCurrent = null; resolve() }
    u.onend = done; u.onerror = done
    // Chrome silently stops long speech after ~15 s: a tiny pause/resume keeps it going.
    const keepAlive = window.setInterval(() => { if (synth.speaking) { synth.pause(); synth.resume() } }, 10_000)
    stopCurrent = () => { synth.cancel(); done() }
    synth.speak(u)
  })
}

/** George (ElevenLabs). Resolves true when it played (or was stopped), false when it could not be used. */
async function speakWithServer(text: string): Promise<boolean> {
  const ctl = new AbortController()
  let audio: HTMLAudioElement | null = null
  let stopped = false
  stopCurrent = () => { stopped = true; ctl.abort(); audio?.pause() }
  try {
    const res = await apiRaw('/api/assistant/speak', { method: 'POST', body: JSON.stringify({ text }), signal: ctl.signal })
    const url = URL.createObjectURL(await res.blob())
    audio = new Audio(url)
    await new Promise<void>((resolve, reject) => {
      audio!.onended = () => resolve()
      audio!.onpause = () => { if (stopped) resolve() }
      audio!.onerror = () => reject(new Error('audio'))
      audio!.play().catch(reject)
    })
    URL.revokeObjectURL(url)
    return true
  } catch (err) {
    if (stopped) return true
    // out of credits / bad key: do not ask again for a while; a hiccup: try again soon
    const status = err instanceof ApiError ? err.status : 0
    serverDownUntil = Date.now() + (status === 429 || status === 401 || status === 503 ? 600_000 : 60_000)
    return false
  } finally {
    stopCurrent = null
  }
}

/** Reads text aloud in the given language (en / fr / ar). Resolves when it ends or is stopped. `server` = the server has a spoken voice. */
export async function speak(text: string, lang: string, server = false): Promise<void> {
  if (!text.trim()) return
  if (server && Date.now() > serverDownUntil && (await speakWithServer(text))) return
  if (canSpeak()) await speakInBrowser(text, lang)
}

export const stopSpeaking = () => { stopCurrent?.(); if (canSpeak()) window.speechSynthesis.cancel() }

// ---------------------------------------------------------------------------------------------------------------------
// "Okay, that's enough": a short sentence that ends the talking, understood here (no need to ask the model).

const strip = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064B-\u065F\u0670]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[.,!?؟،'’"]/g, ' ').replace(/\s+/g, ' ').trim()
const HANG_UP = [
  /\b(that s|thats|that is|ok|okay|alright|all right) (enough|all|it|everything)\b/, /\bthat s (it|all|enough)\b/, /\bfor today\b/, /\b(enough for now|that will be all|stop listening|hang up|i m done|i am done|we re done|we are done|see you|talk to you later|goodbye|bye|good night)\b/,
  /^(enough|stop|done|finished|cancel|thanks|thank you)$/,
  /\b(ca suffit|c est bon|c est tout|c est fini|ca sera tout|ca va aller|au revoir|arrete|arrete toi|on arrete|assez|a plus|a demain|bonne nuit|pour aujourd hui|merci c est tout)\b/, /^(stop|merci)$/,
  /(كفي|يكفي|كفاية|توقف|وقف|خلاص|مع السلامه|بالسلامه|الي اللقاء|تصبح علي خير)/,
]

export function isHangUp(text: string): boolean {
  const t = strip(text)
  if (!t || t.split(' ').length > 8) return false
  return HANG_UP.some((r) => r.test(t)) || t === 'بس'
}

/** A tiny goodbye in the language the person used. */
export function byeLine(text: string): { text: string; lang: string } {
  if (/[\u0600-\u06FF]/.test(text)) return { text: 'حاضر، أنا هنا إذا احتجتني.', lang: 'ar' }
  if (/\b(ca|c est|au revoir|arrete|assez|merci)\b/.test(strip(text))) return { text: "D'accord, je reste là si tu as besoin.", lang: 'fr' }
  return { text: "Okay, I'm here if you need me.", lang: 'en' }
}
