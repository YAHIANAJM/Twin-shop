import { useEffect, useState } from 'react'
import { api } from './auth/AuthContext'

/** The saved photos of the products on screen. The product lists come without photos (they are heavy), so the ones shown are fetched here, once each. */
export function useProductPictures(ids: string[]): Record<string, string> {
  const [pics, setPics] = useState<Record<string, string>>({})
  const need = [...new Set(ids.map(String))].filter((id) => !(id in pics)).slice(0, 60).join(',')
  useEffect(() => {
    if (!need) return
    let live = true
    api<{ items: { id: string; avatarImage: string }[] }>(`/api/products/pictures?ids=${encodeURIComponent(need)}`)
      .then((r) => { if (live) setPics((p) => ({ ...p, ...Object.fromEntries(need.split(',').map((id) => [id, ''])), ...Object.fromEntries(r.items.map((i) => [i.id, i.avatarImage])) })) })
      .catch(() => undefined)
    return () => { live = false }
  }, [need])
  return pics
}
