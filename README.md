# CAP Readiness Hub

**See where you stand, what comes next, and how to help the person beside you.**

The Readiness Hub reads your wing's CAPWATCH records, checks them against current CAP regulations, and says what's next in plain words. eServices is always the official record. The Hub makes it easier to read.

### [Try it now in your browser](https://cap-miwg.github.io/readiness-hub/)

Look around a made-up wing, or open your own CAPWATCH file. Nothing to install, and your file never leaves your computer.

![A cadet's page: the whole program as a climb, with a CAP aircraft at the cadet's current step and the next grade beside it](docs/images/cadet.jpg)

<sub>Everyone in these pictures is invented.</sub>

## What members see

**My page.** Seniors see their uniform: grade, nameplate, and the ribbons they've earned and may wear, with the reason for each. Cadets see the whole program as one climb. Both start with the one thing to do next.

![A senior member's page: grade insignia, nameplate and ribbon rack, with the next thing to do](docs/images/senior.jpg)

**Specialty tracks.** Open one to see everything the next rating asks for, from CAP's own study guide. What eServices can prove is checked off. The rest is a list to work through with a mentor.

![A specialty track: exams, courses and time in the job checked off, and the tasks left to do with a mentor](docs/images/track.jpg)

**Squadron, Cadets, Seniors, Missions.** Who's ready to promote, who needs what, and the teams a unit could really send, counting each person once. If your unit can't fill a team, Missions shows the closest one that can. Safety education is there month by month. Every unit page also works for a group or the whole wing.

| | |
|---|---|
| ![A squadron page with its guidon and every member in formation](docs/images/squadron.jpg) | ![The Cadets page: every cadet placed on the climb](docs/images/cadets.jpg) |
| ![The Seniors page: members on the steps of Levels 1 to 5](docs/images/seniors.jpg) | ![The Missions page: how many ground teams, aircrews and other teams a unit could send](docs/images/missions.jpg) |

**Anyone's page.** Every signed-in member can look up anyone else and print a one-page sheet to sit down with. A flight sergeant can help a new cadet without waiting for someone with eServices access.

**Staff.** Who runs each office, every cadet by grade, the unit's committees, and which positions are open. It's laid out the way CAPR 30-1 draws each kind of unit.

**Reports.** 26 lists to print or open in a spreadsheet, including the Quality Cadet Unit Award and commander terms.

**On a phone,** at the meeting, where it's needed.

![The cadet, squadron and missions pages on a phone](docs/images/phone.jpg)

## Pick your way in

| You want to | Do this | Costs |
|---|---|---|
| See it, or check your squadron now and then | [Open it in your browser](https://cap-miwg.github.io/readiness-hub/) with your CAPWATCH ZIP | Nothing |
| Run it on one computer | `./quickstart.sh --demo`, below | Nothing |
| Run it for a wing on Google Cloud | [One command](deploy/google-cloud/README.md), with a hard monthly spending cap | About $14 to $18 a month |
| Run it for a wing on your own server | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Your server |
| Move from version 1 | [UPGRADING.md](UPGRADING.md) | |
| Have Claude do the work with you | [The prompt and the skill](UPGRADING.md#let-claude-do-it-with-you) | |

To run it on your computer you need Docker. On Windows, use WSL.

```
git clone https://github.com/cap-miwg/readiness-hub && cd readiness-hub
./quickstart.sh --demo
```

Open http://localhost:8080, sign in as `admin@example.org`, and use **Find a member** to open anyone in the made-up wing.

> **Version 3 is new.** Its numbers were checked against Michigan Wing's records. Michigan's own site is being set up now, so Google sign-in hasn't been used on a live site yet. Tell us if it gives you trouble. **Still on version 1?** Install [1.11.1](https://github.com/cap-miwg/readiness-hub/releases/tag/v1.11.1), which closes a security hole.

## Where the numbers come from

Every rule is listed with its regulation in [docs/rules/RULES.md](docs/rules/RULES.md), along with what we couldn't verify and what is our own judgment. If a number looks wrong, use the link at the bottom of any page to tell the people who run your Hub. Notes stay with them; the Hub never sends one here by itself. For something every wing would run into, [open an issue](https://github.com/cap-miwg/readiness-hub/issues/new/choose). Please leave out names and CAP IDs.

## Member information

- Social Security numbers, gender, ethnicity, profession and education are dropped as the file is read. They never reach the database.
- Members never see birth dates, home addresses, phone numbers or parent contacts. Administrators see birth dates in one report, for cadets about to turn 18 or 21.
- Any member with a wing account can see any other member's progress. That's a deliberate choice: people help each other best when they can see what's needed. If your wing needs something tighter, decide that before you launch.
- This repository is public. Never commit member data, and never attach it to an issue.

More in [docs/CAPWATCH.md](docs/CAPWATCH.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## Working on it

```
docker compose up db -d
cd server && npm ci && npm run dev     # API on :8080
cd web && npm ci && npm run dev        # Pages on :5190
```

Run `npm test` in each folder. `npm run build:preview` in `web` builds the try-it page. How it fits together: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). A change to a rule needs its regulation in RULES.md and a test.

Version 1, the Google Apps Script app, lives on the [`v1` branch](https://github.com/cap-miwg/readiness-hub/tree/v1).

## License

MIT. Built by Civil Air Patrol volunteers. Not an official publication of CAP or the U.S. Air Force. CAP insignia and ribbons are drawn from CAPR 39-1 and CAPR 39-3; the CAP logo is not included.
