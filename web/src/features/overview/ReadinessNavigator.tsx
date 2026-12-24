import { useSearchParams } from 'react-router-dom'
import { ExpandCollapseAll, revealSection } from '../../components/Section'

const GROUPS = [
  { label: 'People and development', areas: [
    ['cadet-program', 'Cadet Program'], ['pd', 'Professional Development'],
    ['personnel', 'Personnel and Expirations'], ['recruiting', 'Recruiting and Retention'],
    ['participation', 'Participation'],
  ] },
  { label: 'Mission and unit support', areas: [
    ['es', 'Operations and Emergency Services'], ['logistics', 'Logistics'], ['workspace', 'Workspace Adoption'],
  ] },
] as const

export function ReadinessNavigator({ page, ids }: { page: string; ids: readonly string[] }) {
  const [, setSearchParams] = useSearchParams()
  return (
    <section aria-label="Explore readiness" className="flex flex-wrap items-center justify-between gap-3 py-2">
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-display text-xl font-semibold text-ink">Explore readiness</h2>
        <label className="min-w-0 max-w-full">
          <span className="sr-only">Jump to readiness area</span>
          <select value="" className="min-h-11 w-full max-w-full rounded-md border border-hairline bg-paper px-3 text-sm text-ink sm:w-auto"
            onChange={event => {
              const id = event.target.value
              if (!ids.includes(id)) return
              setSearchParams(previous => {
                const next = new URLSearchParams(previous)
                next.set('section', id)
                return next
              })
              revealSection(page, id)
            }}>
            <option value="" disabled>Jump to a readiness area</option>
            {GROUPS.map(group => (
              <optgroup key={group.label} label={group.label}>
                {group.areas.filter(([id]) => ids.includes(id)).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <ExpandCollapseAll page={page} ids={ids} />
    </section>
  )
}
