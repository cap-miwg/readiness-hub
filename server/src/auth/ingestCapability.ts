import type { Role } from '../shared/contracts.js'

/** UI capability only; admin routes retain their existing authorization guards. */
export function ingestAllowedFor(role: Role, authMode: 'dev' | 'google', allowRealIngest: boolean): boolean {
  return role === 'admin' && (authMode !== 'dev' || allowRealIngest)
}
