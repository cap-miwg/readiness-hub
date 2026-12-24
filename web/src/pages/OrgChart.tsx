import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Ref } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  FileDown,
  Image,
  Network,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import type { OrgChartResponse, OrgTreeNode } from '@shared/contracts'

type OrgChartNode = NonNullable<OrgChartResponse['orgchart']>
import { ApiError, apiFetch, useOrgs } from '../api/client'
import { useFlagParam, useOrgScope } from '../lib/urlState'
import {
  Banner,
  Button,
  EmptyState,
  ExpandCollapseAllControl,
  Spinner,
} from '../components/ui'
import MemberProfileModal from '../features/members/MemberProfileModal'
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

// These source nodes collect people; they are not individual duty positions.
const MEMBER_COLLECTION_IDS = new Set(['additional_members', 'other_staff', 'flight_officers', 'flight_enlisted'])
function isDutyPosition(node: OrgChartNode): boolean {
  return node.type !== 'grouping' && !MEMBER_COLLECTION_IDS.has(node.id)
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

// The export-only copy of the title band, mounted inside the captured node.
const EXPORT_BAND_SELECTOR = '[data-testid="orgchart-export-band"]'

/** Resolve after React has had two frames to commit a pending state change. */
function afterNextPaint(): Promise<void> {
  return new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  )
}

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

/**
 * The chart's title band: unit name, active filters, generated date.
 *
 * Rendered twice, never at the same time in the same place. The live copy sits
 * ABOVE the horizontally scrolled canvas so it always reads at the window's
 * left edge (inside the canvas it is a child of the 37,000px-wide content node,
 * so a Wing tree recentred on the root parks its text at x = -17,750). The
 * export copy is mounted inside the captured content node only while a PNG/PDF
 * capture is running, so the exported image still carries the title.
 */
function ChartHeaderBand({
  testId,
  className,
  title,
  filterSummary,
  generatedLabel,
}: {
  testId: string
  className?: string
  title: string
  filterSummary: string
  generatedLabel: string
}) {
  return (
    <div
      data-testid={testId}
      className={clsx('rounded-md bg-symbol px-4 py-3 text-paper', className)}
    >
      <div className="font-display text-lg font-semibold leading-tight">{title}</div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
        <span>{filterSummary}</span>
        <span aria-hidden>·</span>
        <span>Generated {generatedLabel}</span>
      </div>
    </div>
  )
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
  boxRef,
}: {
  node: OrgChartNode
  hideVacant: boolean
  commandChainOnly: boolean
  expanded: ReadonlySet<string>
  onToggle: (id: string) => void
  onMemberClick: (capid: number) => void
  boxRef?: Ref<HTMLDivElement>
}) {
  const children = visibleChildrenOf(node, hideVacant, commandChainOnly)
  const hasChildren = children.length > 0
  const isCollapsed = !expanded.has(node.id)
  // Command-chain emphasis via weight, never color (approved page grammar).
  const isChain = isCommandChainNode(node)
  // A grouping node (Commander's Staff) is a header-only container: no member
  // list, no vacant chip (v1 ComponentsOrgNode.html isGroupingNode).
  const isGrouping = node.type === 'grouping'

  // The whole header is the expand/collapse target, not the chevron alone: on a
  // Wing-sized tree this is the primary navigation control.
  const headerClass = clsx(
    'flex min-h-12 w-full items-center justify-center gap-2 px-4 py-3 text-center',
    isChain ? 'bg-symbol text-paper' : isGrouping ? 'bg-ink text-paper' : 'bg-sunken text-ink',
    !isGrouping && 'border-b border-hairline',
  )
  const headerTitle = (
    <span
      className={clsx(
        'flex-1 whitespace-normal text-center leading-snug',
        isGrouping ? 'kicker text-paper' : 'font-display text-base font-semibold',
      )}
    >
      {node.title}
    </span>
  )

  return (
    <div className="mx-2 my-1 flex flex-col items-center">
      <div
        ref={boxRef}
        data-testid={`orgchart-node-${node.id}`}
        className={clsx("relative z-10 mb-4 w-60 overflow-hidden rounded-xl border bg-paper shadow-panel", isChain ? "border-symbol" : "border-hairline")}
      >
        {hasChildren ? (
          <button
            type="button"
            data-testid={`orgchart-node-toggle-${node.id}`}
            onClick={() => onToggle(node.id)}
            aria-expanded={!isCollapsed}
            title={node.title}
            className={clsx(
              headerClass,
              'transition-opacity hover:opacity-90 focus-visible:outline-offset-[-2px]',
            )}
          >
            {headerTitle}
            {isCollapsed ? (
              <ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
            ) : (
              <ChevronUp className="h-4 w-4 shrink-0" aria-hidden />
            )}
          </button>
        ) : (
          <div className={headerClass} title={node.title}>
            {headerTitle}
          </div>
        )}
        {!isGrouping && (
        <div className="flex min-h-16 flex-col justify-center px-3 py-2">
          {node.members.length > 0 ? (
            node.members.map((m, i) => {
              const capid = m.capid
              return capid !== null ? (
                <button
                  key={`${capid}-${i}`}
                  type="button"
                  data-testid={`orgchart-member-${capid}`}
                  onClick={() => onMemberClick(capid)}
                  className="min-h-11 cursor-pointer rounded-md border-b border-hairline px-2 py-2 text-left text-sm font-medium text-ink transition-colors last:border-0 hover:bg-sunken"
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
            className="min-h-11 py-2 text-left text-sm font-medium text-symbol underline-offset-2 hover:underline"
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
  const positions = rows.filter(r => isDutyPosition(r.node))
  const vacant = positions.filter(r => r.node.members.length === 0).length
  const bodyId = `orgchart-group-${node.id}`

  return (
    <section className="overflow-hidden rounded-xl border border-hairline bg-paper">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-controls={bodyId}
        data-testid={`orgchart-group-toggle-${node.id}`}
        className="flex min-h-16 w-full flex-wrap items-center gap-x-3 gap-y-1 bg-sunken px-4 py-4 text-left"
      >
        <ChevronRight
          aria-hidden
          className={clsx('h-3.5 w-3.5 shrink-0 text-muted transition-transform', open && 'rotate-90')}
        />
        <span className="min-w-0 flex-1 font-display text-base font-semibold text-ink">
          {node.title}
        </span>
        <span className="tnum shrink-0 text-[13px] text-ink">
          {positions.length > 0 ? `${positions.length} ${positions.length === 1 ? 'position' : 'positions'}` : `${rows.reduce((count, row) => count + row.node.members.length, 0)} members`}
          {vacant > 0 && <span className="text-ink2"> · {vacant} vacant</span>}
        </span>
      </button>
      <div id={bodyId} hidden={!open} className="px-4 pb-4">
        {rows.map(({ node: n, depth }) => (
          <div
            key={n.id}
            className="border-t border-hairline py-2"
            style={{ marginLeft: Math.min(depth, 3) * 12 }}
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
    <div data-testid="orgchart-mobile-list" className="space-y-3 lg:hidden">
      <div className="flex items-center gap-2 pb-1"><Users className="h-5 w-5 text-ink2" aria-hidden /><h2 className="font-display text-2xl font-semibold text-ink">Position directory</h2></div>
      <div className="rounded-xl border border-symbol bg-paper px-4 py-4">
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
  const [search, setSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [exportingPng, setExportingPng] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [fitWidth, setFitWidth] = useState(false)
  const [fitBox, setFitBox] = useState<{ width: number; height: number; scale: number } | null>(null)
  const [overflow, setOverflow] = useState({ left: false, right: false, visiblePct: 100 })
  // True only for the duration of a PNG/PDF capture: it mounts the title band
  // inside the captured content node (see ChartHeaderBand).
  const [capturing, setCapturing] = useState(false)
  // canvasRef is the overflow-auto scroll container; contentRef is the inner
  // full-width node that is actually captured for export (Deliverable 1);
  // treeRef is the tree itself, measured at natural size for Fit to Width.
  const canvasRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const treeRef = useRef<HTMLDivElement>(null)
  const rootBoxRef = useRef<HTMLDivElement>(null)
  // Whether the root box was on screen the last time the canvas was measured:
  // on scroll, or right after a centring. Expanding a node relays the tree out
  // before any effect can run, so this ref is the only record of where the root
  // stood *before* the change, which is what tells "this expansion pushed the
  // root off screen" apart from "the reader had already scrolled away from it".
  const rootWasInViewRef = useRef(true)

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
  const scopePositions = useMemo(() => root ? flattenVisible(root, false, false).filter(row => isDutyPosition(row.node)) : [], [root])
  const staffed = scopePositions.filter(row => row.node.members.length > 0).length
  const vacancies = scopePositions.length - staffed
  const searchQuery = search.trim().toLocaleLowerCase()
  const searchResults = useMemo(() => {
    if (!root || !searchQuery) return []
    return flattenVisible(root, hideVacant, commandChainOnly).flatMap(({ node, depth }) => {
      if (node.type === 'grouping' || (hideVacant && node.vacant)) return []
      if (node.title.toLocaleLowerCase().includes(searchQuery)) return [{ node, depth }]
      const members = node.members.filter(member =>
        [member.display, String(member.capid ?? '')].some(value => value.toLocaleLowerCase().includes(searchQuery)),
      )
      return members.length > 0 ? [{ node: { ...node, members }, depth }] : []
    })
  }, [root, hideVacant, commandChainOnly, searchQuery])
  useEffect(() => { setSearch('') }, [orgid, scope.descendants])

  useEffect(() => {
    setExpanded(new Set(allIds))
  }, [allIds])

  const orgName = useMemo(() => {
    if (orgid === null || !orgsQ.data) return null
    return findOrgName(orgsQ.data.tree, orgid)
  }, [orgsQ.data, orgid])
  const displayOrgName = orgName ?? (orgid !== null ? `Org ${orgid}` : 'Unit')

  const fullyExpanded = allIds.length > 0 && expanded.size >= allIds.length
  // Expand all / Collapse all rebuild the geometry of the whole tree, so
  // whatever the reader had scrolled out to is gone either way. Treat them as
  // view resets: clear the "reader is off reading a branch" anchor so the
  // effect below always puts the root back under the eye afterwards.
  const onExpandAll = () => {
    rootWasInViewRef.current = true
    setExpanded(new Set(allIds))
  }
  const onCollapseAll = () => {
    rootWasInViewRef.current = true
    setExpanded(new Set())
  }
  const toggleNode = (id: string) => {
    setExpanded(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // A Wing tree is far wider than the window and the root sits in the middle of
  // it, so scrollLeft 0 opens on blank canvas with the commander off-screen.
  // Put the root under the eye first, then report which way content is hidden.
  const updateOverflow = useCallback(() => {
    const canvas = canvasRef.current
    if (canvas === null) return
    const max = canvas.scrollWidth - canvas.clientWidth
    const left = canvas.scrollLeft > 4
    const right = max - canvas.scrollLeft > 4
    // How much of the tree's width the window shows. This is a layout fact, not
    // a scroll position, so it stays constant while scrolling and the guard
    // below keeps a 37,000px tree from re-rendering on every scroll frame.
    const visiblePct =
      canvas.scrollWidth > 0
        ? Math.max(1, Math.min(100, Math.round((canvas.clientWidth / canvas.scrollWidth) * 100)))
        : 100
    setOverflow(prev =>
      prev.left === left && prev.right === right && prev.visiblePct === visiblePct
        ? prev
        : { left, right, visiblePct },
    )
  }, [])

  const centerOnRoot = useCallback(() => {
    const canvas = canvasRef.current
    const box = rootBoxRef.current
    if (canvas === null || box === null) return
    const max = canvas.scrollWidth - canvas.clientWidth
    if (max <= 0) return
    const canvasRect = canvas.getBoundingClientRect()
    const boxRect = box.getBoundingClientRect()
    const center = boxRect.left - canvasRect.left + canvas.scrollLeft + boxRect.width / 2
    canvas.scrollLeft = Math.max(0, Math.min(max, center - canvas.clientWidth / 2))
  }, [])

  // Horizontal only: the root sits at the top of the tree, so the axis that
  // hides it is the one the centring controls. Half the box has to be inside
  // the canvas viewport to count as visible, so a sliver still reads as gone.
  const rootInView = useCallback(() => {
    const canvas = canvasRef.current
    const box = rootBoxRef.current
    if (canvas === null || box === null) return true
    const canvasRect = canvas.getBoundingClientRect()
    const boxRect = box.getBoundingClientRect()
    if (boxRect.width === 0) return true
    const shown =
      Math.min(boxRect.right, canvasRect.right) - Math.max(boxRect.left, canvasRect.left)
    return shown >= boxRect.width / 2
  }, [])

  const syncRootInView = useCallback(() => {
    rootWasInViewRef.current = rootInView()
  }, [rootInView])

  const onCanvasScroll = useCallback(() => {
    updateOverflow()
    syncRootInView()
  }, [syncRootInView, updateOverflow])

  // The manual counterpart to the automatic centring, and the only way back
  // from a branch 17,000px out once the reader has chosen to go there.
  const recenter = useCallback(() => {
    centerOnRoot()
    updateOverflow()
    syncRootInView()
  }, [centerOnRoot, syncRootInView, updateOverflow])

  const scrollCanvas = (direction: -1 | 1) => {
    const canvas = canvasRef.current
    if (canvas === null) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    canvas.scrollBy({
      left: direction * canvas.clientWidth * 0.8,
      behavior: reduceMotion ? 'auto' : 'smooth',
    })
  }

  // offsetWidth/offsetHeight are layout values, so the tree still measures at
  // its natural size while the fitted transform is applied.
  const measureFit = useCallback(() => {
    const canvas = canvasRef.current
    const tree = treeRef.current
    if (canvas === null || tree === null) return
    const style = window.getComputedStyle(canvas)
    const avail =
      canvas.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    const width = tree.offsetWidth
    const height = tree.offsetHeight
    if (avail <= 0 || width <= 0) return
    setFitBox({ width, height, scale: Math.min(1, avail / width) })
  }, [])

  useEffect(() => {
    if (root === null) return
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        centerOnRoot()
        updateOverflow()
        syncRootInView()
      })
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [root, hideVacant, commandChainOnly, fitWidth, centerOnRoot, syncRootInView, updateOverflow])

  // Expanding and collapsing changes the tree's width, which moves the root:
  // "Expand all" on a Wing tree takes the canvas from 1,352px to ~37,000px and
  // leaves the commander ~18,500px to the left of a viewport still sitting at
  // scrollLeft 0, which is the blank-canvas failure the centring above exists
  // to prevent. Recentre when that happens, and only then: chasing the root on
  // every toggle would yank a reader who has deliberately scrolled out to a far
  // branch back to the top the moment they opened a node there.
  useEffect(() => {
    if (root === null) return
    const wasInView = rootWasInViewRef.current
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        if (wasInView && !rootInView()) {
          centerOnRoot()
          updateOverflow()
        }
        syncRootInView()
      })
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [expanded, root, centerOnRoot, rootInView, syncRootInView, updateOverflow])

  useEffect(() => {
    if (!fitWidth) {
      setFitBox(null)
      return
    }
    const raf = requestAnimationFrame(measureFit)
    return () => cancelAnimationFrame(raf)
  }, [fitWidth, root, expanded, hideVacant, commandChainOnly, measureFit])

  useEffect(() => {
    const raf = requestAnimationFrame(updateOverflow)
    return () => cancelAnimationFrame(raf)
  }, [expanded, fitBox, updateOverflow])

  useEffect(() => {
    const onResize = () => {
      updateOverflow()
      if (fitWidth) measureFit()
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [fitWidth, measureFit, updateOverflow])

  const fitScale = fitWidth && fitBox !== null ? fitBox.scale : 1
  const fitDisabled = root === null || (!fitWidth && !overflow.left && !overflow.right)

  // The desktop canvas is display:none below lg, so its content node then has
  // no layout box and would capture as a blank image. Detect that up front.
  const chartCapturable = () => {
    const node = contentRef.current
    return node !== null && node.scrollWidth > 0 && node.offsetParent !== null
  }

  const captureChart = async (): Promise<HTMLCanvasElement | null> => {
    const node = contentRef.current
    if (node === null || !chartCapturable()) return null
    // Fully expand first so the capture is the whole tree, not a collapsed
    // view, and drop back to natural size so the export is never the shrunken
    // fitted rendering. `capturing` mounts the title band inside this node so
    // the image keeps its heading now that the live band lives outside it.
    if (!fullyExpanded) setExpanded(new Set(allIds))
    if (fitWidth) setFitWidth(false)
    setCapturing(true)
    await afterNextPaint()
    // Do not photograph the node until the band has actually landed in it, or
    // the export would silently lose its heading.
    for (let i = 0; i < 3 && node.querySelector(EXPORT_BAND_SELECTOR) === null; i += 1) {
      await afterNextPaint()
    }
    try {
      return await captureChartCanvas(node)
    } finally {
      setCapturing(false)
      if (fitWidth) setFitWidth(true)
    }
  }

  const onExportPng = async () => {
    if (exportingPng) return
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
    if (root === null || exportingPdf) return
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

  // Chart header band (Deliverable 3): title, filter summary, generated date,
  // shown above the canvas and re-mounted inside it for the PNG/PDF capture.
  const filterParts = [hideVacant ? 'Vacant hidden' : 'Vacant shown']
  if (commandChainOnly) filterParts.push('Command chain only')
  const filterSummary = filterParts.join(' / ')
  const generatedLabel = new Date().toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  const bandTitle = `${displayOrgName}${scope.descendants ? ' (including sub-units)' : ''}`

  // A Wing tree is ~27x the window's width, and the canvas is as tall as the
  // tree, so neither the native horizontal scrollbar (at y 6,560) nor an
  // edge-centred arrow (at y 3,548) is ever on screen. State the hidden extent
  // in words and pin the controls under the app header instead.
  const overflowing = overflow.left || overflow.right
  const hiddenDirection =
    overflow.left && overflow.right
      ? 'More positions continue to the left and right.'
      : overflow.right
        ? 'More positions continue to the right.'
        : 'More positions continue to the left.'

  const allInViewVacant = root !== null && hideVacant && root.vacant

  return (
    <div className="space-y-6">
      <header className="grid gap-6 border-b border-hairline pb-6 xl:grid-cols-[minmax(0,1fr)_minmax(340px,0.7fr)] xl:items-end">
        <div>
          <p className="kicker mb-3 text-ink2">People &amp; Positions</p>
          <h1 className="font-display text-[42px] font-semibold leading-none tracking-tight text-ink">Org Chart</h1>
          <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink2">Explore the people, responsibilities, and reporting relationships that keep your unit moving.</p>
          <p className="mt-3 text-sm font-medium text-ink">{displayOrgName}{scope.descendants ? ' · Including sub-units' : ' · Selected unit'}</p>
        </div>
        {root && <div data-testid="orgchart-staffing-summary" className="rounded-xl border border-hairline bg-paper px-5 py-4">
          <dl className="grid grid-cols-3 gap-4">
            {([['Positions', scopePositions.length], ['Staffed', staffed], ['Unfilled', vacancies]] as const).map(([label, value]) => <div key={label}>
              <dt className="text-xs font-medium text-ink2">{label}</dt>
              <dd className="tnum mt-1 font-display text-4xl font-semibold text-ink">{value}</dd>
            </div>)}
          </dl>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden><div className="h-full bg-symbol" style={{ width: `${scopePositions.length ? staffed / scopePositions.length * 100 : 0}%` }} /></div>
          <p className="mt-2 text-xs text-ink2">Charted duty positions, before view filters.</p>
        </div>}
      </header>

      <div className="rounded-xl border border-hairline bg-paper p-4 sm:p-5">
        <label htmlFor="orgchart-search" className="mb-2 block font-display text-lg font-semibold text-ink">Find a person or position</label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-muted" aria-hidden />
          <input ref={searchRef} id="orgchart-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name, CAPID, or duty position" className="min-h-12 w-full rounded-lg border border-hairline bg-sunken pl-10 pr-12 text-sm text-ink placeholder:text-muted focus:border-symbol focus:outline-none [&::-webkit-search-cancel-button]:hidden" />
          {search && <button type="button" aria-label="Clear position search" onClick={() => { setSearch(''); searchRef.current?.focus() }} className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-md text-ink2 hover:bg-paper"><X className="h-4 w-4" aria-hidden /></button>}
        </div>
        {searchQuery && <section aria-label="Position search results" className="mt-4">
          <p role="status" className="mb-3 text-sm text-ink2">{searchResults.length} matching {searchResults.length === 1 ? 'result' : 'results'} within the current chart filters.</p>
          {searchResults.length > 0 ? <div className="max-h-96 overflow-y-auto rounded-lg border border-hairline">
            {searchResults.slice(0, 20).map(({ node }) => <div key={node.id} className="grid gap-1 border-b border-hairline px-4 py-3 last:border-0 sm:grid-cols-2 sm:gap-4">
              <div className="font-display text-base font-semibold text-ink">{node.title}</div>
              <PositionMembers node={node} onMemberClick={setProfileCapid} />
            </div>)}
          </div> : <p className="rounded-lg bg-sunken px-4 py-3 text-sm text-ink2">Try a different name or position, or adjust the chart filters below.</p>}
          {searchResults.length > 20 && <p className="mt-2 text-xs text-ink2">Showing the first 20 matches. Refine your search to narrow the list.</p>}
        </section>}
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-edge bg-paper p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Network className="h-4 w-4 text-ink2" aria-hidden />
          <h2 className="font-display text-xl font-semibold text-ink">Build your view</h2>
          <span className="ml-auto hidden text-xs text-ink2 lg:inline">Select a person to open their record</span>
        </div>
        <div className="flex w-full flex-wrap items-center justify-start gap-2 sm:gap-3 lg:justify-start">
          <label className="flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-md border border-hairline px-3 text-sm text-ink hover:bg-sunken">
            <input
              type="checkbox"
              data-testid="orgchart-toggle-hide-vacant"
              checked={hideVacant}
              onChange={e => setShowVacant(!e.target.checked)}
              className="rounded accent-symbol"
            />
            <span>Hide Vacant Positions</span>
          </label>
          <label className="flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-md border border-hairline px-3 text-sm text-ink hover:bg-sunken">
            <input
              type="checkbox"
              data-testid="orgchart-toggle-command-chain"
              checked={commandChainOnly}
              onChange={e => setCommandChainOnly(e.target.checked)}
              className="rounded accent-symbol"
            />
            <span>Command Chain Only</span>
          </label>
          <label
            className={clsx(
              'hidden min-h-11 select-none items-center gap-2 rounded-md border border-hairline px-3 text-sm text-ink lg:flex',
              fitDisabled ? 'cursor-default opacity-50' : 'cursor-pointer',
            )}
          >
            <input
              type="checkbox"
              data-testid="orgchart-toggle-fit-width"
              checked={fitWidth}
              onChange={e => setFitWidth(e.target.checked)}
              disabled={fitDisabled}
              className="rounded accent-symbol"
            />
            <span>Fit to Width</span>
          </label>
          <ExpandCollapseAllControl
            className="hidden lg:inline-flex"
            onExpandAll={onExpandAll}
            onCollapseAll={onCollapseAll}
            disabled={root === null}
          />
          <div className="hidden h-6 w-px bg-hairline lg:block" aria-hidden />
          <Button
            variant="secondary"
            data-testid="orgchart-export-png"
            onClick={() => void onExportPng()}
            disabled={root === null}
            aria-disabled={exportingPng || undefined}
            aria-busy={exportingPng || undefined}
            className="hidden aria-disabled:opacity-50 lg:inline-flex"
          >
            {exportingPng ? <Spinner /> : <Image className="h-4 w-4" aria-hidden />} PNG
          </Button>
          <Button
            variant="secondary"
            data-testid="orgchart-export-pdf"
            onClick={() => void onExportPdf()}
            disabled={root === null}
            aria-disabled={exportingPdf || undefined}
            aria-busy={exportingPdf || undefined}
            className="aria-disabled:opacity-50"
          >
            {exportingPdf ? <Spinner /> : <FileDown className="h-4 w-4" aria-hidden />} PDF
          </Button>
        </div>
        {hideVacant && <p className="text-xs text-ink2">Unfilled positions remain visible when they connect to staffed positions below.</p>}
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
          <div className="relative hidden overflow-hidden rounded-xl border border-edge bg-paper shadow-panel lg:block">
            <ChartHeaderBand
              testId="orgchart-header-band"
              className="rounded-none"
              title={bandTitle}
              filterSummary={filterSummary}
              generatedLabel={generatedLabel}
            />

            {overflowing && (
              <div
                data-testid="orgchart-overflow-bar"
                // 60px is the app header (3px accent + h-14 + 1px hairline), so
                // this bar parks directly under it and stays on screen for the
                // whole height of the canvas.
                className="sticky top-[60px] z-30 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-hairline bg-paper px-4 py-3"
              >
                <p className="min-w-0 flex-1 text-xs text-ink">
                  <span className="font-semibold">
                    About {overflow.visiblePct}% of this chart fits the window.
                  </span>{' '}
                  <span className="text-ink2">{hiddenDirection}</span>
                </p>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    variant="outline"
                    data-testid="orgchart-scroll-left"
                    onClick={() => scrollCanvas(-1)}
                    disabled={!overflow.left}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden /> Scroll left
                  </Button>
                  <Button variant="outline" data-testid="orgchart-recenter" onClick={recenter}>
                    <Crosshair className="h-4 w-4" aria-hidden /> Recenter
                  </Button>
                  <Button
                    variant="outline"
                    data-testid="orgchart-scroll-right"
                    onClick={() => scrollCanvas(1)}
                    disabled={!overflow.right}
                  >
                    Scroll right <ChevronRight className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </div>
            )}

            <div
              ref={canvasRef}
              data-testid="orgchart-canvas"
              onScroll={onCanvasScroll}
              className="min-h-[520px] max-h-[75vh] overflow-auto border-t border-hairline bg-sunken px-6 py-10 lg:px-10"
            >
              <div ref={contentRef} className="inline-block min-w-full">
                {capturing && (
                  <div aria-hidden>
                    <ChartHeaderBand
                      testId="orgchart-export-band"
                      className="mb-6"
                      title={bandTitle}
                      filterSummary={filterSummary}
                      generatedLabel={generatedLabel}
                    />
                  </div>
                )}
                <div
                  className={clsx(fitScale < 1 && 'overflow-hidden')}
                  style={
                    fitScale < 1 && fitBox !== null
                      ? { width: fitBox.width * fitScale, height: fitBox.height * fitScale }
                      : undefined
                  }
                >
                  <div
                    ref={treeRef}
                    className="mx-auto w-max"
                    style={
                      fitScale < 1
                        ? { transform: `scale(${fitScale})`, transformOrigin: 'top left' }
                        : undefined
                    }
                  >
                    <ChartNode
                      node={root}
                      hideVacant={hideVacant}
                      commandChainOnly={commandChainOnly}
                      expanded={expanded}
                      onToggle={toggleNode}
                      onMemberClick={setProfileCapid}
                      boxRef={rootBoxRef}
                    />
                  </div>
                </div>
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

      <MemberProfileModal capid={profileCapid} onClose={() => setProfileCapid(null)} />
    </div>
  )
}
