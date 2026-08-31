/** @type {import('tailwindcss').Config}
 * CAP brand token mapping (docs/design/V2-DESIGN-PLAN.md section 3).
 * Components use these semantic names; raw Tailwind hue classes
 * (bg-blue-500, text-red-600, ...) are banned by scripts/check-brand.sh.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: 'var(--paper)',
        headerTint: 'var(--header-tint)',
        canvas: 'var(--canvas)',
        sunken: 'var(--sunken)',
        well: 'var(--well)',
        ink: 'var(--ink)',
        ink2: 'var(--ink-2)',
        hairline: 'var(--hairline)',
        edge: 'var(--edge)',
        headerBorder: 'var(--header-border)',
        muted: 'var(--muted)',
        symbol: {
          DEFAULT: 'var(--cap-symbol-blue)',
          20: 'var(--cap-symbol-blue-20)',
        },
        scarlet: {
          DEFAULT: 'var(--cap-scarlet)',
          20: 'var(--cap-scarlet-20)',
        },
        afyellow: {
          DEFAULT: 'var(--cap-af-yellow)',
          20: 'var(--cap-af-yellow-20)',
        },
        gray20: 'var(--cap-silver-gray-20)',
      },
      boxShadow: {
        panel: 'var(--shadow-panel)',
        raised: 'var(--shadow-raised)',
      },
      fontFamily: {
        sans: ['Ubuntu', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Rajdhani', 'Ubuntu', '-apple-system', 'sans-serif'],
      },
      // Type floor lifted ~1px across the board (design revision 2026-08-30):
      // the old 12/14/16 scale read small and made the page glaze over. Only
      // the semantic keys are overridden; bracket-px sizes and larger steps
      // keep the Tailwind defaults.
      fontSize: {
        xs: ['0.8125rem', { lineHeight: '1.15rem' }], // 13px
        sm: ['0.9375rem', { lineHeight: '1.4rem' }], // 15px
        base: ['1.0625rem', { lineHeight: '1.65rem' }], // 17px
        lg: ['1.1875rem', { lineHeight: '1.75rem' }], // 19px
      },
    },
  },
  plugins: [],
}
