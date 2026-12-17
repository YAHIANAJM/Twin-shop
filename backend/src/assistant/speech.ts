// Small helpers for the VOICE side of the assistant: which language a text is in, the <say> part of an answer
// (what is read aloud) versus the rest (what the chat box shows), and the short acknowledgements.

export type Lang = 'en' | 'fr' | 'ar'

/** en / fr / ar from the text itself (the user's languages). Good enough to pick a voice and an acknowledgement. */
export function detectLang(text: string): Lang {
  if (/[\u0600-\u06FF]/.test(text)) return 'ar'
  if (/[àâçéèêëîïôûùüÿœ]/i.test(text) || /\b(le|la|les|des|une?|je|tu|nous|vous|est|et|pour|avec|merci|oui|bonjour|salut|ouvre|ouvrir|montre|emm[eè]ne|va|combien|quels?|quelles?|aujourd'hui)\b/i.test(text)) return 'fr'
  return 'en'
}

/** "<say>spoken part</say> details for the chat" -> both parts. Without tags everything is "rest". */
export function splitSay(content: string): { say: string; rest: string } {
  const m = /<say>([\s\S]*?)<\/say>/i.exec(content)
  if (!m) return { say: '', rest: content.replace(/<\/?say>/gi, '').trim() }
  return { say: m[1].trim(), rest: (content.slice(0, m.index) + content.slice(m.index + m[0].length)).trim() }
}

/** Text that sounds right when read aloud: no markdown, no emojis, no ids in brackets. */
export function plainSpeech(text: string): string {
  return text
    .replace(/<\/?say>/gi, '')
    .replace(/[*_`#>]+/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** The first sentence or two, for when the model did not write a <say> part. */
export function firstSentences(text: string, max = 200): string {
  const parts = text.match(/[^.!?؟]+[.!?؟]?/g) ?? [text]
  let out = ''
  for (const p of parts) { if ((out + p).length > max && out) break; out += p }
  return out.trim().slice(0, max + 40)
}

/** Used when the model gave no acknowledgement for a page it opened: same language as the user. */
export function acknowledgement(lang: Lang, page: string, address = 'sir'): string {
  if (lang === 'ar') return `حاضر، أفتح ${page}.`
  if (lang === 'fr') return `Oui${address ? ' monsieur' : ''}, j'ouvre ${page}.`
  return `Yes${address ? ' ' + address : ''}, opening ${page}.`
}

/** "What can you do?": the card is in the chat box; aloud only the area TITLES are said, then a pointer to the card. */
export function capabilitiesLines(lang: Lang, titles: string[]): { text: string; spoken: string } {
  const list = titles.join(', ')
  if (lang === 'ar') return { text: 'هذه هي المجالات التي أستطيع مساعدتك فيها، والتفاصيل في بطاقة المحادثة.', spoken: `أستطيع مساعدتك في: ${list}. التفاصيل في صندوق المحادثة.` }
  if (lang === 'fr') return { text: 'Voici les domaines où je peux vous aider. Les détails sont dans la fenêtre de discussion.', spoken: `Je peux vous aider pour : ${list}. Les détails sont dans la fenêtre de discussion.` }
  return { text: 'Here are the areas I can help with. The details are in the chat box.', spoken: `I can help with: ${list}. You will find the details in the chat box.` }
}

/** What it says while it takes you to a page (a few variants so it is not always the same sentence). */
export function navLine(lang: Lang, page: string, address = 'sir'): string {
  const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]
  const sir = address ? ` ${address}` : ''
  if (lang === 'ar') return pick([`حاضر، آخذك إلى ${page}.`, `أكيد، ${page} قادمة.`, `على الفور، سأفتح ${page}.`])
  if (lang === 'fr') return pick([`Oui${address ? ' monsieur' : ''}, je vous emmène vers ${page}.`, `Tout de suite, j'ouvre ${page}.`, `Avec plaisir, direction ${page}.`])
  return pick([`Yes${sir}, taking you to ${page}.`, `On it${sir}. Let me show you ${page}.`, `Right away${sir}, heading to ${page}.`])
}
