/** Loaded first: the server reads its settings when it starts. */
const g = globalThis as unknown as { __HUB_ENV__: Record<string, string>; Buffer: unknown }
g.__HUB_ENV__ = { SESSION_SECRET: 'not-used-in-the-try-it-page', AUTH_MODE: 'google', APP_VERSION: __APP_VERSION__ }
// The demo generator writes its files as text.
g.Buffer ??= { from: (s: string) => new TextEncoder().encode(s) }
