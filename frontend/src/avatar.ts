import { createAvatar } from '@dicebear/core'
import * as notionists from '@dicebear/notionists'
import * as shapes from '@dicebear/shapes'
import { SHOP_ICONS } from './shopIcons'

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
  : kind === 'suppliers' ? shopFor(String(r.avatarSeed || r.name || r.id))
  : kind === 'products' ? shapesFor(String(r.avatarSeed || r.name || r.id))
  : avatarFor(String(r.avatarSeed || r.contact || r.name || r.id))

// Suppliers get a shop / company picture instead of a face: one of the bundled Fluent Emoji on a soft grey circle, chosen from the seed.
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
const shops = new Map<string, string>()
export function shopFor(seed: string) {
  let uri = shops.get(seed)
  if (!uri) {
    const body = SHOP_ICONS[hash(seed) % SHOP_ICONS.length]
    const bg = ['#e8e8e8', '#e3e3e3', '#d9d9d9'][(hash(seed) >> 5) % 3]
    uri = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="${bg}"/><svg x="21" y="21" width="58" height="58" viewBox="0 0 32 32">${body}</svg></svg>`)}`
    shops.set(seed, uri)
  }
  return uri
}

// Products: an abstract picture (shapes and colours in greys), general on purpose: not a thing, not food. A real photo replaces it when one is uploaded.
const abstracts = new Map<string, string>()
export function shapesFor(seed: string) {
  let uri = abstracts.get(seed)
  if (!uri) { uri = createAvatar(shapes, { seed, backgroundColor: ['f2f2f2'], shape1Color: ['2b2b2b', '6b6b6b', '9a9a9a'], shape2Color: ['b9b9b9', 'd0d0d0', '4a4a4a'], shape3Color: ['e3e3e3', '8a8a8a', '1a1a1a'], radius: 12 }).toDataUri(); abstracts.set(seed, uri) }
  return uri
}
