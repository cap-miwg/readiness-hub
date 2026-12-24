import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { ClearedFinding, Finding } from '@shared/contracts'
import { formatStampDate } from '../../components/dates'
import { Button, FindingChip, LinkButton, Modal } from '../../components/ui'
import { useAckFinding, useUnackFinding } from './useOverviewData'

/*
 * The Respond to Findings modal (owner ask, 2026-08-30): one control at the top
 * of the Needs Attention box opens this, replacing the per-row "Clear" button
 * and its inline reason editor. Each open finding gets a reason/context box and
 * a "Mark handled" action (the same ack we already built); handled findings sit
 * below, struck and attributed, each with Restore. Reason text is staff free
 * text and is rendered as a plain text node, never as HTML.
 */

/** Server cap mirrored from the finding ack path; keep in step with the API. */
const RESPOND_REASON_MAX = 500

/**
 * One open finding: its category chip, sentence, deep link, and a reason box.
 * Its own ack mutation instance so pending/error state is per finding. On
 * success useAckFinding invalidates the findings query; the refetch moves this
 * row out of `findings` and into `clearedFindings`, so it re-renders below.
 *
 * The head of the row deliberately mirrors the shared `FindingRow` class for
 * class, so a finding reads the same here as on the unit page. It cannot BE
 * `FindingRow` today: that component hard-codes its own `<li>` chrome
 * (`border-b border-hairline py-3.5`) with no override hook, while an open
 * finding in this modal is a raised card (`rounded-lg border bg-paper p-4`)
 * in a spaced list. Give `FindingRow` a `className` escape hatch and this
 * should collapse into it.
 */
function OpenFinding({
  finding,
  orgid,
  descendants,
}: {
  finding: Finding
  orgid: number
  descendants: boolean
}) {
  const [reason, setReason] = useState('')
  const ack = useAckFinding(orgid, descendants)

  const submit = () => {
    const trimmed = reason.trim()
    if (trimmed === '') return
    ack.mutate({ findingId: finding.id, category: finding.category, text: finding.text, reason: trimmed })
  }

  return (
    <li className="rounded-lg border border-hairline bg-paper p-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2 sm:flex-nowrap">
        <FindingChip category={finding.category} />
        <span className="min-w-0 flex-1 text-base text-ink max-sm:basis-full">{finding.text}</span>
        {/* On phones, category, sentence, and action occupy separate lines so
            long findings can use the whole width. Desktop stays one row. */}
        {finding.href !== '' && (
          <span className="basis-full shrink-0 whitespace-nowrap sm:basis-auto sm:ml-auto">
            <LinkButton variant="outline" size="sm" to={finding.href}>
              {finding.actionLabel}
              <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            </LinkButton>
          </span>
        )}
      </div>
      <div className="mt-3 sm:pl-[6.5rem]">
        <label
          htmlFor={`respond-reason-${finding.id}`}
          className="mb-1 block text-xs font-semibold text-ink2"
        >
          Reason or context
        </label>
        <textarea
          id={`respond-reason-${finding.id}`}
          data-testid={`respond-finding-reason-${finding.id}`}
          value={reason}
          maxLength={RESPOND_REASON_MAX}
          onChange={e => setReason(e.target.value)}
          rows={2}
          placeholder="Why is this handled, or not a concern for this unit?"
          className="w-full rounded-md border border-hairline px-2 py-1.5 text-sm text-ink focus:border-symbol focus:outline-none"
        />
        {ack.isError && (
          <p className="mt-1 text-xs text-scarlet" data-testid={`respond-finding-error-${finding.id}`}>
            {ack.error.message}
          </p>
        )}
        <div className="mt-2 flex justify-end">
          <Button
            variant="primary"
            size="sm"
            data-testid={`respond-finding-submit-${finding.id}`}
            onClick={submit}
            disabled={reason.trim() === '' || ack.isPending}
          >
            {ack.isPending ? 'Marking...' : 'Mark handled'}
          </Button>
        </div>
      </div>
    </li>
  )
}

/**
 * One already-handled finding: struck and muted with who handled it and why,
 * plus a Restore control (useUnackFinding). Reason is rendered as plain text.
 */
function HandledFinding({
  finding,
  orgid,
  descendants,
}: {
  finding: ClearedFinding
  orgid: number
  descendants: boolean
}) {
  const unack = useUnackFinding(orgid, descendants)
  return (
    <li className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-hairline py-2 last:border-b-0">
      <FindingChip category={finding.category} className="opacity-70" />
      <span className="min-w-0 flex-1 text-sm text-ink2 line-through decoration-muted">
        {finding.text}
      </span>
      {/* Same starvation as the open row, one step further down the list: the
          attribution defaults to a max-content basis, so a short one sits
          beside the flex-1 (basis 0) sentence and squeezes it to a word per
          line. `basis-full` drops it under the sentence on phones; `basis-auto`
          from sm up is the default, so the wide row is untouched.
          The date is the shared one (components/dates.ts): an ack is a run
          instant, so it reads on the viewer's clock, in the one month-first
          voice. This file used to format it itself in en-GB, which would have
          printed "30 Aug 2026" here beside the "Sep 15, 2026" the findings
          above it and the unit page behind it show for the same kind of
          date. */}
      <span className="basis-full text-xs text-muted sm:basis-auto">
        Handled by {finding.ack.actorName}
        {finding.ack.reason !== '' ? `: ${finding.ack.reason}` : ''}{' '}
        {`(${formatStampDate(finding.ack.createdAt)})`}
      </span>
      <Button
        variant="secondary"
        size="sm"
        data-testid={`respond-finding-restore-${finding.id}`}
        onClick={() => unack.mutate({ findingId: finding.id })}
        disabled={unack.isPending}
      >
        Restore
      </Button>
      {unack.isError && (
        <p className="w-full text-xs text-scarlet" data-testid={`respond-finding-restore-error-${finding.id}`}>
          {unack.error.message}
        </p>
      )}
    </li>
  )
}

export interface RespondFindingsModalProps {
  open: boolean
  onClose: () => void
  unitName: string
  findings: Finding[]
  openFindingCount?: number
  cleared: ClearedFinding[]
  orgid: number
  descendants: boolean
}

export function RespondFindingsModal({
  open,
  onClose,
  unitName,
  findings,
  openFindingCount,
  cleared,
  orgid,
  descendants,
}: RespondFindingsModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Manage findings" description={unitName} size="xl"
      footer={<div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-ink2">Handling a finding does not change the source record.</p><Button variant="secondary" onClick={onClose}>Done</Button></div>}>
      <div className="space-y-6" data-testid="respond-findings-modal">
        <div className="border-b border-hairline pb-5">
          <p className="font-display text-xl font-semibold text-ink">Record the follow-up</p>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink2">Add a reason when a finding has been handled. Your name and context stay with the record; restore it when further attention is needed.</p>
          <p className="tnum mt-3 text-sm font-medium text-ink2" role="status">{openFindingCount ?? findings.length} open · {cleared.length} handled</p>
          {(openFindingCount ?? findings.length) > findings.length && <p className="mt-2 text-sm text-ink2">Showing the top {findings.length} priorities. Other open findings appear as these are handled.</p>}
        </div>
        <section>
          <p className="kicker mb-2 text-ink">Open findings</p>
          {findings.length === 0 ? (
            <p className="border-t border-hairline py-4 text-sm text-ink2">
              Nothing open right now. Everything below has been handled.
            </p>
          ) : (
            <ul className="list-none space-y-3">
              {findings.map(f => (
                <OpenFinding key={f.id} finding={f} orgid={orgid} descendants={descendants} />
              ))}
            </ul>
          )}
        </section>

        {cleared.length > 0 && (
          <section>
            <p className="kicker mb-2 text-ink">Handled</p>
            <ul className="list-none border-t border-hairline" data-testid="respond-findings-handled-list">
              {cleared.map(f => (
                <HandledFinding key={f.id} finding={f} orgid={orgid} descendants={descendants} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  )
}
