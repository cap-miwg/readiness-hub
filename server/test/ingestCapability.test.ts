import { describe, expect, it } from 'vitest'
import { ingestAllowedFor } from '../src/auth/ingestCapability.js'

describe('ingest capability mirrors existing role and development safeguards', () => {
  it('allows a Google admin without a development override', () => {
    expect(ingestAllowedFor('admin', 'google', false)).toBe(true)
  })
  it('distinguishes a blocked development preview from an explicitly enabled deployment', () => {
    expect(ingestAllowedFor('admin', 'dev', false)).toBe(false)
    expect(ingestAllowedFor('admin', 'dev', true)).toBe(true)
  })
  it('never gives viewers ingest capability regardless of configuration', () => {
    expect(ingestAllowedFor('viewer', 'google', true)).toBe(false)
    expect(ingestAllowedFor('viewer', 'dev', true)).toBe(false)
  })
})
