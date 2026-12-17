# Twin Shop

A garment-business ERP (clients, suppliers, products and stock, invoices, payments, expenses, employees and attendance) with a built-in voice and chat assistant.

- `frontend/` React 19 + TypeScript + Vite + Tailwind v4
- `backend/` Node + TypeScript + Express, Postgres (Supabase), JWT auth (RS256 access token + rotating refresh cookie)
- `Figma-ui/` the original Figma Make export the UI came from (reference only)

## Run it locally

```bash
# backend
cd backend
cp .env.example .env     # fill in DATABASE_URL, run `npm run keys:generate` for the token keys, optional GROQ_API_KEY / ELEVENLABS_API_KEY
npm install
npm run db:migrate && npm run db:seed
npm run dev              # http://localhost:4000

# frontend (second terminal)
cd frontend
cp .env.example .env
npm install
npm run dev              # http://localhost:5173
```

Secrets (`.env`, the first Director password file) are git-ignored and never committed. The assistant is documented in `backend/src/assistant/README.md`.
