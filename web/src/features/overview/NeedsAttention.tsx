import { useState } from 'react'
import { ChevronRight, ListChecks } from 'lucide-react'
import type { FindingsResponse } from '@shared/contracts'
import type { UseQueryResult } from '@tanstack/react-query'
import type { ApiError } from '../../api/client'
import { Button, FindingRow, FindingsList, LinkButton, PanelHeader, Spinner } from '../../components/ui'
import { RespondFindingsModal } from './RespondFindingsModal'
import { summarizeFindings } from './findingsSummary'
import { QueryFailure } from './QueryFailure'

export function NeedsAttention({
  findingsQ,
  orgid,
  descendants,
  unitName,
}: {
  findingsQ: UseQueryResult<FindingsResponse, ApiError>
  orgid: number
  descendants: boolean
  unitName: string
}) {
  const [respondOpen, setRespondOpen] = useState(false)
  const data = findingsQ.data
  const summary = data ? summarizeFindings(data) : null
  // The single Respond control shows whenever there is something to act on OR a
  // handled history to review/restore; a truly empty, never-touched scope hides
  // it. It is the only entry point into the clear/annotate flow now.
  const showRespond = data !== undefined && (data.findings.length > 0 || data.clearedFindings.length > 0)

  return (
    <section className="scroll-mt-24" id="queue" aria-labelledby="lbl-queue" data-testid="findings-queue">
      {/* The queue is a peer of the collapsible sections below it, so it wears
          the same titled header strip rather than a bare kicker. */}
      <PanelHeader
        as="h2"
        id="lbl-queue"
        title="Needs attention"
        className="rounded-t-xl"
        actions={
          <>
            {showRespond && (
              <Button
                variant="secondary"
                size="sm"
                data-testid="respond-findings-open"
                onClick={() => setRespondOpen(true)}
              >
                <ListChecks className="h-3.5 w-3.5" aria-hidden />
                Manage findings
              </Button>
            )}
          </>
        }
      />
      <div className="px-5 pb-6 pt-5">
        {findingsQ.error !== null && <QueryFailure query={findingsQ} label="Findings" />}
        {findingsQ.isPending && (
          <div className="border-t border-hairline py-4">
            <Spinner label="Ranking findings..." />
          </div>
        )}
        {data !== undefined && (
          <>
            <div className="mb-3" data-testid="findings-summary">
              <p className="font-display text-xl font-semibold text-ink">{summary?.headline}</p>
              {summary?.detail && <p className="mt-1 text-sm text-ink2">{summary.detail}</p>}
              {data.findings.length === 0 && <p className="mt-1 text-sm text-ink2">These checks do not cover every aspect of unit readiness.</p>}
            </div>
            <FindingsList empty="No open items in this queue.">
              {data.findings.map(f => (
                <FindingRow
                  key={f.id}
                  category={f.category}
                  index={f.rank}
                  action={
                    <LinkButton variant={f === data.findings[0] ? "primary" : "outline"} size="sm" to={f.href}>
                      {f.actionLabel}
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                    </LinkButton>
                  }
                >
                  {f.text}
                </FindingRow>
              ))}
            </FindingsList>
            <RespondFindingsModal
              open={respondOpen}
              onClose={() => setRespondOpen(false)}
              unitName={unitName}
              findings={data.findings}
              openFindingCount={data.openFindingCount}
              cleared={data.clearedFindings}
              orgid={orgid}
              descendants={descendants}
            />
          </>
        )}
      </div>
    </section>
  )
}

