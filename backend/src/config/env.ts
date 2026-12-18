import 'dotenv/config'
import { z } from 'zod'

// .env keeps a PEM on one line with literal "\n" - turn it back into a real multi-line PEM.
const pem = (label: string) =>
  z
    .string()
    .min(1)
    .transform((v) => v.replace(/\\n/g, '\n').trim())
    .refine((v) => v.includes('-----BEGIN') && v.includes('-----END'), `${label} is not a PEM key`)

// An empty value in .env (SMTP_HOST=) counts as "not set".
const opt = () => z.string().optional().transform((v) => (v?.trim() ? v.trim() : undefined))

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().url().startsWith('postgres'),

  // Auth (run `npm run keys:generate` once to create these)
  PRIVATE_KEY: pem('PRIVATE_KEY'),
  PUBLIC_KEY: pem('PUBLIC_KEY'),
  REFRESH_TOKEN_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().min(1).default('twin-shop'),
  ACCESS_TOKEN_MINUTES: z.coerce.number().int().positive().default(15),
  // Idle timeout: the refresh token slides (each renewal gives a new one), so this is "minutes without using the app".
  REFRESH_TOKEN_MINUTES: z.coerce.number().int().positive().default(30),
  // Email (SMTP) for invitations. Optional: when not set, the Director gets the invite link to send by hand.
  SMTP_HOST: opt(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'), // true for port 465, false for 587 (STARTTLS)
  SMTP_USER: opt(),
  SMTP_PASS: opt(),
  MAIL_FROM: opt(), // e.g. Twin Shop <no-reply@yourdomain.com>
  APP_URL: z.string().url().optional(), // public address of the web app, used in invite links (defaults to CORS_ORIGIN)
  INVITE_DAYS: z.coerce.number().int().positive().default(7),
  REFRESH_GRACE_SECONDS: z.coerce.number().int().min(0).default(10), // concurrent refresh with the same token (2 tabs)
  // Assistant (Groq). Without a key the chat answers "not configured" and nothing else breaks.
  GROQ_API_KEY: opt(),
  GROQ_BASE_URL: z.string().url().default('https://api.groq.com/openai/v1'), // only changed in tests (a fake model server)
  GROQ_MODEL: z.string().default('qwen/qwen3.8-27b'),
  GROQ_STT_MODEL: z.string().default('whisper-large-v3-turbo'), // speech to text (voice input)
  GROQ_STT_MODEL_AR: z.string().default('whisper-large-v3'), // used when the first listen did not sound like English / French / Arabic (Darija is often mistaken for another language)
  ELEVENLABS_API_KEY: opt(), // optional: the assistant's spoken voice (without it the browser's own voices are used)
  ELEVENLABS_VOICE_ID: z.string().default('JBFqnCBsd6RMkjVDRZzb'), // George
  ELEVENLABS_MODEL: z.string().default('eleven_flash_v2_5'), // cheapest, multilingual (English, French, Arabic...)
  ELEVENLABS_BASE_URL: z.string().url().default('https://api.elevenlabs.io'), // only changed in tests
  ASSISTANT_SESSION_HOURS: z.coerce.number().positive().default(24), // a chat is forgotten this long after its first message
  ASSISTANT_DEBUG_CONTEXT: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'), // dev only: also list every message sent to the model (role, size, first words). Never turn on in production.
  ASSISTANT_HISTORY_MESSAGES: z.coerce.number().int().min(2).default(14), // how many recent messages are sent to the model
})

const parsed = schema.safeParse(process.env)
if (!parsed.success) {
  // Print only the names of the bad variables - never their values.
  const names = Object.keys(parsed.error.flatten().fieldErrors).join(', ')
  console.error(`Invalid environment configuration: ${names}`)
  if (/PRIVATE_KEY|PUBLIC_KEY|REFRESH_TOKEN_SECRET/.test(names)) console.error('Hint: run "npm run keys:generate" once.')
  process.exit(1)
}

export const env = parsed.data
