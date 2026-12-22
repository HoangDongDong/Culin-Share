import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const target = loadEnv(mode, process.cwd()).VITE_API_BASE_URL || 'http://localhost:3000'
  const proxy = { '^/api/(login$|auth/(google|refresh|logout)$)': { target, changeOrigin: true } }
  return {
    plugins: [react()],
    server: { port: 5050, proxy },
    preview: { proxy },
  }
})
