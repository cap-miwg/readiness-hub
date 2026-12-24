import type { ReactNode } from 'react'
import { ProgressBar } from '../../components/ui'

/** Shared opening brief for a member record's supporting evidence sheets. */
export default function RecordSummary({ eyebrow, status, title, children, progress }: {
  eyebrow: string
  status?: ReactNode
  title: ReactNode
  children?: ReactNode
  progress?: number
}) {
  return (
    <div className="rounded-lg border-l-4 border-symbol bg-sunken p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="kicker text-ink2">{eyebrow}</span>
        {status}
      </div>
      <p className="mt-3 max-w-prose font-display text-xl font-semibold leading-snug text-ink">{title}</p>
      {progress !== undefined && <ProgressBar className="mt-4" value={progress} decorative />}
      {children && <div className="mt-3 space-y-1 text-sm leading-relaxed text-ink2">{children}</div>}
    </div>
  )
}
