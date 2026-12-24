import { useState } from 'react'
import { RefreshCw, ScrollText, Search } from 'lucide-react'
import type { AuditEntry } from '@shared/contracts'
import { Banner, Button, DataTable, EmptyState, Modal, Spinner, type Column } from '../../components/ui'
import { useAudit } from './adminApi'

function detailText(detail: Record<string, unknown>): string {
  try { return Object.keys(detail).length ? JSON.stringify(detail) : '' } catch { return String(detail) }
}

const COLUMNS: Column<AuditEntry>[] = [
  { key: 'at', header: 'When', render: r => <span data-testid={`audit-row-${r.id}`}>{new Date(r.at).toLocaleString()}</span>, sortValue: r => r.at },
  { key: 'actorEmail', header: 'Actor', render: r => r.actorEmail, sortValue: r => r.actorEmail },
  { key: 'action', header: 'Action', render: r => <span className="font-mono text-xs">{r.action}</span>, sortValue: r => r.action },
  { key: 'detail', header: 'Detail', render: r => {
    const text = detailText(r.detail)
    return text ? <span className="block max-w-[280px] truncate font-mono text-xs text-ink2" title={text}>{text}</span> : <span className="text-ink2">No additional detail</span>
  } },
]

export default function AuditTable() {
  const auditQ = useAudit()
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<AuditEntry | null>(null)
  const query = search.trim().toLowerCase()
  const entries = auditQ.data?.entries ?? []
  const matching = entries.filter(entry => [entry.actorEmail, entry.action, detailText(entry.detail)].join(' ').toLowerCase().includes(query))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-sm text-ink">Latest 200 admin actions.</p><p className="mt-1 text-sm text-ink2">Open an entry to inspect its complete details and recorded actor.</p></div>
        <Button variant="secondary" data-testid="audit-refresh" onClick={() => void auditQ.refetch()}><RefreshCw className="h-4 w-4" aria-hidden /> Refresh</Button>
      </div>
      <div className="rounded-lg border border-hairline bg-paper p-3">
        <label htmlFor="audit-search" className="mb-2 block text-sm font-semibold text-ink">Find an action</label>
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink2" aria-hidden /><input id="audit-search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Actor, action, or detail" className="min-h-11 w-full rounded-md border border-hairline bg-paper py-2 pl-9 pr-3 text-sm text-ink" /></div>
        {auditQ.data && <p className="tnum mt-2 text-xs text-ink2" role="status">{matching.length} of {entries.length} loaded entries</p>}
      </div>
      {auditQ.isPending && <div className="flex justify-center py-10"><Spinner label="Loading audit log..." /></div>}
      {auditQ.error && <Banner kind="error">Could not load the audit log ({auditQ.error.status || 'network'}): {auditQ.error.message}</Banner>}
      {auditQ.data && <DataTable columns={COLUMNS} rows={matching} rowKey={r => r.id} onRowClick={setSelected} maxHeight="65vh"
        mobileCard={entry => <div className="space-y-2"><p className="break-all font-mono text-sm font-semibold text-ink">{entry.action}</p><p className="break-all text-sm text-ink2">{entry.actorEmail}</p><p className="tnum text-xs text-ink2">{new Date(entry.at).toLocaleString()}</p></div>}
        empty={<EmptyState icon={ScrollText} title={query ? 'No matching actions' : 'No audit entries yet'} message={query ? 'Try another actor, action, or detail.' : 'Admin changes will appear here.'} action={query ? <Button variant="secondary" onClick={() => setSearch('')}>Clear search</Button> : undefined} />} />}
      <Modal open={selected !== null} onClose={() => setSelected(null)} title="Audit entry">
        {selected && <div className="space-y-5"><dl className="grid gap-4 sm:grid-cols-2">
          <div><dt className="kicker text-ink2">Action</dt><dd className="mt-1 break-all font-mono text-sm text-ink">{selected.action}</dd></div>
          <div><dt className="kicker text-ink2">Recorded</dt><dd className="tnum mt-1 text-sm text-ink">{new Date(selected.at).toLocaleString()}</dd></div>
          <div className="sm:col-span-2"><dt className="kicker text-ink2">Actor</dt><dd className="mt-1 break-all text-sm text-ink">{selected.actorEmail}</dd></div>
        </dl><div className="border-t border-hairline pt-4"><h3 className="font-display text-lg font-semibold text-ink">Recorded details</h3><pre className="mt-2 whitespace-pre-wrap break-all rounded-lg bg-gray20 p-4 text-xs leading-relaxed text-ink">{Object.keys(selected.detail).length ? JSON.stringify(selected.detail, null, 2) : 'No additional detail recorded.'}</pre></div></div>}
      </Modal>
    </div>
  )
}
