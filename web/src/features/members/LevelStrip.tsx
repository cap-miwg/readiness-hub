import clsx from 'clsx'
import type { SeniorLevelId, SeniorRow } from '@shared/contracts'
import { LEVEL_META, LEVEL_STATUS_META, levelProgressOf, type LevelStatusJson } from './shared'

/*
 * The per-member E&T level strip (v1's six-node indicator, reborn in Quiet
 * Authority tokens): six small nodes, one per level, each a glanceable graphic
 * of that level's state. Color is a verdict, so nothing here is green or amber:
 * completed reads as a solid Symbol Blue node, in-progress as a Symbol Blue
 * arc over a hairline track, planned/submitted work as an outlined node with a
 * Symbol Blue plan dot, and never-started as a faint muted outline. Each node
 * is a real button that opens the Level Detail modal.
 */

// A 24-unit SVG canvas; a radius-9 ring centered at (12, 12).
const VIEW = 24
const CX = 12
const CY = 12
const R = 9
const CIRC = 2 * Math.PI * R

function NodeGraphic({ status, percent }: { status: LevelStatusJson; percent: number }) {
  const common = { width: 22, height: 22, viewBox: `0 0 ${VIEW} ${VIEW}`, className: 'shrink-0' }

  if (status === 'completed') {
    return (
      <svg {...common} aria-hidden>
        <circle cx={CX} cy={CY} r={R} fill="var(--cap-symbol-blue)" />
        <path
          d="M8 12.3 l2.7 2.7 L16.2 9"
          fill="none"
          stroke="var(--paper)"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }

  if (status === 'in-progress') {
    const frac = Math.max(0, Math.min(1, percent / 100))
    const dash = frac * CIRC
    return (
      <svg {...common} aria-hidden>
        <circle cx={CX} cy={CY} r={R} fill="none" stroke="var(--hairline)" strokeWidth={2.5} />
        <circle
          cx={CX}
          cy={CY}
          r={R}
          fill="none"
          stroke="var(--cap-symbol-blue)"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${CIRC}`}
          transform={`rotate(-90 ${CX} ${CY})`}
        />
      </svg>
    )
  }

  if (status === 'ready' || status === 'pending') {
    // Planned / submitted work: an outlined Symbol Blue node with the plan dot.
    return (
      <svg {...common} aria-hidden>
        <circle cx={CX} cy={CY} r={R} fill="var(--paper)" stroke="var(--cap-symbol-blue)" strokeWidth={1.75} />
        <rect x={9.25} y={9.25} width={5.5} height={5.5} fill="var(--cap-symbol-blue)" />
      </svg>
    )
  }

  // not-started: a faint muted outline; the level was never recorded.
  return (
    <svg {...common} aria-hidden>
      <circle cx={CX} cy={CY} r={R} fill="none" stroke="var(--hairline)" strokeWidth={1.5} />
    </svg>
  )
}

export interface LevelStripProps {
  levelProgress: SeniorRow['levelProgress']
  /** Opens the Level Detail modal; when omitted the nodes render read-only. */
  onLevelClick?: (levelId: SeniorLevelId) => void
  /** CAPID of the row, used for the strip and per-node test ids. */
  capid?: number
}

export default function LevelStrip({ levelProgress, onLevelClick, capid }: LevelStripProps) {
  return (
    <div
      className="flex items-start gap-0.5"
      data-testid={capid !== undefined ? `senior-levelstrip-${capid}` : undefined}
    >
      {LEVEL_META.map(meta => {
        const p = levelProgressOf(levelProgress, meta.id)
        const status: LevelStatusJson = p?.status ?? 'not-started'
        const percent = p?.percent ?? 0
        const statusLabel = LEVEL_STATUS_META[status].label
        const pctText = status === 'in-progress' ? `, ${percent}%` : ''
        const taskText = p !== null && p.totalReq > 0 ? ` (${p.totalComp} of ${p.totalReq} tasks)` : ''
        const aria = `${meta.name}, ${statusLabel}${pctText}`
        const labelColor = status === 'not-started' ? 'text-muted' : 'text-ink2'

        const nodeLabel = (
          <span className={clsx('tnum font-display text-[10px] font-semibold leading-none', labelColor)}>
            {meta.label}
          </span>
        )

        if (onLevelClick === undefined) {
          return (
            <span
              key={meta.id}
              role="img"
              className="flex flex-col items-center gap-0.5 px-1.5"
              title={`${aria}${taskText}`}
              aria-label={aria}
            >
              <NodeGraphic status={status} percent={percent} />
              {nodeLabel}
            </span>
          )
        }

        return (
          <button
            key={meta.id}
            type="button"
            data-testid={`senior-levelnode-${capid ?? 'x'}-${meta.id}`}
            onClick={e => {
              // The row itself is clickable (opens the profile); a level node
              // must open the level modal instead of bubbling to the row.
              e.stopPropagation()
              onLevelClick(meta.id)
            }}
            title={`${aria}${taskText}. Click for detail.`}
            aria-label={aria}
            // Six nodes sit inside a row that is itself clickable, so each one
            // carries real padding to a 44px-tall target rather than an
            // overlay: overlapping overlays would steal the neighbour's taps.
            className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded px-1.5 transition-colors hover:bg-gray20"
          >
            <NodeGraphic status={status} percent={percent} />
            {nodeLabel}
          </button>
        )
      })}
    </div>
  )
}
