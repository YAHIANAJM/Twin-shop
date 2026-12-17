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
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': path.resolve(__dirname, './src') } },
    server: {
      port: 5173,
      strictPort: true, // fail loudly instead of silently moving to another port
      proxy: { '/api': { target: apiUrl, changeOrigin: true } },
    },
  }
})
