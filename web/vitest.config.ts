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
 */
export default defineConfig({
  plugins: [react()],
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
  },
})
