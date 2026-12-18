import { createAvatar } from '@dicebear/core'
import * as notionists from '@dicebear/notionists'

// The picture is drawn on the device by the DiceBear library from the person's name, so nobody has to upload one and the same person always gets the same face.
const faces = new Map<string, string>()
export function avatarFor(seed: string) {
  let uri = faces.get(seed)
  if (!uri) { uri = createAvatar(notionists, { seed, backgroundColor: ['e8e8e8', 'e3e3e3', 'd9d9d9'], radius: 50 }).toDataUri(); faces.set(seed, uri) }
  return uri
}
