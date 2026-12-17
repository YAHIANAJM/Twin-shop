// Small helpers shared by every tool. Nothing here talks to the model.

/** Escapes % and _ so user text is matched literally by ILIKE. */
export const like = (text: string) => `%${text.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`

/** Never return huge lists to the model: it costs tokens and it cannot read them anyway. */
export const MAX_ROWS = 20

export const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** yyyy-mm-dd, validated. Accepts "today" / "yesterday" because that is how people ask. */
export function parseDate(v: unknown): string {
  const s = str(v).toLowerCase()
  const d = new Date()
  if (!s || s === 'today') return d.toISOString().slice(0, 10)
  if (s === 'yesterday') {
    d.setDate(d.getDate() - 1)
    return d.toISOString().slice(0, 10)
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) throw new Error('date must be today, yesterday or YYYY-MM-DD')
  return s
}

/**
 * Wraps a list so the model knows when several things matched. Tools return ALL matches (up to MAX_ROWS)
 * and `ask` tells the model what to ask the user to tell them apart; it never guesses.
 */
export function matches<T>(rows: T[], askWhenMany: string) {
  return {
    count: rows.length,
    results: rows.slice(0, MAX_ROWS),
    ...(rows.length > MAX_ROWS ? { truncated: true, note: `Only the first ${MAX_ROWS} are shown, ask the user to be more specific.` } : {}),
    ...(rows.length > 1 && askWhenMany ? { ambiguous: true, ask: askWhenMany } : {}),
    ...(rows.length === 0 ? { note: 'Nothing found. Say so; do not invent anything.' } : {}),
  }
}
