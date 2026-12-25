# Changelog

## 3.2.0 (unreleased)

- **Notes people send can go to GitHub.** Each one can open an issue in a private repository, so you get an email and a to-do list. Names, CAP IDs, phone numbers and the sender are taken out first, and nothing is sent to a public repository. It's off until you [set it up](docs/DEPLOYMENT.md#get-notes-on-github).
- **Admin shows what's new.** The menu counts notes nobody has handled, and each one can be marked handled.
- **Share what would help everyone.** An admin can pass a note to the project: the Hub takes the names out, shows the copy, and fills in the public form. The Hub never sends a note to the project by itself.
- **The made-up wing follows the regulations.** Its members now hold only the grades, positions, ratings and board seats CAP's rules allow, starting with the cadet commander, who has to be a cadet officer (CAPR 60-1 Table 4.1). A test checks it on every change.

## 3.1.0 (24 December 2026)

- **Specialty tracks.** Open a track to see everything the next rating asks for, from CAP's own study guide. Exams, courses, levels, qualifications and time in the job are checked against the record; the rest is a list to work through with a mentor, and it prints. The Seniors page shows who has passed the exam and only needs to ask. All 21 tracks with a current guide are covered. See [docs/rules/TRACKS.md](docs/rules/TRACKS.md).
- **Safety education.** Each member's page says whether this month's is done, and each unit sees its last 12 months and who hasn't been recorded yet.
- **Towns and close neighbors.** Units show the town they meet in, and Missions shows the closest ground team, aircrew and drone team to call.
- **Two new reports:** safety education, and specialty ratings within reach.

To upgrade, install it over 3.0 and load CAPWATCH once. The two files it now reads, `SafetyBriefingsMonthly.txt` and `OrgAddresses.txt`, come with the full download.

## 3.0.0 (24 December 2026)

A new Hub, built around people instead of dashboards. **This replaces the Google Apps Script version and is a breaking change.** See [UPGRADING.md](UPGRADING.md).

### Pages
- Your own page, starting with what to do next. Seniors see their grade and ribbons; cadets see the whole climb.
- Look up any member, and print a one-page sheet to sit down with them.
- The Cadets page lists who needs what, with the things that would promote the most cadets first.
- Missions counts each person once, so the teams it shows are teams you could send.
- The Staff page shows who runs each office, every position a member holds, every cadet by grade, and the unit's committees and boards. It's laid out as CAPR 30-1 draws each kind of unit, and names required committees that aren't in eServices yet.
- Works on a phone, with bigger type and stronger contrast.

### Rules and records
- Rules checked against current CAP regulations and corrected. See [docs/rules/RULES.md](docs/rules/RULES.md).
- The ribbon rack is worked out from the whole record, follows the senior or cadet chart, and says why each ribbon is there.
- Grade insignia are the real ones, checked against CAPR 39-1.
- Orientation flights show the five powered flights. CAP ended the glider program in November 2025.
- Dates count from today, not from the last load: ages, time as a member, fitness credit, Cadet Protection and mission teams.
- The Cadet Wingman Course counts from either place eServices records it.
- Encampment commanders and commandants of cadets count as needing the Advanced Cadet Protection course.

### Privacy
- Reports leave out ages, birthdays and email addresses for everyone but admins.
- Notes people send are listed for admins and stay on your server.

### Running it
- A page to try it in your browser, with a made-up wing or your own CAPWATCH file. The file never leaves your computer.
- A ready-made Google Cloud setup, with a hard monthly spending cap. See [deploy/google-cloud](deploy/google-cloud/README.md).
- An upgrade guide, with a prompt and a skill that let Claude do the work with you.

Version 2 was a rebuild that was never released. Its work is in version 3.

## 1.11.1 (24 December 2026)

The last version 1. A security fix, and saving the eServices login works from the Apps Script editor. On the [`v1` branch](https://github.com/cap-miwg/readiness-hub/tree/v1).

## 1.11.0 (17 February 2026)

CAPWATCH download for the Apps Script version.
