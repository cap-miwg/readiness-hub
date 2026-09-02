# Frontend test plan

## How to run, how to add a test

```
cd web
npm test               # the whole suite, as CI runs it (~20s)
npm run test:watch     # re-runs on change
npx vitest run src/pages/Seniors.test.tsx   # one file
npm run test:coverage  # text coverage summary (report only, no gate)
```

- Tests live beside the code as `*.test.ts(x)`; fixtures under `src/test/fixtures/`.
- Render with `renderWithProviders` (`src/test/render.tsx`): fresh QueryClient, MemoryRouter.
- Mock the API with MSW handlers from a fixtures module via `server.use(...)`; an
  unstubbed request FAILS the test on purpose (`onUnhandledRequest: 'error'`).
- Assert accessibility with `expectNoA11yViolations(container)` (component) or
  `expectNoA11yViolations(container, { pageLevel: true })` (whole page, document context).
- Dates: fix the clock (`vi.setSystemTime`) and build expected strings with
  `toLocaleDateString(undefined, ...)`; never hard-code a locale-specific string.
- Geometry does not exist in jsdom: assert class tokens, roles and names, not pixels.
- Stub `Element.prototype.scrollBy`/`scrollIntoView` and `matchMedia` are already in
  `setup.ts`; `getBoundingClientRect` is zero unless you mock it per test.
- Clock caveat: the shared `meta` fixture's `lastIngestAt` reads as "aging" against the
  real clock, so any data-age chip test must pin `Date` near that timestamp.
- The charts (`StrengthChart`, `Sparkline`) are hand-drawn SVG: render them for real; there
  is no `react-chartjs-2` to mock anywhere in `src/`.

## Origin

The foundation is in place (`vitest.config.ts`, `src/test/setup.ts`, `render.tsx`,
`msw.ts`, `fixtures.ts`, `axe.ts`) with four green exemplars that define the house
patterns:

| Pattern | Exemplar |
|---|---|
| Kit component: harness + userEvent + a11y contract | `src/components/ui.modal.test.tsx` |
| Pure function with fixed clock | `src/features/overview/rosterSections.test.ts` |
| Locale-safe date assertion | `src/features/members/shared.test.ts` |
| axe adapter, component and menu-open | `src/test/axe.smoke.test.tsx` |

Run: `npm test` (CI) or `npm run test:watch`. `npm run typecheck` must stay clean with
tests present; `npm run build` must stay clean (tests are never imported by `main.tsx`).
`bash scripts/check-brand.sh` (repo root) still bans raw Tailwind hues in tests too.

## Ground rules for every writer

1. **Own only the files listed for your area.** Test files are named for the component
   they cover so two writers never collide. Area-specific fixtures go in a NEW file
   `src/test/fixtures/<area>.ts` (create the directory), exporting typed fixtures and a
   `handlers` array; install them per test with `server.use(...)` or per file with
   `beforeEach(() => server.use(...areaHandlers))`. Do not edit `src/test/fixtures.ts`.
2. **Import test APIs explicitly** from `'vitest'` (no globals).
3. **Query by role and name first**, then `data-testid` (the app has a rich testid
   vocabulary; see the list at the end). Never query by class except where the class IS
   the behaviour under test (responsive class tokens, the touch floor, the focus reset).
4. **Assert the contract, not the implementation**: roles, accessible names, focus,
   text a user reads, callbacks fired. Do not assert prop values or internal state.
5. **Fixed clocks.** Pass `nowMs`/`todayIso` where the API takes one; otherwise
   `vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-09-02T15:00:00Z'))`
   and restore in `afterEach`.
6. **Locale-safe dates.** Build the expected string with `toLocaleDateString(undefined,
   opts)` from a constructed `Date`, as `shared.test.ts` does. Never hard-code "Sep 23".
7. **Every rendered-component file ends with one axe check** (`expectNoA11yViolations`).

## jsdom limitations and how to handle each

| Limitation | Where it bites | What to do |
|---|---|---|
| `getBoundingClientRect` / `offsetWidth` / `scrollWidth` are all 0 | InfoDot `place()`, OrgChart centring/overflow, Section header measurements, chart sizing | Assert presence, role, aria and class tokens, not coordinates. For logic that needs geometry, either mock `Element.prototype.getBoundingClientRect` for the test (`vi.spyOn(...).mockReturnValue({...})`) or unit-test the extracted pure function. |
| `document.elementFromPoint` is undefined | InfoDot `follow()` runs it on capture-phase scroll (`ui.tsx` ~229) | Do not dispatch `scroll` in InfoDot tests unless you stub it: `document.elementFromPoint = () => trigger`. |
| No layout, so Tailwind responsive variants never apply | FindingRow/RespondFindingsModal stacking, Layout brand link, Section status strip, touch floors | Assert the class TOKENS (`basis-full`, `sm:basis-auto`, `max-sm:hidden`, `max-lg:min-h-11`). This is legitimate: the token is the contract the design review measured. |
| Canvas `getContext` returns null (stubbed silent in setup) | nothing in the app; the charts are inline SVG | Render `StrengthChart`/`Sparkline` for real and assert axis `<text>`, captions, `role="img"` names and tooltip testids. |
| `URL.createObjectURL`, `HTMLAnchorElement.click` download | `features/reports/download.ts`, PDF/CSV export | `vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() })`; `vi.mock('html2canvas')`, `vi.mock('jspdf')`. |
| `requestAnimationFrame` exists but is timer-based | OrgChart effects use nested rAF | Prefer unit-testing the extracted decision (`wasInView && !rootInView()`), or `vi.useFakeTimers()` + `vi.runAllTimers()`. |
| `localStorage` works but persists across tests | `Section` open-state persistence | setup.ts clears it after every test; seed it in `beforeEach` when a test needs prior state. |
| Relative fetch URLs | every `apiFetch` | Already handled in setup.ts; write handlers as relative paths. |
| Portals render into `document.body` | InfoDot tooltip, Modal | `screen.*` searches the whole body; do not scope queries to `container` for portalled content. |

## What NOT to test

- Pixel layout, computed styles, or Tailwind output (no layout engine).
- Third-party internals (react-query caching, chart.js drawing, jspdf output bytes).
- Class lists as a whole, exact markup snapshots, or ordering of unrelated siblings.
- Server logic (the 358 vitest tests under `server/test` cover it); web tests mock the API.
- The dev login picker beyond one smoke (dev-only surface).

---

## Area A — kit components in `src/components/ui.tsx` (beyond Modal)

### `src/components/ui.infodot.test.tsx`
Code: `InfoDot` (ui.tsx ~171-290): module token `openInfoDot` (~171-185), `focusin` +
`mousedown` outside-dismiss (~229-260), capture-phase Escape with
`stopImmediatePropagation()` (~249), portal to `document.body`, 44px `after:` hit area
(~277).
- Click the (i) button (`aria-label="About <label>"`) -> a `role="tooltip"` appears in
  `document.body` containing the children; `aria-expanded` flips to `"true"`.
- Escape closes it (tooltip gone, `aria-expanded="false"`).
- **Single-open token:** render two InfoDots; open A, then open B by keyboard (focus B's
  button, `{Enter}`) -> exactly one tooltip in the document and only B is expanded.
  (Regression: the outside guard used to be `mousedown`-only.)
- **Escape closes the tooltip, not a parent Modal:** render an InfoDot inside `<Modal
  open>`; open the tooltip; one `{Escape}` -> tooltip gone, dialog still present; second
  `{Escape}` -> dialog gone.
- The button's className contains `after:h-11` and `after:w-11` (touch floor without
  layout shift).
- Do NOT dispatch scroll/resize (elementFromPoint is missing in jsdom); if you must,
  stub `document.elementFromPoint`.

### `src/components/ui.filtermenu.test.tsx`
Code: `FilterMenu` (ui.tsx ~911-1060).
- Trigger has `aria-haspopup="menu"`, `aria-expanded` toggles, and shows the selected
  count badge only when `selected.length > 0`.
- Open -> a `role="menu"` named by `label`; each option is `role="menuitemcheckbox"` with
  `aria-checked` reflecting `selected`; option `count` renders in `text-ink2` (AA),
  not `text-muted`.
- Clicking an option calls `onChange` with the toggled array (add and remove cases).
- `ArrowDown`/`ArrowUp` move focus across options and wrap (`onMenuKey`, ~948-962).
- Search input appears when `options.length > 8` or `searchable`; typing filters the
  visible options by label.
- Escape closes; `mousedown` outside closes.
- Touch floor tokens: trigger, option rows and "Clear selection" carry
  `max-lg:min-h-11` (NOT `max-sm:`).
- Known gap to document, not fix: Escape does not return focus to the trigger
  (audit R3). Write the test as `it.todo(...)` so the gap is visible.

### `src/components/ui.datatable.test.tsx`
Code: `DataTable` (ui.tsx ~1156-1320): first-cell `<button>` when `onRowClick`
(~1271-1283), `rowLabel` (~1141, ~1278), `focus-within:bg-sunken` (~1255), sorting.
- With `onRowClick`: the first cell of each row contains a real `role="button"` whose
  accessible name is the cell text (e.g. "Doe, Jane") or `rowLabel(row)` when provided.
- Tab reaches the button; `{Enter}` and `{Space}` each call `onRowClick(row)` exactly
  once (the button stops propagation, so the `<tr onClick>` does not double-fire).
- Clicking elsewhere on the row still calls `onRowClick` (mouse path kept).
- Without `onRowClick`: no buttons in cells, rows not clickable.
- Table semantics survive: `role="table"`, `columnheader`s, `row` count = rows + header.
- Sortable header toggles asc/desc and `null` sorts last both ways (`sortValue`).
- `mobileCard` renderer: cards render with `md:hidden` wrapper and are real buttons.
- `empty` renders when `rows` is empty.

### `src/components/ui.findingrow.test.tsx`
Code: `FindingRow` (ui.tsx ~467-500), `ExpandCollapseAllControl` (~1087-1108),
`PanelHeader` (~556-575), `PageHeader` (~1451-1480), `Tabs` (~1331-1360).
- FindingRow: renders index, category `VerdictMark` (sr text "Alert:" for action,
  "Warning:" for watch, "Planned:" for plan), the sentence, and the `action` slot whose
  wrapper className has `basis-full` AND `sm:basis-auto` AND `sm:ml-auto` (phone stacking).
- ExpandCollapseAllControl: two buttons named exactly "Expand all" / "Collapse all"
  (sentence case, only labels in the product); `disabled` prop disables both; each calls
  its handler.
- PanelHeader: renders `as` (`h2`/`h3` default `h3`) with `id` and the title text;
  `actions` render inside the strip.
- PageHeader: actions wrapper has `min-w-0` (the /admin horizontal-scroll fix).
- Tabs: `role="tablist"`, `aria-selected` on the active tab, arrow keys move selection
  if implemented (read the code first; if not implemented, assert click only).

### `src/components/ui.primitives.test.tsx`
Code: `VerdictGlyph`/`VerdictMark`/`Badge` (ui.tsx 69-136), `ProgressBar` (~1415-1450),
`LinkButton` (~866-900), `Banner`, `EmptyState`, `Spinner`.
- VerdictMark: glyph is `aria-hidden`; sr prefix text present for action/watch/plan/
  notRecorded and absent for neutral; the visible label renders.
- Badge tones: amber and red add the sr prefix and glyph; blue/slate do not.
- ProgressBar: `role="progressbar"` with `aria-valuenow` = rounded pct, min/max 0/100;
  with `label` renders the visible caption; without it there is no visible percentage.
- LinkButton: renders a react-router `<Link>` when `to` is given (needs `MemoryRouter`)
  and a plain `<a href>` otherwise; default variant is outline; no `outline-none`.
- Banner kind=error has `role="alert"` (verify in code; if it is `status`, assert that).
- Spinner has an accessible label.

## Area B — `src/components/Section.test.tsx`
Code: `Section` (Section.tsx 75-182), `ExpandCollapseAll` (196-), storage helpers
(18-40), pub/sub `broadcast` (44-47).
- Header is a real `<button aria-expanded aria-controls>`; click toggles; body lazy-mounts
  (children absent before first open, present and `hidden` after closing).
- `defaultOpen` and `forceOpen` behaviour; `forceOpen` does not write localStorage.
- Persistence: open writes `rh.section.<page>.<id>` = `'1'`; seeded `'0'` starts closed.
- Status strip: className contains `max-sm:basis-full` and `flex-wrap`, NOT `shrink-0`;
  title span has `flex-1`.
- `ExpandCollapseAll` (page, ids): clicking "Collapse all" closes every mounted Section
  with those ids and writes `'0'` for each; "Expand all" opens them. Assert through the
  Sections' `aria-expanded`, not the store.
- `sectionDomId('unit-overview','es') === 'sect-unit-overview-es'`.

## Area C — overview shared

### `src/features/overview/overviewShared.test.tsx`
Code: overviewShared.tsx — `fmtDate` (437-441), `fmtRate` (421), `ScoreMeter` (100-),
`ProportionBar` + `SEG_FILL` (126-225), `LegendDot` (227), `DeltaTag` (238),
`MetricStat` (270), `FiguresStrip` (47-98), `FactRow`/`FactLedger`, `ScoreLead` (374).
- `fmtDate(null)` and `fmtDate(undefined)` return `'--'` (the overview placeholder, not
  the member `'-'`); a full timestamp renders the same string as
  `features/members/shared.ts fmtDate` (delegation).
- `fmtRate(null) === '--'`, `fmtRate(0.754) === '75%'`.
- ProportionBar: one segment element per non-zero segment (verify zero handling in
  code); segments carry the `SEG_FILL` class for their tone; there is no `watch` tone
  in `ProportionSegment['tone']` (type-level: `// @ts-expect-error` on `tone: 'watch'`);
  `muted` class is the `color-mix` token, not bare `bg-muted`; `i > 0` segments have the
  paper divider. The bar has an accessible summary (read the code for `aria-label`/
  sr text and assert it lists every segment).
- LegendDot uses the same `SEG_FILL` entry as the bar for the same tone.
- ScoreMeter: renders a track and a fill; fill width style is `${value}%` clamped 0-100
  (read the code); `aria-hidden` or labelled - assert whichever it is.
- DeltaTag: positive renders an up glyph and `+N`; negative down and `-N`; zero renders
  the flat form; never a red/green class (assert className lacks `scarlet`/`afyellow`).
- MetricStat: label kicker, value, caption, and `viz` slot render.
- FiguresStrip: one cell per figure; a figure with `meter` renders a ScoreMeter beneath;
  a figure with `info` renders an InfoDot named `About <label>`.

### `src/features/overview/StrengthChart.test.tsx`
Code: StrengthChart.tsx — window toggles (28-60), caption maths (129-152), y-domain
padding (~77-83 and ~178-185 per the review; re-read current lines), `formatMonthKey`.
The chart is inline SVG: render it and read the axis labels/caption from the DOM.
- Caption parenthetical equals `last.total - first.total` of the DISPLAYED window
  (e.g. 21 -> 23 reads `(+2)`), never the served 12-month `delta`.
- The 12-month figure appears only when the 12 mo window is active AND `delta` differs
  from the window delta, labelled distinctly ("against the same month a year ago").
- Span label: 12 points spanning Aug 2025 -> Jul 2026 reads a truthful span (not
  "12 months" for 11 elapsed) - read `spanLabel` and pin its wording.
- Toggles: only windows the series supports render; "All" appears only when the series
  exceeds the widest fixed window; clicking 6 mo re-slices `data.labels`.
- Y domain passed to chart options has padding above max and below min, and a minimum
  band so a 21..23 series does not fill the plot (assert `suggestedMin/Max` or the
  computed `min/max` from the options object).
- Tooltip callback returns Total/Seniors/Cadets lines (call the callback directly with a
  fake context).

### `src/features/overview/esShared.test.ts`
Code: esShared.ts — `ratingLabel` (21), `esScoreMethod` (33), `esComponentFigures`
(42-75), `esTeamRows` (88-135), `mergeRoster` (159-).
- `esComponentFigures` returns exactly five figures in a fixed order with the SAME
  labels the section and modal both render (Teams, Quals, Evaluators, Resilience,
  Pipeline), each with an `info` string and a `meter`/value out of 100.
- `esTeamRows` maps fieldOps/aircrew/suas/missionBase/command into rows and carries
  WATCH gaps (e.g. "Need IC") so both surfaces show them.
- `mergeRoster` dedupes a member holding two qualifications into one row (read the code
  for the key).

## Area D — overview sections (render with fixtures)

Fixtures live in `src/test/fixtures/overview-sections.ts` (and `overview-shared.ts` for
Area C), exporting a minimal `OverviewResponse`,
`EsAnalysis`, `OrgStats`, `StrengthPoint[]`, `ParticipationResponse`,
`AdoptionResponse`, and `FindingsResponse` variants, typed from
`@shared/contracts`, `@shared/participationContracts`, `@shared/logisticsContracts`.
Keep them small but realistic; every field the component reads must be present.

### `src/features/overview/RecruitingSection.test.tsx`
Props (RecruitingSection.tsx 55-65): `orgStats`, `strengthSeries`,
`strengthDelta12mo`, `emptyDiagnostic`. The chart is inline SVG; no mock needed.
- Four component figures (Recruiting, Retention, Growth, Stability) each render an
  InfoDot `About <name>` whose text states "0 to 100" (or "out of 100") and a meter.
- `MetricStat` blocks render (retention meter, membership composition bar with legend,
  a signed DeltaTag for the trend); the "Focus area" callout names the lowest component.
- Membership caption distinguishes operational vs roster totals when patrons exist
  (`on the roster, N of them operational`, RecruitingSection.tsx ~193-200).
- `orgStats === null` renders the empty state with `emptyDiagnostic`.
- axe.

### `src/features/overview/EsReadinessSection.test.tsx`
Props (EsReadinessSection.tsx 119-127): `es`, `vehicles?`, `vehicleSummary?`.
- Five component figures with info icons and meters (via `esComponentFigures`).
- **Verdict rows lead the ledger** (~176-221): with one SPOF and one expiring qual, the
  "Single point of failure" row and the expiring row render BEFORE neutral rows, and
  each carries its inline action ("View position", "Review expirations") that opens the
  deep-dive modal on the right tab (`data-testid="es-deep-dive-modal"` appears; assert
  the selected tab).
- Qualification health stacked bar renders active/training/expired with the expired
  segment in the scarlet tone and a legend.
- Aircraft line reads "Aircraft are managed in eServices (ORMS), not the CAPWATCH extract."
- Training pipeline list is capped ("+N more") when more than four positions.
- Yellow WATCH marks render for team gaps (`Need IC`, `Need 1 pilot`) as `VerdictMark
  kind="watch"` with sr "Warning:".
- axe.

### `src/features/overview/EsDeepDiveModal.test.tsx`
Code: EsDeepDiveModal.tsx — `initialTab` resync (638-641), `EsTeamLedger` (87), tabs.
- Opens on `initialTab`; closing and reopening with a different `initialTab` shows that
  tab (the `useEffect([open, initialTab])` resync).
- Overview tab renders the same five component labels as the section (import
  `esComponentFigures` and compare text) and carries InfoDots for each.
- Team ledger in the modal shows the same WATCH gap marks as the section (shared
  `EsTeamLedger`).
- Dialog is named; Escape closes; axe.

### `src/features/overview/ParticipationSection.test.tsx`
Code: ParticipationSection.tsx — `hasRecentMeetings` gate (82), figures (88-92),
"Not enough recent attendance" (100), Sparkline (107). The Sparkline is inline SVG; no mock needed.
- With `last90.meetings === 0`: no sparkline, the "Not enough recent attendance logged
  to show a trend." line renders.
- With meetings > 0 and rated months: sparkline renders with an accessible label
  naming the range.
- Guests appear exactly once (figure), not also as a fact row.
- axe.

### `src/features/overview/AdoptionSection.test.tsx`
Code: AdoptionSection.tsx — `fmtDate(u.collectionDate)` (158), `lastLoginDate` (211),
`aggregateAdoption` (54).
- No raw ISO `yyyy-mm-dd` text anywhere in the rendered section (regex
  `/\b\d{4}-\d{2}-\d{2}\b/` must not match `container.textContent`); "Collected" cells
  equal `fmtDate(collectionDate)`; null renders `--`; `lastLoginDate === null` renders
  "Never".
- `aggregateAdoption` pure cases: empty array, single unit, mixed.
- axe.

### `src/features/overview/RespondFindingsModal.test.tsx`
Code: RespondFindingsModal.tsx — `OpenFinding` (34-), action wrapper class (66),
`handledWhen` (23), ack/unack mutations via `useAckFinding`/`useUnackFinding`
(useOverviewData.ts 112-160). Add handlers for
`POST /api/orgs/:orgid/findings/:id/ack` and `/unack` in your fixtures file.
- Dialog named "Manage findings for <unit>"; lists open findings with sentence, category
  mark and the action link.
- The action wrapper for each open finding has `basis-full` and `sm:basis-auto` (phone
  stacking parity with FindingRow).
- Submitting a reason for a finding POSTs to the ack path with `{ reason }` (assert the
  MSW request body) and the finding moves to the handled list with "Handled by <actor>"
  and a date formatted in the app's voice (no en-GB day-first; compare to
  `toLocaleDateString(undefined, ...)`).
- Restore calls unack; an error response shows the inline error
  (`respond-finding-error-<id>`).
- axe.

## Area E — members and roster atoms

Create `src/test/fixtures/members.ts` with a `MemberProfileResponse` (senior with one
completed level having `totalReq > 0`, one in-progress level; NO `dateOfBirth`; `age`
set to an adult), a `SeniorRow`, a `CadetRow` (with `esCounts` including `expired: 1`,
`nextReqSummary`), and handlers for `GET /api/members/:capid` and the level/achievement/
es-tree endpoints.

### `src/features/members/MemberProfileModal.test.tsx`
Code: MemberProfileModal.tsx — completed-level branch (197-216), dates (121-123, 275,
335), name (113-115 vs removed duplicate), minor gate (126-130), section icons
(GraduationCap/LifeBuoy).
- A `completed` level shows "Completed <date>" and NO "X of Y required tasks" text, even
  when `totalReq > 0`; an in-progress level shows the fraction.
- No text matches `/\b\d{4}-\d{2}-\d{2}T/` (no raw timestamps) and no "Date of birth"/
  age for an adult; for a cadet fixture with `age < 18` only the under-18 marker renders
  (read the exact copy at 126-130), never the age itself.
- The member's full name appears exactly once in the dialog.
- Dialog is named (Modal contract); Escape closes; axe.

### `src/features/members/LevelStrip.test.tsx` and `CadetPhaseStrip.test.tsx`
Code: LevelStrip.tsx (~124-142), CadetPhaseStrip.tsx (102-117, ~175).
- LevelStrip nodes are buttons with `min-h-11` and `stopPropagation` so clicking a node
  opens the level modal callback and does NOT fire the row's handler (wrap in a parent
  with an `onClick` spy).
- CadetPhaseStrip: with default props the phase nodes are NOT buttons (read-only
  graphic); with `interactive` they are, and click calls `onOpenProfile(capid)`.

### `src/features/members/CadetNextBar.test.tsx`
Code: CadetNextBar.tsx (21-).
- Renders a single proportional run sized by requirement count with the `N/M` text and
  `data-testid="cadet-nextbar-<capid>"`; the category-gap grouping belongs to
  `RequirementBar` (profile modal) and is absent here.

### `src/features/roster/EsCell.test.tsx`
Code: EsCell.tsx (16-90).
- All-zero counts render the quiet empty form; `expired > 0` renders a
  `VerdictMark kind="action"` with "N expired" (sr "Alert:"), for the cadet-shaped call
  (only `counts`) as well as the senior one.
- `expiring > 0` renders the watch mark; `setRated` renders `ShieldCheck` with sr text
  "Skills evaluator (SET)"; no Star glyph in this component.
- The sr summary sentence lists active/training/expired.

### `src/features/roster/CrossUnitTag.test.tsx`
- Renders the visible word "cross-unit" and a title naming the unit.

## Area F — pages and shell

Fixtures as written: `src/test/fixtures/pages-home.ts` (Home, Layout, Unit Overview API
responses), `pages-rosters.ts` (`SeniorsResponse`, `CadetsResponse`, member profile stubs,
handlers for `/api/orgs/:orgid/seniors`, `/cadets`, `/api/members/:capid`),
`pages-reports.ts` (`ReportMeta[]` spanning the category groups, `ReportResult`s,
`OrgChartResponse` for wing and squadron, handlers for `/api/reports`, `/api/reports/:id`,
`/api/orgs/:orgid/orgchart`), and `a11y.ts` (self-contained page fixtures for the sweep).
The other areas use `kit.ts`, `overview-shared.ts`, `overview-sections.ts`, `members.ts`.

### `src/pages/Home.test.tsx`
Code: Home.tsx — greeting (281, `firstNameOf`), `unitLeads` (309), checklist aggregate
(189, `ProgressBar`), unmatched (247-250, 336-339), What's New cap
(`WHATS_NEW_CAP = 3`, changelog.ts 25). Render with `renderWithProviders(<Home />,
{ route: '/?orgid=490' })`. Vary `/api/me` and `/api/me/progress` via `server.use`.
- Admin on a name mailbox: greeting contains "Ada"; CAPID mailbox (`meMember` +
  `myProgress`): greeting uses the matched member's given name "Jane", never "900010".
- Matched member: `home-progress-checklist-met` reads "1 of 3 requirements met" for the
  `myProgress` fixture; a `role="progressbar"` follows it; fractional rows show a fill.
- Unmatched (`myProgressUnmatched`): `home-progress-unmatched` renders as a single quiet
  line and My Unit renders ABOVE My Progress in DOM order.
- What's New renders at most 3 entries and keeps the "Full changelog" link.
- Next-action lead is one sentence (no "Remaining:" clause), and time-in-grade phrasing
  reads as remaining time (`nextActionLead`).
- axe with `{ pageLevel: true }`.

### `src/pages/UnitOverview.test.tsx`
Code: UnitOverview.tsx — masthead (~160-172), findings queue section (210-230),
PD header (~483-495 -> now real signal), Personnel (`expirationBuckets`), cadet-less
gate (470). Needs `src/test/fixtures/overview.ts` handlers for
`/api/orgs/:orgid/overview`, `/findings`, `/participation`, `/logistics`, `/adoption`,
`/cadets`, `/seniors` (all with optional `?descendants=1`).
- "Manage findings" button present, `variant` primary (className has `bg-symbol`), with
  the ListChecks icon; clicking opens `respond-findings-modal`.
- Per-row finding actions render as outline LinkButtons with the finding's `actionLabel`.
- Masthead "Open findings" figure links to `#queue`.
- Professional Development header never contains the literal "Steady"; shows "N awaiting
  approval" or "No alerts".
- Personnel section renders a "Past due" figure when a fixture expiration is before the
  fixed clock, with the scarlet verdict; header leads with the past-due count.
- A scope with zero cadets renders the "No cadets" `notRecorded` mark instead of the
  full Cadet Program body.
- axe `{ pageLevel: true }`.

### `src/pages/Seniors.test.tsx` and `src/pages/Cadets.test.tsx`
- Seniors: level chip filter shows a visible caption (`senior-level-chip-caption`) whose
  text changes across the cycle (complete -> incomplete -> clear) when a chip is clicked;
  "More filters" disclosure (`senior-more-filters`) hides the rare facets until opened;
  EsCell renders per row; roster rows are keyboard-operable (DataTable contract) and open
  `member-profile-modal`.
- Cadets: tiles - `cadets-tile-ready`, `cadets-tile-tig`, `cadets-tile-inprogress` are
  buttons that toggle the state filter (URL `state=` param via MemoryRouter location);
  the HFZ tile is static and NOT a button; phase strip nodes are not buttons in the
  roster; EsCell shows the expired verdict for a cadet with `expired: 1`.
- Both: axe `{ pageLevel: true }`.

### `src/pages/Reports.test.tsx`, `src/features/reports/ReportViewer.test.tsx`, `src/features/reports/format.test.ts`
- format.test.ts: `groupByCategory` buckets in `REPORT_CATEGORIES` order, drops empty
  groups, puts unknown tags under the "Other" label; `primaryCategory` first-match rule.
- Reports.test.tsx: resting catalog is grouped under category subheadings; a search or a
  category selection flattens it; the category control is a `FilterMenu` (role menu) and
  there is exactly ONE clear-categories control (inside the popover); each report row has
  a trailing chevron and is a button; selecting a report mounts the viewer.
- ReportViewer.test.tsx (mock `jspdf`, `jspdf-autotable`, `html2canvas`, stub
  `URL.createObjectURL`): CSV export shows a `role="status"` "Downloaded <file>" line;
  a rejected PDF export shows the error Banner and the button remains ENABLED with
  `aria-disabled`/`aria-busy` during the run (never the `disabled` attribute), and focus
  stays on the button after completion; switching `report` (rerender with a new id, the
  parent uses `key={report.id}`) clears both the status line and the error.

### `src/pages/OrgChart.test.tsx`
Code: OrgChart.tsx — effects (764-818), testids `orgchart-header-band` (the live band),
`orgchart-export-band` (the capture-only copy, present only while exporting),
`orgchart-overflow-bar`, `orgchart-scroll-left/right`, `orgchart-recenter`,
`orgchart-toggle-fit-width`, `orgchart-canvas`, `orgchart-node-toggle-<id>`,
`orgchart-group-toggle-<id>`, `orgchart-list-member-<capid>`, `orgchart-mobile-list`.
- The live header band (`orgchart-header-band`) is NOT a descendant of the scroll canvas
  (`orgchart-canvas`) at rest, and `orgchart-export-band` is absent at rest.
- Toolbar exposes Fit to Width, Hide vacant, Command chain as checkboxes and a Recenter
  control; the overflow bar text form is "About N% of this chart fits the window..." -
  drive `updateOverflow` by mocking `getBoundingClientRect`/`scrollWidth` on the canvas
  (Object.defineProperty on the element) or assert the pure percentage helper if
  extracted.
- Clicking a member name opens the shared `member-profile-modal`.
- The recentre-on-expand decision (`wasInView && !rootInView()`, 793) is a pure predicate
  in spirit: if you cannot drive rAF reliably, extract nothing - instead assert that
  "Expand all" followed by `vi.runAllTimers()` calls `scrollTo`/sets `scrollLeft` on the
  canvas when the mocked root rect is off-screen, and does not when it is on-screen.
- axe `{ pageLevel: true }`.

### `src/components/Layout.test.tsx`
Code: Layout.tsx — `chipVerdict` (198-203), brand link (246-258), header controls, user
menu (itemClass 78, trigger 90-99). Render `<Layout me={me}><p>page</p></Layout>` with
`/api/meta` overridden to `metaFailedRun` for the verdict case.
- With a verdict (failed run): the brand `NavLink` (`aria-label="Readiness Hub home"`)
  has `max-sm:hidden` on the LINK itself; without a verdict it does not, and the mark
  is present.
- Header controls carry `max-lg:` 44px tokens: account trigger `max-lg:h-11 max-lg:w-11`,
  menu items `max-lg:min-h-11`, hamburger and AsOfChip/UnitSelector triggers likewise.
- Account menu: `aria-haspopup="menu"`, opens on click, Admin item present only for
  `role === 'admin'`, Escape closes.
- Primary nav lists the six items in order; Admin is NOT in the tab row.
- axe `{ pageLevel: true }`.

## Area G — date voice

### `src/components/dates.test.ts`
Code: dates.ts — `render` (43-47), extract formatters on UTC (51-66), stamp formatters
on the viewer's clock (82-96), `formatMonthKey` (101).
- `formatExtractDate('2026-08-28T03:24:00Z')` equals the UTC-calendar day formatted with
  `{year:'numeric',month:'short',day:'numeric'}` (build expected via
  `toLocaleString(undefined, {..., timeZone:'UTC'})`), and `formatExtractDateTime` ends
  with "UTC".
- `formatStampDate` of the same instant equals the LOCAL-calendar rendering (may differ
  from the extract day west of UTC - assert the relationship, not a literal).
- Unparseable input renders verbatim.
- `formatMonthKey('2026-08')` -> "Aug 2026" style (locale-safe expected).

### `src/features/home/format.test.ts`
- `greetingFor`: 0-11 morning, 12-16 afternoon, 17-23 evening (table test).
- `firstNameOf('900010','900010@example.org','Capt Doe, Jane') === 'Jane'`;
  `firstNameOf('Ada Admin', ...) === 'Ada'`; all-numeric everywhere -> `''`.
- `nextActionLead` drops the "Remaining:" clause and rewords time-in-grade as remaining.
- `fractionOf('8 of 12 months')` -> `{ current: 8, required: 12 }`; non-fractions -> null.
- `humanizeCron('0 4 * * *')` -> "Daily at 04:00"; unknown -> null.
- `longDate`/`fullDateLong`/`dateTimeShort`: no hard-coded locale (equal to the
  `undefined`-locale rendering).

### `src/features/home/changelog.test.ts`
- `parseChangelog` caps entries at `WHATS_NEW_CAP` and per-area at
  `WHATS_NEW_AREA_CAP`; ignores headings that are not releases (read the parser).

## Area H — accessibility sweep

### `src/test/a11y.pages.test.tsx`
One `it` per page, each rendering the page with the area fixtures installed and asserting
`expectNoA11yViolations(container, { pageLevel: true })` after the main content appears
(`await screen.findByTestId(...)`). Pages: Home, UnitOverview (both scopes), Seniors,
Cadets, Reports (catalog + one report open), OrgChart, Login. Any rule you must disable
gets a one-line reason in the test.

---

## Testid vocabulary already in the app (use these before inventing new ones)

home-greeting home-hero-unit home-progress-checklist-met home-progress-full-record
home-progress-next-action home-progress-unmatched home-unit-findings home-unit-meeting
home-unit-verdict home-version · overview-masthead overview-verdict findings-queue
respond-findings-open respond-findings-modal respond-findings-handled-list
respond-finding-reason-<id> respond-finding-submit-<id> respond-finding-restore-<id>
respond-finding-error-<id> · recruiting-section recruiting-chart recruiting-chart-tooltip
es-readiness-section es-deep-dive-button es-deep-dive-modal es-position-<id>
es-roster-row-<capid> cadet-program-section pd-section pd-level-<id> personnel-section
personnel-open-renewal-report participation-section logistics-section adoption-section
adoption-unit-<id> adoption-user-<id> · senior-row-<capid> senior-card-<capid>
senior-level-chip-<id> senior-level-chip-caption senior-more-filters senior-filter-bar
senior-track-pips-<capid> seniors-tile-total seniors-tile-showing seniors-tile-promotable
cadet-row-<capid> cadet-card-<capid> cadet-nextbar-<capid> cadet-phasestrip-<capid>
cadets-tile-total cadets-tile-ready cadets-tile-tig cadets-tile-inprogress cadets-tile-hfz
member-profile-modal profile-level-card-<id> level-detail-modal cadet-achievement-modal
es-skill-tree-modal · report-row-<n> (a viewer TABLE row index, not a report id)
report-card-<id> report-generate-<id> report-search report-tag-filter report-catalog-toggle
report-viewer report-viewer-close report-export-csv report-export-pdf report-export-status ·
orgchart-canvas orgchart-header-band orgchart-export-band orgchart-overflow-bar
orgchart-scroll-left orgchart-scroll-right orgchart-recenter orgchart-toggle-fit-width
orgchart-toggle-hide-vacant orgchart-toggle-command-chain orgchart-node-<id>
orgchart-node-toggle-<id> orgchart-group-toggle-<id> orgchart-member-<capid>
orgchart-list-member-<capid> orgchart-mobile-list orgchart-export-png orgchart-export-pdf ·
as-of-chip
as-of-chip-compact filter-rank filter-duty filter-track filter-state filter-menu-done
feedback-open feedback-submit · dev-login-member-input dev-login-member-submit
