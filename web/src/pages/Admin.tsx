import { Activity, ChevronRight, Database, History, Megaphone, ScrollText, Settings, ShieldAlert, type LucideIcon } from 'lucide-react'
import { useMe } from '../api/client'
import { Banner, PageHeader, Spinner } from '../components/ui'
import AnnouncementsPanel from '../features/admin/AnnouncementsPanel'
import AuditTable from '../features/admin/AuditTable'
import IngestPanel from '../features/admin/IngestPanel'
import RunsTable from '../features/admin/RunsTable'
import SecurityPanel from '../features/admin/SecurityPanel'
import SettingsPanel from '../features/admin/SettingsPanel'
import UsagePanel from '../features/admin/UsagePanel'
import { useStringParam } from '../lib/urlState'

const TABS = [
  { id: 'ingest', label: 'Ingest', group: 'Data operations', description: 'Bring the dataset up to date', icon: Database },
  { id: 'runs', label: 'Runs', group: 'Data operations', description: 'Inspect imports and their results', icon: History },
  { id: 'announcements', label: 'Announcements', group: 'Member experience', description: 'Publish updates to Home', icon: Megaphone },
  { id: 'usage', label: 'Usage', group: 'Member experience', description: 'Understand use across the wing', icon: Activity },
  { id: 'settings', label: 'Settings', group: 'Governance', description: 'Manage the dashboard data scope', icon: Settings },
  { id: 'audit', label: 'Audit', group: 'Governance', description: 'Review changes and accountability', icon: ScrollText },
  { id: 'security', label: 'Security', group: 'Governance', description: 'Control active sign-in sessions', icon: ShieldAlert },
] as const satisfies readonly { id: string; label: string; group: string; description: string; icon: LucideIcon }[]

type TabId = (typeof TABS)[number]['id']

function isTabId(v: string | null): v is TabId {
  return v !== null && TABS.some(t => t.id === v)
}

export default function Admin() {
  const meQ = useMe()
  const [tabParam, setTabParam] = useStringParam('tab')
  const tab: TabId = isTabId(tabParam) ? tabParam : 'ingest'

  if (meQ.isPending) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Checking permissions..." />
      </div>
    )
  }

  // The shell hides the Admin nav item for viewers and every /api/admin route
  // is guarded server-side; this gate is the belt to those braces.
  if (!meQ.data || meQ.data.role !== 'admin') {
    return (
      <div>
        <PageHeader title="Admin" subtitle="Ingest, run history, settings, and audit log" />
        <div data-testid="admin-denied">
          <Banner kind="error">
            <span className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" aria-hidden />
              This page requires the admin role. You are signed in as{' '}
              {meQ.data ? `${meQ.data.email} (${meQ.data.role})` : 'an unknown user'}; ask a
              deployment admin to add your email to ADMIN_EMAILS.
            </span>
          </Banner>
        </div>
      </div>
    )
  }

  const active = TABS.find(item => item.id === tab)!

  return (
    <div className="space-y-6">
      <PageHeader title="Admin" subtitle="Keep the hub current, communicate with members, and review changes." />
      <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Administration workspaces" className="rounded-xl border border-hairline bg-paper p-2 lg:sticky lg:top-6">
          <div className="grid grid-cols-2 gap-1 lg:grid-cols-1">
            {TABS.map((item, index) => {
              const Icon = item.icon
              return (
                <div key={item.id} className="min-w-0">
                  {(index === 0 || TABS[index - 1]?.group !== item.group) && (
                    <p className="kicker hidden px-3 pb-2 pt-4 text-ink2 lg:block">{item.group}</p>
                  )}
                  <button type="button" data-testid={`admin-tab-${item.id}`}
                    aria-current={tab === item.id ? 'page' : undefined}
                    onClick={() => setTabParam(item.id === 'ingest' ? null : item.id)}
                    className={`flex min-h-12 w-full items-center gap-2 rounded-lg px-3 py-3 text-left transition-colors ${tab === item.id ? 'bg-symbol text-paper' : 'text-ink hover:bg-gray20'}`}>
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{item.label}</span>
                      <span className={`mt-1 hidden text-xs leading-relaxed lg:block ${tab === item.id ? 'text-paper/80' : 'text-ink2'}`}>{item.description}</span>
                    </span>
                    {tab === item.id && <ChevronRight className="hidden h-4 w-4 shrink-0 lg:block" aria-hidden />}
                  </button>
                </div>
              )
            })}
          </div>
        </nav>
        <section aria-labelledby="admin-workspace-heading" className="min-w-0 space-y-5">
          <header className="border-b border-hairline pb-4">
            <p className="kicker text-ink2">{active.group}</p>
            <h2 id="admin-workspace-heading" className="mt-1 font-display text-2xl font-semibold text-ink">{active.label}</h2>
            <p className="mt-1 text-sm text-ink2">{active.description}.</p>
          </header>
          {tab === 'ingest' && <IngestPanel devAuth={meQ.data.authMode === 'dev'} ingestAllowed={meQ.data.ingestAllowed} />}
          {tab === 'runs' && <RunsTable />}
          {tab === 'announcements' && <AnnouncementsPanel />}
          {tab === 'usage' && <UsagePanel />}
          {tab === 'settings' && <SettingsPanel />}
          {tab === 'audit' && <AuditTable />}
          {tab === 'security' && <SecurityPanel />}
        </section>
      </div>
    </div>
  )
}
