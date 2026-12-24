# V2 design and interaction pass — September 5, 2026

Luke requested an independently developed look and feel, real browser interaction
checks, and iteration. This pass supersedes the earlier desktop tab-navigation
choice while retaining the CAP identity, self-hosted Rajdhani/Ubuntu typography,
reserved verdict colors, and action-first unit view.

## Design decisions

- A 216px desktop navigation rail provides stable destinations. The top toolbar
  carries the current page, selected unit, data provenance, and account. Mobile
  uses a dismissible drawer; Escape returns focus to its trigger.
- Neutral canvas, white panels, restrained borders, and larger page headings
  establish hierarchy without increasing the density of decoration.
- Unit identity and scope lead into the findings queue. A narrow desktop
  readiness snapshot provides context alongside it; phones stack the cards.
- Preferences replaces the unfinished Settings page. Table spacing and motion
  choices persist in the local browser. Section reset removes only section
  preferences; failed storage writes report an actionable error.
- The skip link, keyboard menu behavior, search labels, and detail retries
  preserve accessible navigation and recovery.

## Defects found by browser QA and fixed

1. The narrow desktop snapshot inherited the general three-column figure grid;
   its explicit layout now wins and stacks its metrics at the rail breakpoint.
2. Hidden accessible labels inside roster tables escaped the scroll container,
   producing a 7,617px document and horizontal overflow at a 1,024px viewport.
   Positioning the shared table container keeps those labels within its scroll
   boundary. The same fixture now measures 1,216px tall with no document overflow.
3. Report search and category resets used competing URL updates. A single patch
   now clears both filters and preserves scope.
4. Long report titles pushed actions off a 390px phone. The viewer header now
   wraps titles and actions, retaining access to Close and both downloads.
5. Successful announcement publication retained its draft. Success clears the
   form; failure preserves it for retry.
6. Modal and mobile unit-picker backdrops were transparent: opacity modifiers
   could not resolve the CSS-variable color token. Separate backdrop opacity
   now dims the underlying page without dimming the dialog.
7. Four member detail sheets lacked in-place retry. Their recovery controls now
   retain focus while reloading. Development preview sign-in accepts Enter.

8. Utility links to Preferences/Admin now carry the unit scope, keeping the
   selected unit stable when returning to a working page.

## QA method and coverage

All mutation testing used a separate, temporary PostgreSQL database seeded with
119 synthetic members. The QA app had no external service credentials. The real
application database was not seeded, imported, or modified by these checks.

| Area | Browser checks |
| --- | --- |
| Shell | All six primary links and scope preservation; unit search and squadron selection; data provenance; account arrow keys/Escape; feedback draft/category/cancel; mobile drawer selection/Escape; refresh and sign-out |
| Unit | HQ/sub-unit switch and totals; blank finding submission disabled; handled/restore round trip; expand/collapse; readiness-area selection; snapshot geometry |
| Rosters | All seven senior facets and three cadet facets selected/reset; senior level cycles and cadet phase toggles; table sorting; member profile opening; test-night toggle and print invocation |
| Reports | All 24 viewers; sortable columns both ways; 24 CSV and 24 PDF downloads; category and combined filters; search/reset; group expand/collapse; mobile viewer actions |
| Org chart | Vacancy, command-chain and fit toggles; expand/collapse; recenter; member sheet; PNG and PDF exports |
| Admin | All seven tabs on desktop and 390px; run detail; usage/audit refresh; settings validation/save/persistence/restore; announcement create/edit/archive/delete/cancel; security cancellation; ingest protection errors |
| Preferences | Persistence after reload; actual table padding changes from 8px to 6px; reduced motion; section reset preserves unrelated storage |
| Responsive | All eight main pages at 1440, 1280, 1024, 768, 390, and 320px with no document overflow |

The test-night print action used a browser print stub. Destructive session
revocation was canceled. Development ingest guards correctly returned 403; live
credentials, production identity providers, and a new operational ingest were
outside this local design pass. Feedback was drafted and canceled, not sent.
Browser checks are representative workflows, not a claim that every member or
possible dataset was individually verified.

## Verification

- 552 frontend tests and 372 server tests passed (924 total), including the
  page accessibility sweep. Production builds/typechecks and CAP brand checks passed.
- Detail QA covered all six senior levels, 21 cadet achievements/milestones,
  an ES qualification tree, all six ES tabs, five position filters, search
  match/empty/reset, injected HTTP 500 followed by Retry, and nested Escape/focus
  restoration. Senior/cadet sheets and ES roster fit a 390px phone.
- Four report fixtures (approval, CAC, handled findings, logistics) had no rows;
  their empty states and exports were checked, with populated behavior covered
  by component/domain fixtures rather than this browser dataset.
- No JavaScript exceptions occurred in the completed browser checks.
- Local release `2.0.0-review.20260905.3` is healthy at port 8080. All eight
  deployed routes passed, including unit 490, score explanations, dialog opacity,
  and Preferences navigation at 390px and 320px. No browser exceptions occurred.
- The existing in-app browser tab was refreshed and visually inspected with
  the new design. The real extract remains August 28, 2026; the database volume
  was preserved. Temporary QA containers and the development server were stopped.


The PDF library was updated to jsPDF 4.2.1 and four browser exports were rechecked
with the actual new PDF producer. See [dependency triage](../DEPENDENCY-TRIAGE-2026-09-05.md)
for evidence and the remaining router advisory conditions.
