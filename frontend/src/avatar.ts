import { createAvatar } from '@dicebear/core'
import * as notionists from '@dicebear/notionists'
import * as shapes from '@dicebear/shapes'

// The picture is drawn on the device by the DiceBear library from the person's name, so nobody has to upload one and the same person always gets the same face.
const faces = new Map<string, string>()
export function avatarFor(seed: string) {
  let uri = faces.get(seed)
  if (!uri) { uri = createAvatar(notionists, { seed, backgroundColor: ['e8e8e8', 'e3e3e3', 'd9d9d9'], radius: 50 }).toDataUri(); faces.set(seed, uri) }
  return uri
}

/** The picture of a row: the uploaded image if there is one, else the drawn one from its seed (a face for clients / employees, a shop for suppliers). */
export const personPicture = (r: { avatarImage?: unknown; avatarSeed?: unknown; contact?: unknown; name?: unknown; id?: unknown }, kind: 'clients' | 'suppliers' | 'employees' | 'products' = 'clients') =>
  typeof r.avatarImage === 'string' && r.avatarImage ? r.avatarImage
  : kind === 'suppliers' ? supplierAvatar
  : kind === 'products' ? shapesFor(String(r.avatarSeed || r.name || r.id))
  : kind === 'clients' ? clientAvatar
  : avatarFor(String(r.avatarSeed || r.contact || r.name || r.id))

// Suppliers all share one picture: a grey shopping cart with blue wheels on a black circle.
export const supplierAvatar = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6d6d6"/><stop offset="1" stop-color="#7d7d7d"/></linearGradient></defs>' +
  '<circle cx="50" cy="50" r="50" fill="#000"/>' +
  '<path d="M30 33h42l-5 27H36z" fill="url(#g)"/>' +
  '<path d="M38.5 33l2.8 27M49 33v27M59.5 33l-2.8 27M32.5 44h37M34.5 52h33" stroke="#000" stroke-width="1.6" fill="none"/>' +
  '<path d="M22 27l8 6M72 33l5-9M36 60l2 9h33" stroke="#a9a9a9" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
  '<circle cx="77.5" cy="23.5" r="3" fill="#1f8fe5"/><circle cx="42" cy="76" r="3" fill="#1f8fe5"/><circle cx="66" cy="76" r="3" fill="#1f8fe5"/></svg>')}`

// Products: an abstract picture (shapes and colours in greys), general on purpose: not a thing, not food. A real photo replaces it when one is uploaded.
const abstracts = new Map<string, string>()
export function shapesFor(seed: string) {
  let uri = abstracts.get(seed)
  if (!uri) { uri = createAvatar(shapes, { seed, backgroundColor: ['f2f2f2'], shape1Color: ['2b2b2b', '6b6b6b', '9a9a9a'], shape2Color: ['b9b9b9', 'd0d0d0', '4a4a4a'], shape3Color: ['e3e3e3', '8a8a8a', '1a1a1a'], radius: 12 }).toDataUri(); abstracts.set(seed, uri) }
  return uri
}

// Clients all share one professional picture: a person in a charcoal suit, white shirt and tie, on the same soft grey circle.
export const clientAvatar = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><clipPath id="c"><circle cx="50" cy="50" r="50"/></clipPath></defs>' +
  '<g clip-path="url(#c)"><rect width="100" height="100" fill="#e3e3e3"/>' +
  '<path d="M8 104C8 84 24 74 40 71h20c16 3 32 13 32 33z" fill="#2b2b2b"/>' +
  '<path d="M41 70.5h18L50 95z" fill="#fff"/>' +
  '<path d="M41 70.5l9 11-12 1.5-4-8zM59 70.5l-9 11 12 1.5 4-8z" fill="#f2f2f2"/>' +
  '<path d="M34 75l16 20-10 9-8-26zM66 75L50 95l10 9 8-26z" fill="#3a3a3a"/>' +
  '<path d="M47 80.5h6l-1 4h-4zM47.8 84.5h4.4l2.3 12L50 101l-4.5-4.5z" fill="#5b3fd0"/>' +
  '<rect x="44" y="58" width="12" height="15" rx="4" fill="#d9a982"/>' +
  '<ellipse cx="35.5" cy="43" rx="2.8" ry="4.2" fill="#e5b890"/><ellipse cx="64.5" cy="43" rx="2.8" ry="4.2" fill="#e5b890"/>' +
  '<ellipse cx="50" cy="42" rx="14.5" ry="17" fill="#efc7a1"/>' +
  '<path d="M34.5 41C32 24 44 20 52 21c10 1 16 8 13.5 20-1.5-6-4-9-8-10-7 2-15 1-19 10z" fill="#2b2b2b"/>' +
  '<circle cx="44" cy="43.5" r="1.4" fill="#2b2b2b"/><circle cx="56" cy="43.5" r="1.4" fill="#2b2b2b"/>' +
  '<path d="M45.5 51c3 2.4 6 2.4 9 0" fill="none" stroke="#9a5f3d" stroke-width="1.4" stroke-linecap="round"/></g></svg>')}`
