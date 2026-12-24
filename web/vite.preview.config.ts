/** Builds the try-it page for GitHub Pages: npm run build:preview */
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, readFileSync } from 'node:fs'
import path from 'node:path'

const here = (p: string) => path.resolve(__dirname, p)
const version = process.env.APP_VERSION ?? (JSON.parse(readFileSync(here('../server/package.json'), 'utf8')) as { version: string }).version

/** Swaps the server-only pieces for the browser ones, wherever the server's code asks for them. */
const standIns: Plugin = {
  name: 'stand-ins', enforce: 'pre',
  resolveId(id) {
    if (id === 'pg') return here('preview/shims/pg.ts')
    if (id === 'adm-zip') return here('preview/shims/adm-zip.ts')
    if (id === 'csv-parse/sync') return here('preview/shims/csv-parse.ts')
    if (/\/auth\/guard\.js$/.test(id)) return here('preview/shims/guard.ts')
    if (id.startsWith('node:')) return here('preview/shims/node.ts')
    return null
  },
}

export default defineConfig({
  mode: 'preview',
  root: here('preview'),
  base: process.env.PREVIEW_BASE ?? '/readiness-hub/',
  // Vite blanks process.env in browser code; shims/env.ts fills this in instead.
  define: { __APP_VERSION__: JSON.stringify(version), 'process.env': 'globalThis.__HUB_ENV__' },
  plugins: [standIns, react(), { name: 'deep-links', closeBundle: () => copyFileSync(here('dist-preview/index.html'), here('dist-preview/404.html')) }],
  resolve: { alias: { '@': here('src'), '@shared': here('../server/src/shared') } },
  worker: { format: 'es', plugins: () => [standIns] },
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  server: { port: 5191, fs: { allow: [here('..')] } },
  build: { outDir: here('dist-preview'), emptyOutDir: true, sourcemap: false, target: 'es2022' },
})
