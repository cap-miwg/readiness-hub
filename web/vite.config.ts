import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

const api = process.env.RH_DEV_API ?? 'http://localhost:8080'
// The API checks Origin on every write; the dev proxy speaks for the API's own origin.
const toApi = { target: api, headers: { origin: api } }

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src'), '@shared': path.resolve(__dirname, '../server/src/shared') } },
  server: {
    port: 5190,
    proxy: { '/api': toApi, '/auth': toApi, '/healthz': toApi, '/brand': toApi },
    fs: { allow: [path.resolve(__dirname, '..')] },
  },
  build: { outDir: 'dist', sourcemap: false },
})
