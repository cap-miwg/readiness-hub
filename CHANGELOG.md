# Changelog

## 3.0.0-rc.2 (24 December 2026)

- The Staff page opens as a short chart: who runs each office, with everyone else folded beneath. Open one, or open everything.
- Every cadet in the unit is on the Staff page, by grade, with any position under their name.
- Committees and boards show their chair and members, and which required ones aren't in eServices yet.
- Every position a member holds now shows. The old chart showed each person once, so about one in four assignments were missing.
- The commander is only the person with that exact title. An encampment commander no longer appears beside the wing commander, and a wing no longer shows a squadron's cadet commander.
- Offices follow the charts in CAPR 30-1 for each kind of unit. Groups and squadrons below are listed with their commanders.
- Grade insignia are the real ones: the colonel's eagle, oak leaves, and chevrons checked against CAPR 39-1.
- Encampment commanders and commandants of cadets count as needing the Advanced Cadet Protection course.

## 3.0.0-rc.1 (24 December 2026)

A new Hub, built around people instead of dashboards. **This replaces the Google Apps Script version and is a breaking change.** See UPGRADING.md.

- Your own page, starting with what to do next. Seniors see their grade and ribbons; cadets see the whole climb.
- Look up any member, and print a one-page sheet to sit down with them.
- The Cadets page lists who needs what, with the things that would promote the most cadets first.
- Missions counts each person once, so the teams it shows are teams you could send.
- The ribbon rack is worked out from the whole record, follows the senior or cadet chart, and says why each ribbon is there.
- Orientation flights show the five powered flights. CAP ended the glider program in November 2025.
- Rules checked against current CAP regulations and corrected. See docs/rules/RULES.md.
- Dates count from today, not from the last load: ages, time as a member, fitness credit, Cadet Protection and mission teams.
- Reports leave out ages, birthdays and email addresses for everyone but admins.
- Notes people send are listed for admins and stay on your server.
- Works on a phone, with bigger type and stronger contrast.
- A ready-made Google Cloud setup, with a hard monthly spending cap. See deploy/google-cloud.
- A page to try it in your browser, with a made-up wing or your own CAPWATCH file. The file never leaves your computer.
- The Cadet Wingman Course counts from either place eServices records it.
- An upgrade guide, with a prompt and a skill that let Claude do the work with you.

## 2.0.0-review.20260905.5 (local review)

### Member workspaces
- Senior and Cadet Dashboards now open with progress cards showing the next education stage or achievement, requirement progress, and member context. Detailed rosters remain one click away.
- Follow-up views turn promotion readiness, approvals, ES renewals, track gaps, HFZ needs, and 90-day cadet check-ins into working lists.
- Unit summaries stay stable as you filter. Search, removable filter chips, and paginated cards keep larger units manageable.

### Reports and people
- Reports now has a searchable library, category navigation, and shortcuts for training, renewals, and promotions. Open reports get a focused output view with CSV and PDF actions.
- Org Chart now pairs staffing coverage with a searchable people-and-positions directory, clearer command hierarchy, and a bounded chart canvas. Phone layouts emphasize the position directory.

## 2.0.0-review.20260905.4 (local review)

### Readiness details
- Every readiness area now leads with its meaning and next action, followed by grouped evidence and an expandable explanation of the figures.
- Member records make promotion readiness, checklist completion, and recorded approvals easier to distinguish. Longer detail sheets keep their title and controls in reach.

### Everyday use
- Find seniors and cadets by name or CAPID directly in the roster. Empty searches offer a quick reset.
- ES details separate training records from member counts and explain when names are unavailable in the selected scope.
- Cadet phase totals account for records without a phase. Findings show the full open total even when only the top priorities are listed.

### Administration
- Admin work is grouped into data operations, member experience, and governance. Audit history is searchable, and import file results are readable on phones.
- Import controls now reflect the server's existing permissions and explain when imports are disabled.

## 2.0.0-review.20260905.3 (local review)

### Design
- A persistent desktop navigation rail, calmer surfaces, and clearer page headings make the Hub easier to scan. The unit action list sits beside a compact readiness snapshot.
- Preferences now saves table spacing and reduced motion in your browser, with a section-layout reset.

### Everyday use
- Member, level, achievement, and ES detail sheets can retry failed requests without closing.
- Clearing report filters resets search and categories together. Report actions fit narrow phones, and roster tables keep scrolling inside their own area.
- Publishing an announcement clears the draft after success, while a failed submission keeps your work for retry.

## 2.0.0-review.20260905.2 (local review)

### Unit Overview
- Findings now lead the unit brief, with scope controls beside the unit name and smaller indicators below the worklist.
- Jump directly to a readiness area. Unavailable data and missing recent attendance remain visible when sections are collapsed.

### Reliability
- Open-finding totals include items beyond the five displayed priorities. Pages load individually and offer recovery if loading is interrupted.

## 2.0.0-review.20260905 (local review)

### Data freshness
- Open dashboards check for new imports and refresh their figures. Refresh data on Home checks again immediately.
- Extract dates and ingest status now distinguish CAPWATCH from adoption imports. The data panel shows the configured schedule and timezone.

### Home
- Handled findings remain distinct from resolved conditions. Failed data requests offer retry controls.

## 2.0.0 (unreleased)

### Home
- Home is now your page: My Progress (your next promotion requirement,
  in plain English) and My Unit (your unit's health at a glance, and when
  it meets), plus announcements and release notes.

### Unit Overview
- A ranked Needs Attention queue leads the page: the three to five things
  worth acting on this week, each with a link that goes there.
- Clear or annotate a finding with a reason to record how it is being handled.
  Cleared items move to a log with who cleared them and why, and roll up
  into a wing report.
- Every score shows what it is out of (like 66/100) with a small info
  button that explains what it measures.
- Emergency Services is now Operations and Emergency Services: it shows the
  unit's assigned vehicles, and the old "Risk" score reads as "Resilience"
  (higher is better).
- Recruiting shows a full width strength graph you can hover, with a 6 or
  12 month view.
- Sections are collapsible and remember your layout; collapsed sections
  still show their score, state, and alert count.
- Participation: meeting attendance trends from the CAPWATCH attendance log.
- Logistics: vehicle and equipment status for units that track them.

### Seniors and Cadets
- The rosters are visual again: a level progress strip for each senior and
  a phase strip for each cadet, instead of a line of text.
- Click a level to see its task by task checklist; open a member to see
  their Emergency Services training skill tree.
- Cadets get a phase timeline and milestone awards in their profile, and a
  segmented requirement bar for the next achievement.
- Member profiles no longer show a date of birth or exact age; cadets show
  only an Under 18 flag.

### Org Chart
- A titled header band and clearer node cards, and the whole wide chart now
  exports correctly to PNG and PDF.

### Reports
- Every export prints the extract date it was built from.
- New reports for attendance and logistics data, and a Cleared Findings Log.

### Design
- The whole app moved to the official CAP brand: Symbol Blue and Silver Gray,
  with scarlet and yellow reserved for things that actually need attention.
  A healthy unit reads as a calm page.
- CAP brand typography (Rajdhani for headings and figures, Ubuntu for text),
  now a step larger so pages read comfortably on a laptop.
- Content sits in raised white panels on a soft canvas, uses more of the
  screen width, and every section is a real collapsible box again.
- The gradient banner is gone; a thin Symbol Blue bar and your deployment's
  official logo sit in the top bar.
- Every panel, section, and modal now has a Symbol Blue tinted header band,
  clickable links are consistent outline buttons, and dense sections use the
  full width in two columns.

### Navigation
- One-row top bar: the unit selector (with charter numbers back, grouped by
  command structure) and the data-age chip moved up next to the tabs.
- On phones, navigation collapses into a menu button.

## 1.11.0 (2026-02-17)
- Final Apps Script release. v1 remains available on the `v1.11.0` tag.
