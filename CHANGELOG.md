# Changelog

## Unreleased

- Specialty track checklists now see CAP pilot ratings, so the Standardization/Evaluation items about instructor and check pilots can be ticked.
- A qualification that lapsed still counts where the guide asks to earn it, including while it is being retrained and after more than two years.
- Items that ask to stay current or keep a qualification now need one held today.

## 3.0.1 (29 December 2026)

- A link to the Hub goes straight to your page when your browser is already signed in to your wing Google account. The first visit may ask you to confirm. Signing out leaves you signed out.
- Links to a page inside the Hub open that page after you sign in, instead of your own.

## 3.0.0 (24 December 2026)

A new Hub, built around people instead of dashboards. **This replaces the Google Apps Script version and is a breaking change.** See [UPGRADING.md](UPGRADING.md).

### Pages
- Your own page, starting with what to do next. Seniors see their grade and ribbons; cadets see the whole climb.
- Look up any member, and print a one-page sheet to sit down with them.
- The Cadets page lists who needs what, with the things that would promote the most cadets first.
- Open a specialty track to see everything the next rating asks for, from CAP's own study guide. Exams, courses, levels, qualifications and time in the job are checked against the record; the rest is a list to work through with a mentor, and it prints. All 21 tracks with a current guide are covered. See [docs/rules/TRACKS.md](docs/rules/TRACKS.md).
- The Seniors page shows who is ready to promote, who is one level away, and who has passed a rating exam and only needs to ask.
- Safety education: each member's page says whether this month's is done, and each unit sees its last 12 months and who hasn't been recorded yet.
- Missions counts each person once, so the teams it shows are teams you could send. When a unit can't fill one, it shows the closest unit that can.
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
- Notes people send go to the people who run that Hub, and nobody else. An admin can share one with the project: the Hub takes the names out, shows the copy, and fills in the public form.
- Notes can also be copied to a private GitHub repository, without names, so you get an email and a to-do list. It's off until you [set it up](docs/DEPLOYMENT.md#get-notes-on-github).

### Running it
- A page to try it in your browser, with a made-up wing or your own CAPWATCH file. The file never leaves your computer. The made-up members hold only the grades, positions, ratings and board seats CAP's rules allow, and a test keeps it that way.
- A ready-made Google Cloud setup, with a hard monthly spending cap. See [deploy/google-cloud](deploy/google-cloud/README.md).
- An upgrade guide, with a prompt and a skill that let Claude do the work with you.

Version 2 was a rebuild that was never released. Its work is in version 3.

## 1.11.1 (24 December 2026)

The last version 1. A security fix, and saving the eServices login works from the Apps Script editor. On the [`v1` branch](https://github.com/cap-miwg/readiness-hub/tree/v1).

## 1.11.0 (17 February 2026)

CAPWATCH download for the Apps Script version.
