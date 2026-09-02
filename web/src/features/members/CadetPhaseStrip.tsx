import type { CadetRow } from '@shared/contracts'

/*
 * The per-cadet phase strip (v1's five-phase mental model, reborn in Quiet
 * Authority tokens): five small nodes, one per cadet program phase, each a
 * glanceable graphic of where the cadet is. Color is a verdict, so nothing here
 * is green or amber: a completed phase reads as a solid Symbol Blue node, the
 * current phase as an outlined Symbol Blue node, and a phase not yet reached as
 * a faint hairline outline. Roman labels I..V sit beneath. The strip is a
 * read-only graphic unless a caller opts in with `interactive`.
 *
 * Built from data already on the roster row (phase + promotion state), so it
 * needs no server change and surfaces no birthdate-derived signal.
 */

// A 24-unit SVG canvas; a radius-9 ring centered at (12, 12).
const VIEW = 24
const CX = 12
const CY = 12
const R = 9

type PhaseStatus = 'completed' | 'current' | 'later'

interface PhaseMeta {
  phase: number
  label: string
  name: string
}

// The five cadet program phases (CADET_PHASE_DEFS, roman-labeled for the strip).
const PHASE_STRIP_META: readonly PhaseMeta[] = [
  { phase: 1, label: 'I', name: 'Phase I (Learning)' },
  { phase: 2, label: 'II', name: 'Phase II (Leadership)' },
  { phase: 3, label: 'III', name: 'Phase III (Command)' },
  { phase: 4, label: 'IV', name: 'Phase IV (Executive)' },
  { phase: 5, label: 'V', name: 'Phase V (Spaatz)' },
]

const STATUS_LABEL: Record<PhaseStatus, string> = {
  completed: 'completed',
  current: 'current phase',
  later: 'not yet reached',
}

function NodeGraphic({ status }: { status: PhaseStatus }) {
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

  if (status === 'current') {
    // The current phase: an outlined Symbol Blue node with a small core dot.
    return (
      <svg {...common} aria-hidden>
        <circle cx={CX} cy={CY} r={R} fill="var(--paper)" stroke="var(--cap-symbol-blue)" strokeWidth={1.75} />
        <circle cx={CX} cy={CY} r={3.25} fill="var(--cap-symbol-blue)" />
      </svg>
    )
  }

  // later: a faint hairline outline; the phase has not been reached.
  return (
    <svg {...common} aria-hidden>
      <circle cx={CX} cy={CY} r={R} fill="none" stroke="var(--hairline)" strokeWidth={1.5} />
    </svg>
  )
}

/**
 * The cadet's current phase number from the roster row: phase '1'..'5', or 0
 * (a new cadet with no achievement) treated as working toward Phase I.
 */
function phaseNumberOf(row: Pick<CadetRow, 'phase'>): number {
  if (row.phase === null) return 0
  const n = parseInt(row.phase, 10)
  return Number.isFinite(n) ? n : 0
}

function statusFor(phase: number, current: number, spaatzComplete: boolean): PhaseStatus {
  if (spaatzComplete) return 'completed'
  if (current === 0) return phase === 1 ? 'current' : 'later'
  if (phase < current) return 'completed'
  if (phase === current) return 'current'
  return 'later'
}

export interface CadetPhaseStripProps {
  row: Pick<CadetRow, 'capid' | 'phase' | 'state'>
  /** Opens the member profile modal; honoured only when `interactive` is set. */
  onOpenProfile?: (capid: number) => void
  /**
   * Opt in to per-node buttons. The strip is a read-only graphic by default:
   * on the roster all five nodes fire the same action the row already does,
   * so they add nothing but five ways to mis-tap a 22px target.
   */
  interactive?: boolean
}

export default function CadetPhaseStrip({
  row,
  onOpenProfile,
  interactive = false,
}: CadetPhaseStripProps) {
  const openProfile = interactive ? onOpenProfile : undefined
  const current = phaseNumberOf(row)
  const spaatzComplete = row.state === 'SPAATZ_COMPLETE'
  const currentMeta = PHASE_STRIP_META.find(m => m.phase === Math.max(1, current))
  const summary = spaatzComplete
    ? 'Spaatz complete, all phases finished'
    : `Currently in ${currentMeta?.name ?? 'Phase I (Learning)'}`

  return (
    <div
      className="flex items-start gap-0.5"
      data-testid={`cadet-phasestrip-${row.capid}`}
    >
      {/* The sentence still reaches screen readers; the strip is the glance. */}
      <span className="sr-only">{summary}</span>
      {PHASE_STRIP_META.map(meta => {
        const status = statusFor(meta.phase, current, spaatzComplete)
        const aria = `${meta.name}, ${STATUS_LABEL[status]}`
        const labelColor = status === 'later' ? 'text-muted' : 'text-ink2'
        const node = (
          <>
            <NodeGraphic status={status} />
            <span
              className={`tnum font-display text-[10px] font-semibold leading-none ${labelColor}`}
            >
              {meta.label}
            </span>
          </>
        )

        if (openProfile === undefined) {
          return (
            <span
              key={meta.phase}
              role="img"
              className="flex flex-col items-center gap-0.5 px-1.5"
              title={aria}
              aria-label={aria}
            >
              {node}
            </span>
          )
        }

        return (
          <button
            key={meta.phase}
            type="button"
            data-testid={`cadet-phasenode-${row.capid}-${meta.phase}`}
            onClick={e => {
              // The row itself opens the profile; keep the node from firing the
              // row handler twice by stopping here and opening it directly.
              e.stopPropagation()
              openProfile(row.capid)
            }}
            title={`${aria}. Click for profile.`}
            aria-label={aria}
            // Real padding to a 44px-tall target rather than an overlay: five
            // packed nodes would otherwise steal each other's taps.
            className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded px-1.5 transition-colors hover:bg-gray20"
          >
            {node}
          </button>
        )
      })}
    </div>
  )
}
