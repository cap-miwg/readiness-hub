# Moving from v1

v1 is the Google Apps Script application. v3 is a small web service that reads the same CAPWATCH data. They can run side by side, and turning v1 off is the last step.

## What changed for members

| v1 | v3 |
|---|---|
| Home page with links | Your own page, starting with what to do next |
| Senior and Cadet Dashboards | Seniors and Cadets pages that lead with who needs what, and a page for every member |
| Unit Overview scores | The teams a unit can send, who's ready, who needs to renew, strength and turnout. The 0 to 100 scores are gone: nobody could say what a 66 meant |
| ES skill tree | Qualifications, trainees and task lists on each member's page and the Missions page |
| Org Chart | Staff, with open positions |
| 20 reports | All of them, in plain language, plus commander terms and attendance |
| Loads the whole wing into your browser | Loads one page at a time |
| Cadet birth dates and parent emails on screen | Not shown |

## Numbers that will look different

v3 corrects rules v1 had wrong. Some members v1 called promotable aren't yet, and some it held back are. The full list with regulations is in [rules/RULES.md](rules/RULES.md). The ones people will notice:

- Captain to major takes four years and major to lieutenant colonel takes five.
- A new senior member needs six months before second lieutenant.
- Lieutenant colonels aren't shown as working toward colonel, which is a special appointment.
- Senior NCO grades need selection to a position, and each needs a different one.
- Completing the Cadet Protection Advanced course renews Basic.
- One person can't fill two seats on the same mission team, so team counts drop.
- Either/or prerequisites count as either/or.
- Orientation flights close at 18.

## Switching over

1. Run v3 next to v1 for two weeks. Ask three or four squadrons to compare it with eServices.
2. Put v3's address on the wing intranet page and tell members.
3. Leave v1 up for a month as a fallback.
4. Turn off v1's daily triggers and web app. If another project reads the CAPWATCH folder v1 fills, move that download first.
5. Remove v1's database spreadsheet once nobody needs it. It holds the whole wing's records.
