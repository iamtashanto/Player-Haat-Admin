import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ command, mode }) => {
  const apiUrl = loadEnv(mode, process.cwd()).VITE_API_URL?.trim()
  const sameOriginPath = apiUrl?.startsWith('/') && !apiUrl.startsWith('//') && !apiUrl.includes('\\')
  if (command === 'build' && apiUrl && !sameOriginPath) {
    const url = new URL(apiUrl)
    if (url.protocol !== 'https:' || /(^|\.)localhost$|^127\.|^\[::1\]$|^0\.0\.0\.0$|^10\.0\.2\.2$/i.test(url.hostname)) {
      throw new Error('VITE_API_URL must be a same-origin path or a public HTTPS API URL for a production build.')
    }
  }
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5174,
      // Same-origin in dev so the httpOnly refresh cookie works without CORS setup.
      proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: true } },
    },
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  }
})
