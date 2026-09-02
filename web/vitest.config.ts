import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'node:path'

/*
 * Frontend test runner. Vitest (the server already uses it; it is Vite-native
 * so the same aliases and JSX transform apply) over jsdom, with Testing Library
 * for rendering, MSW for the API, and axe-core for accessibility assertions.
 * The setup file wires those up; tests live beside the code they cover as
 * *.test.ts(x) and are excluded from the production bundle by construction
 * (nothing under src imports them).
 *
 * server.fs.allow widens Vite's file allow-list to the repo root because
 * features/home/changelog.ts inlines ../../../../CHANGELOG.md via `?raw`;
 * without it Vite denies the import and Home cannot mount in any test.
 */
export default defineConfig({
  plugins: [react()],
  server: { fs: { allow: [path.resolve(__dirname, '..')] } },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, '../server/src/shared'),
    },
  },
  test: {
    environment: 'jsdom',
    // The app fetches same-origin relative paths; setup.ts absolutizes them
    // against this origin, and the MSW handlers resolve against it too.
    environmentOptions: { jsdom: { url: 'http://localhost:3000/' } },
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
    clearMocks: true,
    // `npm run test:coverage`. No thresholds: coverage is a report, not a gate.
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx', 'src/vite-env.d.ts'],
    },
  },
})
