# Second V2 design and logic pass

This pass follows the owner's September 5 request to reorganize V2 using the
vault's product perspective. It preserves the CAP visual language and existing
local data. The design, route architecture, and backend review ran in parallel.

## Product direction

The approved `V2-DESIGN-PLAN.md`, especially sections 1 and 6, and
`persona-needs.md` call for an action queue before scores, duty-relevant
progressive disclosure, and explicit uncertainty. The vault's
`02-Projects/Readiness Hub.md` records the owner amendments: Rajdhani and Ubuntu,
CAP brand colors, attendance and logistics included, and local Docker review.
The vault's `_Skills/design-review.md` supplied the usability checklist.

## Implemented

- Compact unit identity with explicit scope choices and meeting information in
  a disclosure. The worklist comes before indicators. The first review link is
  the primary action; handling findings is secondary.
- Shared truthful findings summary on Home and Unit Overview, including the
  full open count before the top-five cap and handled records. An empty queue
  makes no whole-unit health claim.
- A grouped readiness-area selector that opens, scrolls to, and focuses the
  selected section. It preserves scope in the URL and works when the same area
  is selected after being collapsed.
- Unavailable/checking states on collapsed module headers, recoverable errors,
  a neutral no-recent-records attendance state, and precise membership wording.
- Sustainability help now describes the actual weighted inputs: recruiting,
  retention, growth, and stability. It is a planning indicator, not a CAP
  compliance judgment.
- Finding descriptions use the full phone width, including the handling modal.
- Page modules load separately. The shell remains usable during loading or a
  failed page, with a document-reload recovery action. Initial JavaScript fell
  from about 548 kB to 272 kB minified (156 kB to 85 kB gzip).
- Core multi-query endpoints use one database snapshot and coordinate with
  final table publication. The shared lock begins before the snapshot so a
  waiting reader can safely read newly renamed tables after a commit. Staging
  and computation remain concurrent with readers.

## Verification and limits

Component and accessibility tests cover action ordering, score explanation,
true totals, handled-state wording, navigation/focus, collapsed errors and retry,
recent-attendance uncertainty, and route recovery. Backend tests cover snapshot
lifecycle, rollback and lock cleanup, adapted routes, and uncapped findings.
Browser preview checks found no document overflow at 1440, 390, or 320 pixels;
the first finding action fits within an 844-pixel-high phone viewport.

The repeatable PostgreSQL publication probe lives at
`server/test/snapshot-concurrency.mjs`; run it inside the built app container
with Node. The local deployment and probe results are recorded in the task delivery. The probe uses synthetic tables only. The source extract
is not refreshed by deploying code. Findings are still advisory; acknowledgment
lifecycle, production sign-in/operations validation, additional endpoint snapshot
coverage, and retained historical snapshots remain distinct future work.


## Final local verification

- 372 server tests and 529 frontend tests passed (901 total), including the
  accessibility suite. Both typechecks and the CAP brand check passed.
- Rebuilt local image is version `2.0.0-review.20260905.2`; container health and
  HTTP health check passed. The August 28 extract and database volume remain.
- The concurrency probe passed against PostgreSQL 16: publication waited for an
  existing reader, that reader saw both old tables, the waiting reader saw both
  new tables, and a failed reader left no shared lock.
- All seven main pages loaded. HQ/aggregate scope switching, duty navigation,
  focus, and reopening the same section after collapse passed in Chromium.
- Unit Overview had no document overflow at 1440, 390, and 320 pixels. The first
  review action ended at y=724 on a 390-pixel phone and y=758 on a 320-pixel phone,
  within an 844-pixel-high viewport.
- Aborting the Reports JavaScript request produced the recovery panel; Home
  navigation remained usable, and document reload recovered Reports once the
  synthetic network failure was removed.
