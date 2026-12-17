# Assistant

The in-app chatbot. This folder is everything about it, so you can open it and see what is going on.

```
assistant/
  README.md            this file
  types.ts             Tool / ToolContext / ToolResult shapes
  access.ts            which pages (= which tools) a user may use. Director: all. Assistant: role_page_access
  knowledge/
    app-guide.ts       sidebar sections + pages, one line each (the model reads it only through get_app_guide)
    capabilities.ts    text of the abilities card: title, description and "Dive deeper" message per area
    identity.ts        name + rules, the only text always sent to the model
  tools/
    index.ts           THE LIST of all tools + runTool() (permission check, logging, error handling)
    _shared/helpers.ts search helpers, ambiguity wrapper (matches), date parsing
    clients/           search_clients       clients, their products, open orders
    products/          search_products      product stock, price, stage, recipe
    materials/         search_materials     raw material stock, low stock
    employees/         search_employees     staff directory (no pay data)
    attendance/        get_attendance       who came on a day
    shipments/         get_shipments        deliveries of a day / status / client
    suppliers/         search_suppliers     suppliers + the materials they supply
    invoices/          get_invoices         paid / partial / unpaid / overdue (computed from payments)
    payments/          get_payments         money in / out over the last N days
    expenses/          get_expenses         costs by category over the last N days
    summary/           get_business_summary dashboard totals, what is owed to / by us
    app/               show_capabilities    draws the abilities card ("what can you do?")
                       get_app_guide        sidebar list (only what the user can open)
                       open_page            asks the browser to navigate
```

## How a question flows (not all built yet, see "Status")

1. User sends a message. Backend knows who they are from the access token (`ctx.user`).
2. The model gets a tiny prompt (name, user name + role, rules) and the list of tools this user may use.
3. Greeting: it just answers. A data question: it calls a tool, reads the result, answers.
4. `runTool()` checks permission again, runs the query (read-only), logs `[assistant] USR-002 clients/search_clients {...} -> 2 (35 ms)`.
5. If a tool returns `action: navigate`, the browser opens that page after the answer.

## Rules every tool follows

- Read-only (open_page only asks the browser to move).
- Return all matches; if more than one, `ambiguous: true` + `ask` tells the model what to ask (last name for employees, product name or number for clients). The model never guesses.
- Small results (max 20 rows), no secrets, no pay data, no password hashes.
- Listed in `tools/index.ts`, grouped by category folder.

## Add a tool

1. New file in the right `tools/<category>/` folder (copy a small one such as `search-materials.ts`).
2. Import it and add it to `ALL_TOOLS` in `tools/index.ts`.
3. Give it `requiresPage` (the sidebar page whose permission protects that data).

## Chat endpoint (built)

- `chat.ts` the loop (max 5 model calls per question), `groq.ts` the Groq client, `routes.ts` the HTTP side:
  - `GET /api/assistant/session` current chat (rebuilt from the DB), `POST /api/assistant/chat` ask (answer streams as events: tool_start, tool_end, action, message, error), `POST /api/assistant/new` New chat.
- Memory = tables assistant_sessions / assistant_messages (migration 006). A chat is forgotten 24 h after its FIRST message; the last 14 messages are sent to the model; expired chats are deleted hourly.
- Needs GROQ_API_KEY in backend/.env (without it the chat says "not configured"). Model: GROQ_MODEL.
- Frontend: frontend/src/assistant/ (Pip, ChatPanel with the orange/green/red tool steps, useAssistantChat).

## Status

Built: tools, permissions, registry, logging, chat endpoint, 24 h memory, chat window.
Not done yet: a real-model injection test, and the UI pages still keep their data in the browser, not in the database, so the tools return nothing until those pages are connected to the DB.

## Voice and language

- **Hearing:** the browser records one sentence (stops by itself after a pause) and sends it to `POST /api/assistant/transcribe`; Groq Whisper (`GROQ_STT_MODEL`, default `whisper-large-v3-turbo`) returns the text and detects the language. Audio and words are never logged, only size/language/time. Limit 20/min/user, 6 MB.
- **Speaking:** done in the browser (`speechSynthesis`, free, voice picked from the answer's language). `/chat` accepts `voice: true`; the `message` event then carries `spoken` (the short part to read) and `lang` (en/fr/ar).
- **Language:** the model answers in the language of the latest message; fixed lines (open page, what can you do) come from `speech.ts` in en/fr/ar.
- **Style:** `ADDRESS` in `knowledge/identity.ts` ("sir"; set `''` to switch off). Voice answers = `<say>` headline + details for the chat box; "what can you do" says only the area titles and points to the chat box.
- No extra model call is made for "open page" or "what can you do" (saves tokens).

## Spoken voice (ElevenLabs, optional)
- `POST /api/assistant/speak {text}` -> mp3 of George (`ELEVENLABS_VOICE_ID`, model `eleven_flash_v2_5`, multilingual). Needs `ELEVENLABS_API_KEY` in `backend/.env` (restart the backend: `.env` is read at start). Text max 400 chars, 30/min/user, never logged.
- `GET /session` returns `tts: true/false`. The browser tries George first; on no key / out of credits (429) / error it uses its own voice and retries George after 10 min (1 min for a hiccup).
