import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig(({ mode }) => {
  // frontend/.env: API_URL is where the backend runs. The browser always calls the relative path /api/...
  // and Vite forwards it there, so the refresh cookie stays same-origin (no CORS needed in development).
  const env = loadEnv(mode, process.cwd(), '')
  const apiUrl = env.API_URL || 'http://localhost:4000'
  return {
    // jsxImportSource: every text a component displays goes through the language dictionary (src/i18n) before it is drawn.
    plugins: [react({ jsxImportSource: '/src/i18n' }), tailwindcss()],
    resolve: { alias: { '@': path.resolve(__dirname, './src') } },
    server: {
      port: 5173,
      strictPort: false, // if 5173 is taken by another project, use the next free port (5174, 5175...)
      proxy: { '/api': { target: apiUrl, changeOrigin: true } },
    },
  }
})
