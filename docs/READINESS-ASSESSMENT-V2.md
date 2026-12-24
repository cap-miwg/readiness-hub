# Readiness Hub V2 assessment — September 5, 2026

Scope: the React/Fastify/PostgreSQL V2 checkout, based on `e3d16ee`, and its local Docker deployment. This assessment supersedes the earlier review of legacy Apps Script V1 for this task. No V1 implementation changes were copied into V2.

## Assessment

V2 has a sound foundation for a CAP readiness product. Its strongest design choice is the path from My Progress and My Unit to a ranked findings queue and detailed evidence. The CAP typography, quiet panels, semantic verdict colors, mobile navigation, and explanatory score labels form a coherent system worth preserving. Desktop and phone Home rendering were inspected in the actual container.

The backend already has server-side sessions, authorization guards, a shared API contract, scoped data retrieval, staged imports, advisory locking, transactional table publication, and substantial domain tests. This pass targets misleading provenance, stale browser caches, and recovery gaps rather than replacing that architecture.

## Improvements implemented

| Area | Finding | Change |
| --- | --- | --- |
| Snapshot provenance | Selecting the last successful run with a non-null extract date could attribute an older date to a newer undated snapshot. Adoption runs were distinguished implicitly by their missing date. | Migration 009 records CAPWATCH/adoption kind explicitly. Metadata, report provenance, and ingest health select the latest successful CAPWATCH run, including unknown dates. |
| Status accuracy | An adoption-only failure could make the CAPWATCH chip report failure. | CAPWATCH status considers only CAPWATCH runs. Historical adoption runs are backfilled where file statistics identify them. |
| Open dashboards | Polling metadata did not invalidate cached unit, roster, or personal data after publication. | Each ingest, adoption import, and recompute publishes a revision in its data transaction. A changed revision invalidates active views and inactive caches; metadata is checked every five minutes and on return to a stale tab. Home also offers manual refresh. |
| Readiness language | An empty open queue could claim everything was clean even when staff had handled findings. The queue is capped at five. | Home states whether findings are open or handled; five entries are explicitly labeled as the top five. A failed check states that readiness is unconfirmed. |
| Recovery | Home request failures offered little recovery, and metadata errors were easy to miss. | Retry controls for personal progress, unit data, findings, and announcements; a shell status warning and a Home refresh control. |
| Data explanation | The chip invented a next ingest by adding 24 hours, even for manual-only installations. Missing dates resembled an empty database. | Shared schedule and timezone wording; unknown extract dates stay unknown. The popover is constrained to phone width and shifts inward when its trigger is near the edge. |
| Deployment | Host dependencies and local environment files could enter the Docker build context. | Added `.dockerignore` to exclude dependency trees, build output, local environment files, and compose overrides. |
| Local auth guard | An undated real-data import could evade the startup guard against development auth over real data. | The guard checks successful non-demo imports regardless of date availability. |

The chip still measures pipeline aging from the last successful ingest, as V2's existing design requires. Extract age remains a separate fact. An old extract is not made current by rebuilding the app.

## Validation

- Baseline: 358 server tests and 509 browser/component tests passed.
- After changes: 358 server tests and 515 browser/component tests passed, including existing page accessibility checks and new refresh, recovery, handled-finding, schedule, and unknown-date regressions.
- Server typecheck, web production build, and CAP brand check passed.
- PostgreSQL 16 validation used synthetic temporary tables with an isolated search path: migration backfill, latest undated snapshot selection, rollback retaining the prior revision, and commit publishing a new revision all passed. Production tables were untouched by these tests.
- Local container `readiness-hub-app-1` rebuilt and healthy on `http://localhost:8080`, version `2.0.0-review.20260905.1`. Metadata returns the new revision and configured timezone. Existing database volume retained.
- Post-deployment browser smoke checks covered Home, Unit Overview, Seniors, Cadets, Reports, Org Chart, and Admin: no browser exceptions, HTTP 5xx responses, or document overflow observed. Home checked at 1440, 390, and 320 pixels; the narrow-phone popover now fits between x=16 and x=304. Manual refresh worked. The chip and layout tests passed again after the positioning fix.
- The existing extract remains August 28, 2026; deployment did not perform a new CAPWATCH import.

## Next priorities

1. **Operational readiness:** prove Google sign-in, domain/role configuration, scheduled fetching, backup restoration, and freshness alert delivery in the intended deployment. The current localhost development deployment does not establish those production properties.
2. **Finding lifecycle:** the intentional persistent acknowledgment model records handling, not resolution. Consider owners, review dates, and reopening when a condition materially changes, with CAP staff deciding the workflow before schema or permission changes.
3. **Rule confidence:** maintain representative synthetic CAPWATCH fixtures and review computed rules with the responsible CAP subject-matter experts. The test suite demonstrates implemented behavior, not independent certification of policy correctness.
4. **Load performance:** the entry JavaScript bundle is approximately 548 kB minified (156 kB gzip). Route loading and evidence-driven performance profiling are worthwhile before adding more dashboard features.
5. **Concurrent-read coherence:** atomic publication protects writes, but endpoints that issue several separate reads can straddle a publication. Evaluate read transactions or snapshot version checks under a concurrent ingest integration test.

Historical failed imports without file statistics cannot reliably be classified during backfill and retain the CAPWATCH default. The assessment is a focused design and reliability review, not a penetration test or load-test certification.
