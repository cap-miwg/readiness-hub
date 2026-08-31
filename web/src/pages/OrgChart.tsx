import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileDown,
  Image,
  Mail,
  Network,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react'
import clsx from 'clsx'
import type { OrgChartResponse, MemberProfileResponse, OrgTreeNode } from '@shared/contracts'

type OrgChartNode = NonNullable<OrgChartResponse['orgchart']>
import { ApiError, apiFetch, useOrgs } from '../api/client'
import { useFlagParam, useOrgScope } from '../lib/urlState'
import { Badge, Banner, Button, EmptyState, Modal, PageHeader, Spinner } from '../components/ui'
import { downloadDataUrl } from '../features/reports/download'
import { loadPdfLibs } from '../features/reports/exportPdf'
import { slugify } from '../features/reports/format'

/*
 * Org Chart (V2-DESIGN-PLAN.md section 6): the tree stays for desktop and
 * export, drawn in ink boxes with hairline connectors; below the large
 * breakpoint a collapsible position list replaces the canvas. Vacancy is a
 * neutral bordered chip (a vacancy is a fact, not a verdict); command-chain
 * emphasis comes from type weight, never color.
 */

// Command chain node ids (v1 ComponentsOrgNode.html:18-32, adapted to the v2
// compute ids where the root is 'commander' rather than 'root'). The base ids
// cover the anchor unit; group_cmdr_*/squadron_cmdr_* are the per-unit command
// nodes, and the suffixes catch every position inside a per-unit command chain
// (e.g. 2001_deputy, 2001_ccmdr). Without the prefix/suffix matches the
// "Command Chain Only" filter would hide the per-unit command nodes.
const COMMAND_CHAIN_IDS: ReadonlySet<string> = new Set([
  'root',
  'commander',
  'deputy',
  'cds',
  'cdc',
  'ccmdr',
  'c_dep_ops',
  'c_dep_sup',
  'c_first',
  'flight_cmdr',
  'flight_sgt',
  'group_cmdr',
  'squadron_cmdr',
])

const COMMAND_CHAIN_SUFFIXES: readonly string[] = [
  '_deputy',
  '_cds',
  '_cdc',
  '_ccmdr',
  '_c_dep_ops',
  '_c_dep_sup',
  '_c_first',
  '_flight_cmdr',
  '_flight_sgt',
]

function isCommandChainNode(node: OrgChartNode): boolean {
  const { id } = node
  if (COMMAND_CHAIN_IDS.has(id)) return true
  if (id.startsWith('group_cmdr_') || id.startsWith('squadron_cmdr_')) return true
  return COMMAND_CHAIN_SUFFIXES.some(suffix => id.endsWith(suffix))
}

function collectNodeIds(node: OrgChartNode, out: string[] = []): string[] {
  out.push(node.id)
  for (const child of node.children) collectNodeIds(child, out)
  return out
}

function findOrgName(node: OrgTreeNode, orgid: number): string | null {
  if (node.orgid === orgid) return node.name
  for (const child of node.children) {
    const found = findOrgName(child, orgid)
    if (found !== null) return found
  }
  return null
}

function visibleChildrenOf(
  node: OrgChartNode,
  hideVacant: boolean,
  commandChainOnly: boolean,
): OrgChartNode[] {
  let children = node.children
  if (hideVacant) children = children.filter(c => !c.vacant)
  if (commandChainOnly) children = children.filter(isCommandChainNode)
  return children
}

interface FlatChartRow {
  depth: number
  title: string
  chain: string
  members: string
  status: string
}

function flattenChart(
  node: OrgChartNode,
  hideVacant: boolean,
  commandChainOnly: boolean,
  depth = 0,
  out: FlatChartRow[] = [],
): FlatChartRow[] {
  out.push({
    depth,
    title: node.title,
    chain: node.type === 'cadet' ? 'Cadet' : node.type === 'grouping' ? 'Group' : 'Senior',
    members: node.members.map(m => m.display).join('\n'),
    status: node.type === 'grouping' ? '' : node.members.length > 0 ? 'Filled' : 'Vacant',
  })
  for (const child of visibleChildrenOf(node, hideVacant, commandChainOnly)) {
    flattenChart(child, hideVacant, commandChainOnly, depth + 1, out)
  }
  return out
}

// Browser <canvas> has a per-dimension pixel cap (~16384px on most engines);
// past it toDataURL() yields an empty canvas. Wide Wing trees hit this.
const MAX_CANVAS_PX = 16384

interface ChartImage {
  dataUrl: string
  width: number
  height: number
}

/**
 * Capture the full-width chart CONTENT node, never the overflow-auto scroll
 * container (which clips everything past the viewport to blank white, the
 * reported export bug). Scale is clamped so a very wide tree cannot blow past
 * the canvas cap and produce an empty image.
 */
async function captureChartCanvas(node: HTMLElement): Promise<HTMLCanvasElement> {
  const html2canvas = (await import('html2canvas')).default
  const w = node.scrollWidth
  const h = node.scrollHeight
  const scale = Math.max(1, Math.min(2, MAX_CANVAS_PX / Math.max(w, h)))
  return html2canvas(node, {
    backgroundColor: '#ffffff',
    scale,
    width: w,
    height: h,
    windowWidth: w,
    windowHeight: h,
  })
}

async function exportChartPdf(
  root: OrgChartNode,
  orgName: string,
  descendants: boolean,
  hideVacant: boolean,
  commandChainOnly: boolean,
  image: ChartImage | null,
): Promise<void> {
  const rows = flattenChart(root, hideVacant, commandChainOnly)
  const { jsPDF, autoTable } = await loadPdfLibs()
  // Landscape so a wide tree image fits page width; scale-to-fit one page
  // (tiling deferred, see report). The flat table is kept as a data page.
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const margin = 12

  const filters: string[] = []
  if (hideVacant) filters.push('vacant positions hidden')
  if (commandChainOnly) filters.push('command chain only')
  const filterText = filters.length > 0 ? filters.join(', ') : 'none'
  const generated = new Date().toLocaleString()

  const heading = (title: string): number => {
    let y = 14
    doc.setFontSize(16)
    doc.setFont('helvetica', 'bold')
    doc.text(title, pageW / 2, y, { align: 'center' })
    y += 7
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.text(`Unit: ${orgName}${descendants ? ' (including sub-units)' : ''}`, margin, y)
    y += 5
    doc.text(`Filters: ${filterText}`, margin, y)
    y += 5
    doc.text(`Generated: ${generated}`, margin, y)
    return y + 6
  }

  // Page 1: the visual chart image, scaled to fit one landscape page.
  const y = heading('Organizational Chart')
  if (image) {
    const availW = pageW - margin * 2
    const availH = pageH - y - margin
    const ratio = image.width / image.height
    let drawW = availW
    let drawH = drawW / ratio
    if (drawH > availH) {
      drawH = availH
      drawW = drawH * ratio
    }
    doc.addImage(image.dataUrl, 'PNG', (pageW - drawW) / 2, y, drawW, drawH)
  } else {
    doc.setFont('helvetica', 'italic')
    doc.setFontSize(10)
    doc.text(
      'Visual chart unavailable (the desktop chart is hidden at this screen size). The position data follows.',
      margin,
      y + 6,
    )
  }

  // Page 2: the flat indented position table, kept as the text/data export.
  doc.addPage('a4', 'landscape')
  const tableY = heading('Organizational Chart (position data)')
  autoTable(doc, {
    startY: tableY,
    head: [['Position', 'Chain', 'Members', 'Status']],
    body: rows.map(r => [' '.repeat(r.depth * 3) + r.title, r.chain, r.members, r.status]),
    styles: { fontSize: 8, cellPadding: 2 },
    // Symbol Blue #001871, the one chromatic voice (design plan section 3).
    headStyles: { fillColor: [0, 24, 113], textColor: 255, fontStyle: 'bold', fontSize: 8 },
    margin: { left: margin, right: margin },
    theme: 'grid',
  })
  doc.save(`${slugify(orgName)}-org-chart-${new Date().toISOString().slice(0, 10)}.pdf`)
}

/** Vacancy is a fact, not a verdict: a quiet bordered chip, no color. */
function VacantChip() {
  return (
    <span className="inline-flex items-center self-center rounded border border-hairline px-2 py-0.5 font-display text-[11px] font-semibold uppercase tracking-[0.08em] text-ink2">
      Vacant
    </span>
  )
}

function ChartNode({
  node,
  hideVacant,
  commandChainOnly,
  expanded,
  onToggle,
  onMemberClick,
}: {
  node: OrgChartNode
  hideVacant: boolean
  commandChainOnly: boolean
  expanded: ReadonlySet<string>
  onToggle: (id: string) => void
  onMemberClick: (capid: number) => void
}) {
  const children = visibleChildrenOf(node, hideVacant, commandChainOnly)
  const hasChildren = children.length > 0
  const isCollapsed = !expanded.has(node.id)
  // Command-chain emphasis via weight, never color (approved page grammar).
  const isChain = isCommandChainNode(node)
  // A grouping node (Commander's Staff) is a header-only container: no member
  // list, no vacant chip (v1 ComponentsOrgNode.html isGroupingNode).
  const isGrouping = node.type === 'grouping'

  return (
    <div className="mx-2 my-1 flex flex-col items-center">
      <div
        data-testid={`orgchart-node-${node.id}`}
        className="relative z-10 mb-3 w-56 overflow-hidden rounded-md border border-hairline bg-paper"
      >
        <div
          className={clsx(
            'flex items-center justify-center gap-1 bg-gray20 px-3 py-2 text-center',
            !isGrouping && 'border-b border-hairline',
          )}
          title={node.title}
        >
          <span
            className={clsx(
              'kicker flex-1 whitespace-normal text-center leading-tight',
              isChain ? 'font-bold text-ink' : 'text-ink',
            )}
          >
            {node.title}
          </span>
          {hasChildren && (
            <button
              type="button"
              onClick={() => onToggle(node.id)}
              className="rounded px-1.5 py-0.5 text-muted transition-colors hover:bg-gray20 hover:text-ink"
              title={isCollapsed ? 'Expand' : 'Collapse'}
              aria-expanded={!isCollapsed}
            >
              {isCollapsed ? (
                <ChevronDown className="h-3 w-3" aria-hidden />
              ) : (
                <ChevronUp className="h-3 w-3" aria-hidden />
              )}
            </button>
          )}
        </div>
        {!isGrouping && (
        <div className="flex min-h-[40px] flex-col justify-center p-2">
          {node.members.length > 0 ? (
            node.members.map((m, i) => {
              const capid = m.capid
              return capid !== null ? (
                <button
                  key={`${capid}-${i}`}
                  type="button"
                  data-testid={`orgchart-member-${capid}`}
                  onClick={() => onMemberClick(capid)}
                  className="cursor-pointer rounded border-b border-hairline px-1 py-1 text-left text-xs font-medium text-ink transition-colors last:border-0 hover:bg-gray20"
                  title="View profile"
                >
                  {m.display}
                </button>
              ) : (
                <div
                  key={`synthetic-${i}`}
                  className="border-b border-hairline px-1 py-1 text-xs font-medium text-ink last:border-0"
                >
                  {m.display}
                </div>
              )
            })
          ) : (
            <div className="flex justify-center">
              <VacantChip />
            </div>
          )}
        </div>
        )}
      </div>

      {hasChildren && !isCollapsed && (
        <div className="relative flex w-full flex-col items-center">
          <div className="h-4 w-px bg-edge" />
          <div className="relative flex items-start justify-center gap-2">
            {children.length > 1 && (
              <div className="absolute left-0 right-0 top-0 h-px w-full bg-edge" />
            )}
            {children.map(child => (
              <div key={child.id} className="relative flex flex-col items-center">
                {children.length > 1 && <div className="h-4 w-px bg-edge" />}
                <ChartNode
                  node={child}
                  hideVacant={hideVacant}
                  commandChainOnly={commandChainOnly}
                  expanded={expanded}
                  onToggle={onToggle}
                  onMemberClick={onMemberClick}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// --- Below-lg position list (the collapsed-section pattern from Unit Overview) ---

interface PositionRowData {
  node: OrgChartNode
  depth: number
}

function flattenVisible(
  node: OrgChartNode,
  hideVacant: boolean,
  commandChainOnly: boolean,
  depth = 0,
  out: PositionRowData[] = [],
): PositionRowData[] {
  out.push({ node, depth })
  for (const child of visibleChildrenOf(node, hideVacant, commandChainOnly)) {
    flattenVisible(child, hideVacant, commandChainOnly, depth + 1, out)
  }
  return out
}

function PositionMembers({
  node,
  onMemberClick,
}: {
  node: OrgChartNode
  onMemberClick: (capid: number) => void
}) {
  // A grouping node (Commander's Staff) has no members and shows no vacancy.
  if (node.type === 'grouping') return null
  if (node.members.length === 0) return <VacantChip />
  return (
    <div className="flex flex-col items-start">
      {node.members.map((m, i) =>
        m.capid !== null ? (
          <button
            key={`${m.capid}-${i}`}
            type="button"
            data-testid={`orgchart-list-member-${m.capid}`}
            onClick={() => onMemberClick(m.capid as number)}
            className="py-0.5 text-left text-sm text-symbol underline-offset-2 hover:underline"
            title="View profile"
          >
            {m.display}
          </button>
        ) : (
          <span key={`synthetic-${i}`} className="py-0.5 text-sm text-ink">
            {m.display}
          </span>
        ),
      )}
    </div>
  )
}

function PositionGroup({
  node,
  hideVacant,
  commandChainOnly,
  onMemberClick,
}: {
  node: OrgChartNode
  hideVacant: boolean
  commandChainOnly: boolean
  onMemberClick: (capid: number) => void
}) {
  const [open, setOpen] = useState(false)
  const rows = useMemo(
    () => flattenVisible(node, hideVacant, commandChainOnly),
    [node, hideVacant, commandChainOnly],
  )
  const vacant = rows.filter(r => r.node.type !== 'grouping' && r.node.members.length === 0).length
  const bodyId = `orgchart-group-${node.id}`

  return (
    <section className="border-t border-hairline">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-controls={bodyId}
        data-testid={`orgchart-group-toggle-${node.id}`}
        className="flex w-full items-center gap-3 py-3.5 text-left"
      >
        <ChevronRight
          aria-hidden
          className={clsx('h-3.5 w-3.5 shrink-0 text-muted transition-transform', open && 'rotate-90')}
        />
        <span className="min-w-0 flex-1 font-display text-[15px] font-semibold text-ink">
          {node.title}
        </span>
        <span className="tnum shrink-0 text-[13px] text-ink">
          {rows.length} {rows.length === 1 ? 'position' : 'positions'}
          {vacant > 0 && <span className="text-ink2"> · {vacant} vacant</span>}
        </span>
      </button>
      <div id={bodyId} hidden={!open} className="pb-4">
        {rows.map(({ node: n, depth }) => (
          <div
            key={n.id}
            className="border-t border-hairline py-2"
            style={{ marginLeft: depth * 16 }}
          >
            <div className="kicker text-ink">{n.title}</div>
            <div className="mt-1">
              <PositionMembers node={n} onMemberClick={onMemberClick} />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function MobilePositionList({
  root,
  hideVacant,
  commandChainOnly,
  onMemberClick,
}: {
  root: OrgChartNode
  hideVacant: boolean
  commandChainOnly: boolean
  onMemberClick: (capid: number) => void
}) {
  const groups = visibleChildrenOf(root, hideVacant, commandChainOnly)
  return (
    <div data-testid="orgchart-mobile-list" className="lg:hidden">
      <div className="border-t border-hairline py-3.5">
        <div className="kicker text-ink">{root.title}</div>
        <div className="mt-1">
          <PositionMembers node={root} onMemberClick={onMemberClick} />
        </div>
      </div>
      {groups.map(child => (
        <PositionGroup
          key={child.id}
          node={child}
          hideVacant={hideVacant}
          commandChainOnly={commandChainOnly}
          onMemberClick={onMemberClick}
        />
      ))}
      {groups.length === 0 && (
        <p className="border-t border-hairline py-3 text-sm text-ink2">
          No subordinate positions in view with the current filters.
        </p>
      )}
    </div>
  )
}

// --- Member profile modal ---

function ProfileField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="kicker text-ink">{label}</div>
      <div className="text-sm text-ink">{value ?? <span className="text-muted">n/a</span>}</div>
    </div>
  )
}

const CADET_STATE_TONES: Record<string, 'green' | 'blue' | 'amber' | 'slate' | 'indigo'> = {
  SPAATZ_COMPLETE: 'indigo',
  READY: 'green',
  TIME_PENDING: 'amber',
  NEARLY_READY: 'amber',
  IN_PROGRESS: 'blue',
  NOT_STARTED: 'slate',
}

function MemberProfileModal({
  capid,
  orgNameOf,
  onClose,
}: {
  capid: number | null
  orgNameOf: (orgid: number) => string | null
  onClose: () => void
}) {
  const profileQ = useQuery<MemberProfileResponse, ApiError>({
    queryKey: ['member', capid],
    queryFn: () => apiFetch<MemberProfileResponse>(`/api/members/${capid}`),
    enabled: capid !== null,
    staleTime: 60_000,
  })
  const p = profileQ.data

  return (
    <Modal
      open={capid !== null}
      onClose={onClose}
      size="lg"
      title={
        p ? (
          <span className="flex items-center gap-2">
            {p.rank} {p.fullName}
            <Badge tone="slate">CAPID {p.capid}</Badge>
          </span>
        ) : (
          `Member ${capid ?? ''}`
        )
      }
    >
      {profileQ.isPending && (
        <div className="flex justify-center py-8">
          <Spinner label="Loading member profile..." />
        </div>
      )}
      {profileQ.error && (
        <Banner kind={profileQ.error.status === 404 ? 'warn' : 'error'}>
          {profileQ.error.status === 404
            ? `No computed profile for CAPID ${capid}. The member may be outside the ingested scope or excluded by member-type settings.`
            : `Could not load the member profile (${profileQ.error.status || 'network'}): ${profileQ.error.message}`}
        </Banner>
      )}
      {p && (
        <div className="space-y-4" data-testid="member-profile">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={p.isCadetScope ? 'indigo' : 'blue'}>{p.memberType}</Badge>
            {p.isSeniorScope && p.currentLevel && <Badge tone="blue">Level: {p.currentLevel}</Badge>}
            {p.isCadetScope && p.phase && <Badge tone="indigo">Phase {p.phase}</Badge>}
            {p.promotable && <Badge tone="green">Promotable</Badge>}
            {p.cadetState && (
              <Badge tone={CADET_STATE_TONES[p.cadetState] ?? 'slate'}>
                {p.cadetState.replaceAll('_', ' ')}
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <ProfileField label="Unit" value={orgNameOf(p.orgid) ?? `Org ${p.orgid}`} />
            <ProfileField label="Joined" value={p.joined} />
            <ProfileField label="Expires" value={p.expiration} />
            <ProfileField label="Rank date" value={p.rankDate} />
            <ProfileField label="Age" value={p.age !== null ? String(p.age) : null} />
            <ProfileField
              label="Email"
              value={
                p.email ? (
                  <span className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-muted" aria-hidden />
                    <span className="break-all">{p.email}</span>
                    {p.doNotContact && <Badge tone="red">do not contact</Badge>}
                  </span>
                ) : null
              }
            />
          </div>

          <div>
            <div className="kicker mb-1 text-ink">Emergency Services</div>
            <div className="flex flex-wrap gap-2">
              <Badge tone="green">Active {p.esSummary.counts.active}</Badge>
              <Badge tone="blue">Training {p.esSummary.counts.training}</Badge>
              <Badge tone="red">Expired {p.esSummary.counts.expired}</Badge>
              <Badge tone="amber">Expiring soon {p.esExpiringCount}</Badge>
            </div>
          </div>

          {p.restricted && (
            <div className="rounded-md border border-hairline p-3">
              <div className="kicker mb-2 flex items-center gap-1.5 text-ink">
                <ShieldAlert className="h-3.5 w-3.5 text-ink2" aria-hidden /> Restricted (admin
                only)
              </div>
              <div className="grid grid-cols-2 gap-3">
                <ProfileField label="Date of birth" value={p.restricted.dob} />
                <ProfileField label="Parent email" value={p.restricted.parentEmail} />
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

export default function OrgChart() {
  const orgsQ = useOrgs()
  const { scope } = useOrgScope()
  const orgid = scope.orgid ?? orgsQ.data?.anchorOrgid ?? null

  // Hide Vacant defaults ON; the URL flag stores the inverted choice so the
  // default needs no query param.
  const [showVacant, setShowVacant] = useFlagParam('showVacant')
  const hideVacant = !showVacant
  const [commandChainOnly, setCommandChainOnly] = useFlagParam('commandChain')

  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const [profileCapid, setProfileCapid] = useState<number | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [exportingPng, setExportingPng] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  // canvasRef is the overflow-auto scroll container; contentRef is the inner
  // full-width node that is actually captured for export (Deliverable 1).
  const canvasRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  const chartQ = useQuery<OrgChartResponse, ApiError>({
    queryKey: ['orgchart', orgid, scope.descendants],
    queryFn: () =>
      apiFetch<OrgChartResponse>(
        `/api/orgs/${orgid}/orgchart${scope.descendants ? '?descendants=1' : ''}`,
      ),
    enabled: orgid !== null,
    staleTime: 60_000,
  })

  const root = chartQ.data?.orgchart ?? null
  const allIds = useMemo(() => (root ? collectNodeIds(root) : []), [root])

  useEffect(() => {
    setExpanded(new Set(allIds))
  }, [allIds])

  const orgName = useMemo(() => {
    if (orgid === null || !orgsQ.data) return null
    return findOrgName(orgsQ.data.tree, orgid)
  }, [orgsQ.data, orgid])
  const displayOrgName = orgName ?? (orgid !== null ? `Org ${orgid}` : 'Unit')

  const fullyExpanded = allIds.length > 0 && expanded.size >= allIds.length
  const toggleNode = (id: string) => {
    setExpanded(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const toggleExpandAll = () => {
    setExpanded(fullyExpanded ? new Set() : new Set(allIds))
  }

  // The desktop canvas is display:none below lg, so its content node then has
  // no layout box and would capture as a blank image. Detect that up front.
  const chartCapturable = () => {
    const node = contentRef.current
    return node !== null && node.scrollWidth > 0 && node.offsetParent !== null
  }

  const captureChart = async (): Promise<HTMLCanvasElement | null> => {
    const node = contentRef.current
    if (node === null || !chartCapturable()) return null
    // Fully expand first so the capture is the whole tree, not a collapsed view.
    if (!fullyExpanded) {
      setExpanded(new Set(allIds))
      await new Promise<void>(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      )
    }
    return captureChartCanvas(node)
  }

  const onExportPng = async () => {
    setExportError(null)
    if (!chartCapturable()) {
      setExportError(
        'The chart image needs the desktop chart, which is hidden on narrow screens. Widen the window (or use a larger display) and try again.',
      )
      return
    }
    setExportingPng(true)
    try {
      const canvas = await captureChart()
      if (canvas === null) throw new Error('chart node was not available to capture')
      downloadDataUrl(
        canvas.toDataURL('image/png'),
        `${slugify(displayOrgName)}-org-chart-${new Date().toISOString().slice(0, 10)}.png`,
      )
    } catch (err) {
      setExportError(
        `PNG export failed: ${err instanceof Error ? err.message : String(err)}. Try the PDF export instead.`,
      )
    } finally {
      setExportingPng(false)
    }
  }

  const onExportPdf = async () => {
    if (root === null) return
    setExportError(null)
    setExportingPdf(true)
    try {
      let image: ChartImage | null = null
      const canvas = await captureChart()
      if (canvas !== null) {
        image = {
          dataUrl: canvas.toDataURL('image/png'),
          width: canvas.width,
          height: canvas.height,
        }
      }
      await exportChartPdf(
        root,
        displayOrgName,
        scope.descendants,
        hideVacant,
        commandChainOnly,
        image,
      )
    } catch (err) {
      setExportError(`PDF export failed: ${err instanceof Error ? err.message : String(err)}.`)
    } finally {
      setExportingPdf(false)
    }
  }

  // Chart header band (Deliverable 3): captured into the PNG/PDF, so the image
  // carries a title, filter summary, and generated date.
  const filterParts = [hideVacant ? 'Vacant hidden' : 'Vacant shown']
  if (commandChainOnly) filterParts.push('Command chain only')
  const filterSummary = filterParts.join(' / ')
  const generatedLabel = new Date().toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  const allInViewVacant = root !== null && hideVacant && root.vacant

  return (
    <div className="space-y-4">
      <PageHeader
        title="Org Chart"
        subtitle={`Duty position chart for ${displayOrgName}${scope.descendants ? ' including sub-units' : ''}`}
      />

      <div className="flex flex-col gap-3 border-y border-hairline py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <Network className="h-4 w-4 text-ink2" aria-hidden />
          <h2 className="kicker whitespace-nowrap text-ink">Organizational Chart</h2>
        </div>
        <div className="flex w-full flex-wrap items-center justify-start gap-2 sm:gap-3 lg:justify-end">
          <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              data-testid="orgchart-toggle-hide-vacant"
              checked={hideVacant}
              onChange={e => setShowVacant(!e.target.checked)}
              className="rounded accent-symbol"
            />
            <span>Hide Vacant Positions</span>
          </label>
          <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              data-testid="orgchart-toggle-command-chain"
              checked={commandChainOnly}
              onChange={e => setCommandChainOnly(e.target.checked)}
              className="rounded accent-symbol"
            />
            <span>Command Chain Only</span>
          </label>
          <Button
            variant="secondary"
            className="hidden lg:inline-flex"
            data-testid="orgchart-expand-all"
            onClick={toggleExpandAll}
            disabled={root === null}
          >
            {fullyExpanded ? (
              <ChevronUp className="h-3 w-3" aria-hidden />
            ) : (
              <ChevronDown className="h-3 w-3" aria-hidden />
            )}
            {fullyExpanded ? 'Collapse All' : 'Expand All'}
          </Button>
          <div className="hidden h-6 w-px bg-hairline lg:block" aria-hidden />
          <Button
            variant="secondary"
            className="hidden lg:inline-flex"
            data-testid="orgchart-export-png"
            onClick={() => void onExportPng()}
            disabled={root === null || exportingPng}
          >
            {exportingPng ? <Spinner /> : <Image className="h-4 w-4" aria-hidden />} PNG
          </Button>
          <Button
            variant="secondary"
            data-testid="orgchart-export-pdf"
            onClick={() => void onExportPdf()}
            disabled={root === null || exportingPdf}
          >
            {exportingPdf ? <Spinner /> : <FileDown className="h-4 w-4" aria-hidden />} PDF
          </Button>
        </div>
      </div>

      {exportError && <Banner kind="error">{exportError}</Banner>}

      {chartQ.isPending && orgid !== null && (
        <div className="flex justify-center py-16">
          <Spinner label="Loading org chart..." />
        </div>
      )}

      {orgid === null && orgsQ.isPending && (
        <div className="flex justify-center py-16">
          <Spinner label="Resolving unit scope..." />
        </div>
      )}

      {orgid === null && orgsQ.error && (
        <Banner kind="error">
          Could not resolve the unit scope from /api/orgs ({orgsQ.error.status || 'network'}):{' '}
          {orgsQ.error.message}
        </Banner>
      )}

      {chartQ.error && (
        <Banner
          kind="error"
          action={
            <Button variant="secondary" onClick={() => void chartQ.refetch()}>
              <RefreshCw className="h-3 w-3" aria-hidden /> Retry
            </Button>
          }
        >
          Could not load the org chart ({chartQ.error.status || 'network'}): {chartQ.error.message}
        </Banner>
      )}

      {chartQ.data && root === null && (
        <EmptyState
          icon={Network}
          title="No organization data available"
          message="The server returned no org chart for this scope."
          diagnostic={`GET /api/orgs/${orgid}/orgchart descendants=${scope.descendants ? '1' : '0'} returned orgchart: null`}
        />
      )}

      {root && allInViewVacant && (
        <EmptyState
          icon={Check}
          title="Every position in view is vacant"
          message="Uncheck Hide Vacant Positions to see the position structure."
          diagnostic={`root node '${root.id}' is vacant with hideVacant=1`}
        />
      )}

      {root && !allInViewVacant && (
        <>
          <div
            ref={canvasRef}
            data-testid="orgchart-canvas"
            className="hidden min-h-[400px] overflow-auto border-t border-hairline bg-paper px-3 pb-6 pt-6 sm:min-h-[600px] sm:px-6 sm:pb-10 sm:pt-10 lg:block lg:px-10"
          >
            <div ref={contentRef} className="inline-block min-w-full">
              <div
                data-testid="orgchart-header-band"
                className="mb-6 rounded-md bg-symbol px-4 py-3 text-paper"
              >
                <div className="font-display text-lg font-semibold leading-tight">
                  {displayOrgName}
                  {scope.descendants ? ' (including sub-units)' : ''}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span>{filterSummary}</span>
                  <span aria-hidden>·</span>
                  <span>Generated {generatedLabel}</span>
                </div>
              </div>
              <div className="flex flex-col items-center">
                <ChartNode
                  node={root}
                  hideVacant={hideVacant}
                  commandChainOnly={commandChainOnly}
                  expanded={expanded}
                  onToggle={toggleNode}
                  onMemberClick={setProfileCapid}
                />
              </div>
            </div>
          </div>

          <MobilePositionList
            root={root}
            hideVacant={hideVacant}
            commandChainOnly={commandChainOnly}
            onMemberClick={setProfileCapid}
          />
        </>
      )}

      <MemberProfileModal
        capid={profileCapid}
        orgNameOf={id => (orgsQ.data ? findOrgName(orgsQ.data.tree, id) : null)}
        onClose={() => setProfileCapid(null)}
      />
    </div>
  )
}
