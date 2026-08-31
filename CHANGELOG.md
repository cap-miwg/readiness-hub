# Changelog

The What's New panel on the Home page is built from this file at build time.
Format: one `## version` heading per release, `### area` subheadings, short
plain-language entries members can understand.

## 2.0.0 (unreleased)

### Home
- Home is now your page: My Progress (your next promotion requirement,
  in plain English) and My Unit (your unit's health at a glance, and when
  it meets), plus announcements and release notes.

### Unit Overview
- A ranked Needs Attention queue leads the page: the three to five things
  worth acting on this week, each with a link that goes there.
- Clear or annotate a finding with a reason so your dashboard reads clean.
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
