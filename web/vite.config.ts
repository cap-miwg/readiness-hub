import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, '../server/src/shared'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': process.env.RH_DEV_API ?? 'http://localhost:8080',
      '/auth': process.env.RH_DEV_API ?? 'http://localhost:8080',
      '/healthz': process.env.RH_DEV_API ?? 'http://localhost:8080',
      '/brand': 'http://localhost:8080',
    },
    fs: { allow: [path.resolve(__dirname, '..')] },
  },
  build: { outDir: 'dist', sourcemap: false },
})
