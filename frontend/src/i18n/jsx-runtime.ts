// Drop-in replacement for react/jsx-runtime (see jsxImportSource in vite.config.ts): every string that a component
// displays goes through the dictionary for the chosen language before React renders it. English is left untouched.
import { Fragment, jsx as reactJsx, jsxs as reactJsxs } from 'react/jsx-runtime'
import { translateProps } from './wrap'

export { Fragment }
export type { JSX } from 'react/jsx-runtime'
export const jsx: typeof reactJsx = (type, props, key) => reactJsx(type, translateProps(type, props as Record<string, unknown>) as never, key)
export const jsxs: typeof reactJsxs = (type, props, key) => reactJsxs(type, translateProps(type, props as Record<string, unknown>) as never, key)
