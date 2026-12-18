// Development twin of jsx-runtime.ts (Vite uses the dev runtime while running `npm run dev`).
import { Fragment, jsxDEV as reactJsxDEV } from 'react/jsx-dev-runtime'
import { translateProps } from './wrap'

export { Fragment }
export type { JSX } from 'react/jsx-dev-runtime'
export const jsxDEV: typeof reactJsxDEV = (type, props, key, isStatic, source, self) =>
  reactJsxDEV(type, translateProps(type, props as Record<string, unknown>) as never, key, isStatic, source, self)
