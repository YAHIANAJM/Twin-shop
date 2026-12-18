import { getLang, tr } from './translate'

// Props that only DISPLAY text. Never anything an element is identified by (value, name, id, key, type, href...).
const TEXT_PROPS = ['placeholder', 'aria-label', 'title', 'alt', 'label', 'description'] as const
const SKIP_CHILDREN = new Set(['code', 'script', 'style', 'pre', 'textarea'])

function translateChildren(children: unknown): unknown {
  if (typeof children === 'string') return tr(children)
  if (Array.isArray(children)) {
    let changed = false
    const next = children.map((c) => { if (typeof c === 'string') { const t = tr(c); if (t !== c) changed = true; return t } return c })
    return changed ? next : children
  }
  return children
}

/** Returns props with every displayed string translated. English: untouched (fast path). */
export function translateProps(type: unknown, props: Record<string, unknown>): Record<string, unknown> {
  if (getLang() === 'en' || !props) return props
  const isDom = typeof type === 'string'
  let out: Record<string, unknown> | null = null
  const set = (k: string, v: unknown) => { out ??= { ...props }; out[k] = v }
  if (!(isDom && SKIP_CHILDREN.has(type as string)) && 'children' in props) {
    const t = translateChildren(props.children)
    if (t !== props.children) set('children', t)
  }
  for (const k of TEXT_PROPS) {
    const v = props[k]
    if (typeof v !== 'string') continue
    const t = tr(v)
    if (t !== v) set(k, t)
  }
  return out ?? props
}
