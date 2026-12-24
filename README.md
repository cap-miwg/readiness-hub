# CAP Readiness Hub

**See where you stand, what comes next, and how to help the person beside you.**

The Readiness Hub reads your wing's CAPWATCH records, checks them against current CAP regulations, and says what's next in plain words. eServices is always the official record. The Hub makes it easier to read.

![A cadet's page: the whole program as a climb, with an aircraft at the cadet's current step](docs/images/cadet.png)

<sub>Everyone in these pictures is invented.</sub>

## What members see

- **My page.** Seniors see their uniform: grade, nameplate, and the ribbons on record in order of precedence, then what to do next. Cadets see the whole program as one climb, with a CAP Cessna at the step they've reached.
- **Anyone's page.** Every signed-in member can look up anyone else and print a one-page sit-down sheet. A flight sergeant can help a new cadet without waiting for someone with eServices access.
- **Squadron, Cadets, Seniors.** Who's ready to promote, who needs what, and what one meeting could do the most good.
- **Missions.** The teams a unit could actually send, counting each person once.
- **Staff.** Who does what, and which positions are open.
- **Reports.** Lists to print or open in a spreadsheet, including Quality Cadet Unit Award tracking and commander terms.

Every unit page also works for a group or the whole wing.

![A squadron page with its guidon, the most useful next step, and every member in formation](docs/images/squadron.png)

## Try it

You need Docker. Nothing here uses real members.

```
git clone https://github.com/cap-miwg/readiness-hub && cd readiness-hub
./quickstart.sh --demo
```

Open http://localhost:8080 and sign in as `admin@example.org`, then use **Find a member** to open anyone in the demo wing.

To run it for your wing, follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). It takes a small server, a Google sign-in client, and someone with CAPWATCH download permission.

## Where the numbers come from

Every rule is listed with its regulation in [docs/rules/RULES.md](docs/rules/RULES.md), along with what we couldn't verify and what is our own judgment. If a number looks wrong, use the link at the bottom of any page, or open an issue. Please leave out names.

## Member information

- Social Security numbers, gender, ethnicity, profession and education are dropped as the file is read. They never reach the database.
- The pages never show birth dates, home addresses, phone numbers or parent contacts.
- Any member with a wing account can see any other member's progress. That's a deliberate choice: people help each other best when they can see what's needed. If your wing needs something tighter, decide that before you launch.
- This repository is public. Never commit member data, and never attach it to an issue.

More in [docs/CAPWATCH.md](docs/CAPWATCH.md).

## Working on it

```
docker compose up db -d
cd server && npm ci && npm run dev     # API on :8080
cd web && npm ci && npm run dev        # Pages on :5190
```

`npm test` in each folder. How it fits together: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

The original Google Apps Script version is on the [`v1.11.0`](https://github.com/cap-miwg/readiness-hub/releases/tag/v1.11.0) tag. Moving from it: [docs/MIGRATION-V1.md](docs/MIGRATION-V1.md).

## License

MIT. Built by Civil Air Patrol volunteers. Not an official publication of CAP or the U.S. Air Force. CAP insignia and ribbons are drawn from CAPR 39-1 and CAPR 39-3; the CAP logo is not included.
