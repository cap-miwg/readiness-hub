# Member workspaces, report library, and people directory

Local review release `2.0.0-review.20260905.5`.

## Intent and V1 continuity

Luke requested a complete Senior/Cadet redesign and extended that permission to Reports and Org Chart. The V1 code audit highlighted useful member-level context: named next achievements, education-stage progress, duty and track details, direct level access, removable filters, and cadet check-ins after 90 days without a recorded promotion. The previous V2 table already retained direct level controls; this pass makes that capability prominent in the default experience.

The visual direction uses the established CAP Symbol Blue and neutral surfaces, larger display typography, restrained borders, and clearer separation between the program overview and individual member work. No new readiness or CAP policy rules were introduced.

## Delivered behavior

- **Seniors:** full-scope E&T overview; progress cards with named next stage, required-task progress, all six stage drill-downs, duty/track context and ES status. Work views cover promotable members, levels ready for submission or awaiting approval, upcoming ES expirations, and existing duty/track gaps.
- **Cadets:** full-scope phase overview, explicit unrecorded phases, named next achievement and component progress, HFZ/TIG guidance, recorded promotion age, and duty/honor context. Work views cover ready, nearly ready, HFZ follow-up, time pending, and 90-day check-ins. The latter requires a known last-promotion age of at least 90 days and excludes completed Spaatz; it does not infer inactivity from missing data.
- **Roster controls:** default progress cards with 18 members per page; detailed table remains available. Page changes bring focus and scroll back to the new cards. Search/view changes preserve the URL, and changing scope or filters resets card pagination. Follow-up counts always cover the full selected unit. Selecting a work view atomically clears old facets/search, then applies the chosen view. Removable chips reveal narrowing filters even when menus are closed.
- **Reports:** task shortcuts and a searchable category library; multi-category AND semantics retained. Open/deep-linked reports get a focused result workspace, with a return to the preserved library selection. Existing report generation, sorting, CSV and PDF exports remain available.
- **Org Chart:** charted-position coverage excludes source roster collections; command hierarchy receives stronger visual emphasis. Search by name, CAPID or position respects current chart filters and narrows individual matches inside collection nodes. Desktop canvas is vertically bounded; phones use an expandable position directory. Existing fit, expand/collapse, centering, member records, PNG and PDF actions remain.

## Iteration and verification

Rendered desktop and phone reviews led to a smaller summary area, one combined search/display/filter toolbar, scrollable phone follow-up controls, and corrected focus and section labels in repeated cards. Missing data does not become completed training; disapproved levels do not become pending approvals. Org Chart search no longer shows every member in a matched collection, and its position coverage excludes collection buckets.

QA used a separate disposable Postgres database with 119 fictional members and a local development frontend. Existing live member data was not mutated. External identity-provider sign-in, real imports, and external feedback delivery are outside this local design pass.

Temporary evidence: `/tmp/v2-dashboard-workflow-qa.log`, `/tmp/v2-redesign-responsive.log`, `/tmp/v2-reports-library-layout.log`, `/tmp/v2-orgchart-workspace-final-qa.log`, `/tmp/v2-redesign-web-tests.log`, `/tmp/v2-redesign-a11y-final.log`, `/tmp/v2-redesign-server-tests.log`; synthetic screenshots at `/tmp/v2-redesign-*`, `/tmp/member-brief-review/`, and `/tmp/v2-reports-library-qa/`. These are temporary local artifacts, not committed member data.

## Final checks

- Web: 631 tests across 56 files. The full run passed 629 and identified two focus-style guards; after correction, the complete 40-test shell accessibility suite passed. All other tests remained valid.
- Server: 375 tests across 26 files passed. Total verified: 1,006 tests.
- Production web build/typecheck, CAP brand-token check and whitespace check passed.
- Eight authenticated routes passed document-overflow checks at 1440, 1280, 1024, 768, 390 and 320px, with no browser exceptions. Preferences persistence and actual table spacing also passed.
- Both dashboard workflows passed card pagination/focus, name/CAPID lookup, table/card switching, keyboard profile opening and focus return, empty-state reset, filter disclosure, overview facets and removable chips. Every follow-up count matched its result after clearing stale search/facets. Test Night and its print action passed.
- Reports: all 24 viewers generated; available columns sorted; 24 CSV and 24 PDF exports downloaded and parsed. Fresh catalog checks passed desktop/phone categories, search, combined reset, scope preservation and no overflow. Definitive follow-up evidence is `/tmp/v2-reports-final-check.log`.
- Org Chart: seven browser flows passed, covering search narrowing, current filters, chart expansion/collapse, fit, pan/recenter, keyboard member detail, mobile groups, and PNG/PDF exports.

## Local deployment

The rebuilt `readiness-hub-app-1` container is healthy at `http://localhost:8080`, serving version `2.0.0-review.20260905.5`. Live read-only checks passed all eight authenticated routes, the revised default cards and table/card switching for both populations, 390px/320px navigation, and existing unit detail dialogs. No browser exceptions were recorded. The app displayed the full-scope 612 senior and 610 cadet records without rendering the entire directory at once.

The existing database and August 28 extract (`2026-08-28T03:24:16.000Z`) were preserved. Deployment and live evidence: `/tmp/v2-workspace-deploy.log` and `/tmp/v2-redesign-live.log`. Automatic refresh of the user's existing in-app browser tab was unavailable because the browser-control tool reported a permissions-profile configuration error; refreshing the tab manually loads the deployed release. Disposable QA services were removed after checks.
