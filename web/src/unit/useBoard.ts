import { useQuery } from '@tanstack/react-query'
import { useParams, useSearchParams } from 'react-router-dom'
import type { OrgsResponse, OrgTreeNode } from '@shared/contracts'
import type { Board } from '@shared/boardContracts'
import { apiFetch, ApiError, useMe } from '../api/client'

const KEY = 'rh.unit'

/** The unit in view: the one in the address, else the last one looked at, else my own. */
export function useUnitId(): number | null {
  const { orgid } = useParams()
  const me = useMe()
  const orgs = useOrgs(me.data !== undefined && me.data.homeOrgid === undefined)
  if (orgid && /^\d+$/.test(orgid)) { try { sessionStorage.setItem(KEY, orgid) } catch { /* private window */ } return Number(orgid) }
  const fromPath = /^\/unit\/(\d+)/.exec(window.location.pathname)?.[1]
  if (fromPath) return Number(fromPath)
  let last: string | null = null
  try { last = sessionStorage.getItem(KEY) } catch { /* private window */ }
  return last ? Number(last) : me.data?.homeOrgid ?? orgs.data?.anchorOrgid ?? null
}

export function useOrgs(enabled = true) {
  return useQuery<OrgsResponse, ApiError>({ queryKey: ['orgs'], enabled, queryFn: () => apiFetch('/api/orgs'), staleTime: 600_000 })
}
export function flatten(n: OrgTreeNode, depth = 0): (OrgTreeNode & { depth: number })[] {
  return [{ ...n, depth }, ...n.children.flatMap(c => flatten(c, depth + 1))]
}
export const isCommand = (type: string): boolean => /GROUP|WING|REGION|NATIONAL/i.test(type)

/** Groups and wings open with their squadrons included; squadrons stand alone. */
export function useBoard() {
  const orgid = Number(useParams().orgid)
  const valid = Number.isSafeInteger(orgid) && orgid > 0 && orgid < 2 ** 31
  const [params, setParams] = useSearchParams()
  const orgs = useOrgs()
  const node = orgs.data ? flatten(orgs.data.tree).find(o => o.orgid === orgid) : undefined
  const canSub = (node?.children.length ?? 0) > 0
  const sub = canSub && params.get('only') !== '1'
  const board = useQuery<Board, ApiError>({ queryKey: ['board', orgid, sub], queryFn: () => apiFetch(`/api/board/${orgid}${sub ? '?sub=1' : ''}`), enabled: orgs.isSuccess && valid, placeholderData: p => (p && p.org.orgid === orgid ? p : undefined) })
  const setSub = (v: boolean) => setParams(p => { const n = new URLSearchParams(p); if (v) n.delete('only'); else n.set('only', '1'); return n }, { replace: true })
  return { board, orgs, canSub, sub, setSub, orgid, valid }
}
