import type { FastifyInstance } from 'fastify'
import { createGzip, gzipSync } from 'node:zlib'
import { Readable } from 'node:stream'

/** The pages load nothing from anywhere else, so the browser can hold them to it. */
const CONTENT_POLICY =
  "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://accounts.google.com"

/**
 * Security headers and compression on every response.
 *
 * These hooks must stay callback-style. An async onSend hook makes
 * reply.send() finish a tick later, so a guard that has just refused a request
 * looks unsent to Fastify and the handler behind it runs anyway. The guards
 * also return the reply, which closes the same gap from their side
 * (test/refusals.test.ts holds both to it).
 */
export function addResponseHooks(app: FastifyInstance, baseUrl: string): void {
  const secure = baseUrl.startsWith('https')
  app.addHook('onSend', (req, reply, payload, done) => {
    reply
      .header('content-security-policy', CONTENT_POLICY)
      .header('x-content-type-options', 'nosniff')
      .header('referrer-policy', 'same-origin')
      .header('permissions-policy', 'camera=(), microphone=(), geolocation=()')
    if (secure) reply.header('strict-transport-security', 'max-age=31536000')
    // Member records never sit in a shared or disk cache.
    if (req.url.startsWith('/api')) reply.header('cache-control', 'no-store')
    done(null, payload)
  })
  // Half the visits are phones at a meeting: send text compressed.
  app.addHook('onSend', (req, reply, payload, done) => {
    const accepts = /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))
    const isText = /json|javascript|css|html|svg/.test(String(reply.getHeader('content-type') ?? ''))
    if (!accepts || !isText || reply.hasHeader('content-encoding') || reply.statusCode !== 200) {
      done(null, payload)
      return
    }
    if (typeof payload === 'string' && payload.length > 1400) {
      const body = gzipSync(payload)
      reply.header('content-encoding', 'gzip').header('vary', 'accept-encoding').header('content-length', body.length)
      done(null, body)
      return
    }
    if (payload instanceof Readable && req.method === 'GET') {
      reply.header('content-encoding', 'gzip').header('vary', 'accept-encoding').removeHeader('content-length')
      const zipped = createGzip()
      payload.on('error', err => zipped.destroy(err))
      done(null, payload.pipe(zipped))
      return
    }
    done(null, payload)
  })
}

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i

/**
 * Dev mode has no real sign-in, so it answers only to this machine's own
 * names. Without this, a web page could point its own domain at 127.0.0.1 and
 * read the local copy through the visitor's browser.
 */
export function isLocalHost(hostHeader: string | undefined): boolean {
  return hostHeader !== undefined && LOCAL_HOST.test(hostHeader)
}
