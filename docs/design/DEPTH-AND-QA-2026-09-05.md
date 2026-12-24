# Readiness Hub V2 — full-product design pass

Local review release: `2.0.0-review.20260905.4`. Continues the accepted design in DESIGN-AND-QA-2026-09-05.md. Changes remain local and uncommitted.

## Design decisions

The product should make a readiness decision easier before it asks the reader to interpret a score. Every expanded area now starts with the meaning of its data and the next useful action. Evidence follows in named groups, with hairlines and spacing instead of repeated nested panels. Methodology is available through disclosures.

Member records distinguish readiness classification, checklist completion, approval, and absent records. A completed waived requirement does not imply training has started. Unknown phase counts remain visible so totals reconcile. Emergency Services distinguishes qualification records from unique members and identifies records by CAPID when the selected scope omits names.

Shared dialogs have a clear title and optional description, a fixed close control, optional fixed tab navigation and footer, and an independently scrolling body. Nested dialogs retain their existing focus/Escape behavior and keep background scrolling locked until the last dialog closes. Diagnostics in empty states are disclosed on demand.

## Scope and browser review

The primary agent personally inspected rendered desktop and phone layouts, requested concrete corrections, and inspected corrected captures. Parallel implementation support covered section bodies, member details, and Admin; final integration and release review remained with the primary agent.

| Surface | Design and interaction coverage |
| --- | --- |
| Home and sign-in | Two-column desktop sign-in, phone layout, unit summary, progress states, announcements, release notes, data details, refresh and sign-out |
| Unit Overview | Action queue, full open totals, handling/restoring findings, scope changes, eight expanded sections, all method disclosures, comparison table, area navigation |
| Readiness areas | Recruiting, ES, Cadet Program, Professional Development, Personnel, Participation, Logistics, Workspace; desktop and phone |
| Seniors and Cadets | Search by name/CAPID, empty result and clear/focus recovery, filtering, sorting, summary controls, profile drill-down, Test Night and print path |
| Member records | Senior/cadet profiles, six level views, 21 achievement views, phase timeline, ES categories and prerequisite tree, failure/retry, nested Escape/focus |
| ES deep dive | All six tabs at 1440, 390 and 320px; search/filter reset, missing names, expiry dates, unique trainee count, score explanation |
| Reports | All 24 viewers; column sorting; 24 CSV and 24 PDF downloads; search/category reset; catalog expand/collapse; phone header layout |
| Org Chart | Desktop chart, phone hierarchy, vacant/command/fit controls, expand/collapse, recenter, member opening, PNG and PDF exports |
| Admin | All seven workspaces on desktop/phone, import capability, run details and file cards, announcements create/edit/archive/delete, settings dirty/save/reset, searchable audit/detail, security confirmation |
| Preferences and feedback | Density previews and actual table spacing, persistence, reduced motion, section reset; feedback categories, draft/cancel and validation |

## Corrections found during review

- Included cadets with no recorded phase in section and roster summaries.
- Corrected professional-development wording to count members awaiting approval, not an inferred number of levels.
- Missing attendance no longer implies that all members attended.
- Alternative level tasks state how many of the listed tasks are required.
- Promotion readiness is explicitly distinct from checklist progress and recorded approval; waived TIG is explained.
- ES training totals separate qualification records and unique people; names omitted by scope no longer leave rank-only rows; expiration timestamps render as calendar dates.
- Findings dialogs retain the uncapped open total and explain the priority-list limit.
- Member lookup accepts accents, either name order, and CAPID tokens. Clear returns keyboard focus to the field.
- Phone report controls wrap as complete controls. Usage panels and import-file details fit narrow layouts.
- `/api/me.ingestAllowed` exposes the existing admin/dev-override policy. All three import controls disable only when this capability is explicitly false. Server enforcement is unchanged.
- Org Chart explains why unfilled connecting positions remain when vacant branches are hidden.

## Verification

- Web: **580 tests passed** across 53 files, including page accessibility and modal keyboard tests.
- Server: **375 tests passed** across 26 files.
- Production web and server builds, TypeScript checks, CAP brand-token check, and diff whitespace check passed.
- All eight authenticated pages passed horizontal-overflow checks at 1440, 1280, 1024, 768, 390 and 320px.
- Repeated personal browser QA verified roster lookup, reversible findings, six ES tabs, actual disabled import capability, and corrected counts. No uncaught browser exceptions.
- Report and chart regression completed all 24 report viewers, 48 report downloads, chart controls, and PNG/PDF downloads without browser errors.

QA writes used an isolated, disposable synthetic database (119 fictional members), never the existing localhost:8080 data. Populated Participation, Workspace and Logistics section captures also used fictional fixtures. External Google sign-in, real imports, external feedback delivery, and revocation of real sessions were not exercised. This is a local review release, not a production deployment or a comprehensive CAP policy audit.

## Evidence

Temporary local evidence: `/tmp/v2-depth-web-verified.log`, `/tmp/v2-depth-server-tests.log`, `/tmp/v2-depth-personal-qa.log`, `/tmp/v2-depth-last-capture.log`, `/tmp/v2-depth-pages-qa.log`, `/tmp/v2-depth-reports-org.log`; screenshots under `/tmp/overview-design-shots`, `/tmp/v2-admin-design`, `/tmp/v2-modal-*`, and `/tmp/v2-depth-*`. These paths are temporary and contain synthetic records only. Real deployment screenshots are kept separately and are not included in this document.

## Local deployment

Rebuilt and redeployed the application container as `2.0.0-review.20260905.4`; health check passed. Live read-only checks passed all eight routes, score explanations, findings dialog/backdrop, and 390px/320px navigation with zero browser exceptions. `/api/me` correctly reports imports permitted in this explicitly configured local deployment, while the isolated QA server reports them disabled. The existing database and August 28, 2026 extract (`2026-08-28T03:24:16.000Z`) were preserved.

The user's open Monroe tab at `http://localhost:8080/unit?orgid=490` was refreshed and its actual render personally inspected. Matched senior and cadet Home progress states were also inspected with fictional accounts. Temporary QA containers and the development server were removed after verification. Deployment evidence: `/tmp/v2-depth-deploy.log` and `/tmp/v2-depth-live.log`.

