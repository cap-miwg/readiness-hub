import { useQuery } from '@tanstack/react-query'
import type { AnnouncementsResponse } from '@shared/contracts'
import { apiFetch } from '../api/client'

/** What the wing wants everyone to see. Plain text only. */
export function Notices() {
  const q = useQuery<AnnouncementsResponse>({ queryKey: ['announcements'], queryFn: () => apiFetch('/api/announcements'), staleTime: 300_000 })
  if (!q.data?.announcements.length) return null
  return <aside className="notices" aria-label="From the wing"><div className="wrap">{q.data.announcements.slice(0, 2).map(a => <p key={a.id}><b>{a.title}</b> {a.body}</p>)}</div></aside>
}
