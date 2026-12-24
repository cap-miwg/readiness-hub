# How it fits together

One Node service (`server/`) answers the API and serves the built pages (`web/`). PostgreSQL holds the records. Nothing else.

## Records in

`server/src/ingest` takes the CAPWATCH ZIP by nightly download, admin upload or command line. It reads columns by name, keeps only the ones listed in `ingest/tables.ts`, and never writes the ZIP to disk. New records load beside the old ones and swap in together, so pages never see half a load. A file that is missing tables or much smaller than last time is refused.

## Rules

`server/src/domain` holds the CAP rules as plain functions that take a date. `constants/` has the tables; corrections to v1's tables live in one override file with citations. Results are computed once per load into `computed_*` tables. Anything that depends on today's date is worked out when the page is opened.

`docs/rules/RULES.md` is the readable version. Change the two together.

## Pages

| Endpoint | Behind |
|---|---|
| `/api/record`, `/api/record/:capid` | My page and every member's page (`server/src/api/record.ts`) |
| `/api/board/:orgid?sub=1` | Squadron, Cadets, Seniors, Missions, for any unit, group or wing (`api/board.ts`) |
| `/api/find?q=` | Member search |
| `/api/orgs/:orgid/es`, `/orgchart`, `/participation` | Mission teams, staff, turnout |
| `/api/reports/:id` | Reports |
| `/api/admin/*` | Loading records, notices, usage, activity log |

The web app is React with no component library and one stylesheet (`web/src/styles/app.css`). `web/src/art` draws the insignia, ribbons, guidon and aircraft as vectors; run the dev server and open `/art.html` to see them all.

## Design rules worth keeping

- **Lead with what to do.** Every page opens with one plain sentence, then the evidence.
- **Seniors and cadets are different.** Seniors get their record; cadets get the climb.
- **The art means something.** A ribbon is there because it was earned. The aircraft sits where the cadet is.
- **Say what you don't know.** If something came due after the records were pulled, say "check eServices", not "overdue".
- **Easy on older eyes.** Body text is 18 pixels, and color always comes with a word or an icon.
- **The CAP logo is used as supplied**, on white or Symbol Blue, with clear space.

## Who can see what

Any signed-in member can see any member's progress. That is a decision, not an oversight. Birth dates, contacts and parent information are never sent to the pages. Admins can load records and read the activity log. Sign-in is Google, limited to the wing's domains; every change is checked for origin.
