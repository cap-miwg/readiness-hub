# Moving from version 1 to version 3

Version 1 was a Google Apps Script project on top of a Sheet. Version 3 is a small web service with its own database. It reads the same CAPWATCH file, so **there is no data to move**. You set up the new one, load CAPWATCH, compare the two, and turn the old one off last.

(Version 2 was a rebuild we tested and never released. Its work is in version 3.)

## Should you?

- **You run version 1 and it's enough.** Stay. Install [1.11.1](https://github.com/cap-miwg/readiness-hub/releases/tag/v1.11.1), which closes a security hole. It won't get new features, and some of its promotion rules are out of date.
- **You're a squadron.** Try [the browser version](https://cap-miwg.github.io/readiness-hub/) first. Open your CAPWATCH ZIP when you need it. No server, no cost, nothing to look after.
- **You're a wing or group that wants every member to use it.** Move to version 3.

## What breaks

| Version 1 | Version 3 | What you do |
|---|---|---|
| Runs inside Google Apps Script, free | Runs on a small server with Docker | [Set one up](#the-steps), about $14 to $18 a month on Google Cloud |
| Copy and paste `.gs` and `.html` files | Install a release and update it with one command | Your changes to version 1 files don't carry over |
| Data in a Google Sheet | PostgreSQL database | Load CAPWATCH once. Anything else that reads the Sheet needs a new source |
| Web app address from Google | Your own name, such as `readiness.mywing.org` | Ask whoever runs your domain for a name. This can take days, so start here |
| Google knows who's visiting | Its own Google sign-in, limited to your Workspace domain | Create a sign-in client in Google Cloud |
| Could be embedded in a Google Site | Can't be embedded. Google's sign-in page refuses to open inside another page | Link to it from your intranet instead |
| Feedback becomes public GitHub issues | Feedback stays on your server, under Admin. It can also go to a private repository, with names taken out | Revoke the old GitHub token. To get an email for each note, see [Get notes on GitHub](docs/DEPLOYMENT.md#get-notes-on-github) |
| Unit scores from 0 to 100 | Gone. Pages say what to do instead | Tell anyone who was tracking a score |

## Settings

| Version 1 property | Version 3 setting |
|---|---|
| `CAPWATCH_ORGID` | `CAPWATCH_ORGID`, same number |
| `APP_NAME` | `APP_NAME` |
| `APP_SHORT_NAME` | Gone |
| The eServices login saved by `setCapwatchAuthorization` | `ESERVICES_USERNAME` and `ESERVICES_PASSWORD`. Optional: you can load the ZIP by hand instead |
| `LOGO_DRIVE_FILE_ID` | Put the official logo files in the `brand` folder. See [brand/README.md](brand/README.md) |
| `SOURCE_FOLDER_ID`, `DB_SPREADSHEET_ID`, `DB_SHEET_NAME`, `LOGS_SHEET_NAME` | Gone. There's no Drive folder and no Sheet |
| `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_TOKEN`, `GITHUB_API_URL` | Gone. Revoke the token. The new connection has [its own setup](docs/DEPLOYMENT.md#get-notes-on-github) and a narrower key |
| `CHATBOT_WEBAPP_URL`, `CHATBOT_API_KEY` | Gone. Revoke the key |
| None | New: `BASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOWED_DOMAINS`, `ADMIN_EMAILS` |

[env.example](env.example) explains each one.

## The steps

Plan to run both side by side for about two weeks.

1. **Install 1.11.1 on version 1** if you haven't, so the one people are using is safe while you work.
2. **Look at version 3 with your own data** in [the browser version](https://cap-miwg.github.io/readiness-hub/). If it's not for you, you've lost nothing.
3. **Get what you need:** a web name, a Google Workspace admin who can create the sign-in client, a member with CAPWATCH download permission, two people to be admins, and an OK from your commander. Any signed-in member can see any other member's progress, so agree on that first.
4. **Set it up**, one of two ways:
   - Google Cloud: [deploy/google-cloud](deploy/google-cloud/README.md). One command, a hard spending cap, daily snapshots.
   - Your own server: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
5. **Load CAPWATCH.** Sign in as an admin, open **Admin**, and get it from eServices or choose your ZIP.
6. **Compare.** Ask three or four squadrons to check people they know against eServices. Some answers will differ from version 1 on purpose. [The list is below](#numbers-that-will-look-different).
7. **Tell people.** Put the link on your intranet where the old one was.
8. **Turn version 1 off** after a month:
   - In Apps Script, delete its triggers: `downloadAndSync`, `syncDriveToSheet` and `collectGoogleAdoptionData`.
   - Check whether another script reads the Drive folder version 1 fills. If one does, move that download first.
   - Under **Deploy > Manage deployments**, archive the web app.
   - Delete the database Sheet when nobody needs it. It holds your whole wing's records.
   - Revoke the GitHub token and chatbot key.

**To go back:** until step 8, version 1 is still running. Put its link back. Nothing in version 3 changes version 1, your Sheet or eServices.

## Let Claude do it with you

This repository includes a skill that teaches [Claude Code](https://claude.com/claude-code) how to set up, upgrade and repair the Hub.

1. `git clone https://github.com/cap-miwg/readiness-hub && cd readiness-hub`
2. Run `claude` in that folder. It finds the skill by itself.
3. Type `/readiness-hub`, or paste this:

```
I run version 1 of the CAP Readiness Hub (Google Apps Script) and want to move to version 3.
Read UPGRADING.md and use the readiness-hub skill in this repository.

Start by asking me what you need to know. Then show me a short plan: what you'll do, what I
have to do, what it will cost each month, and what changes for our members. Wait for my OK.

Rules:
- Never ask me to paste a password, key or member record here. Show me where to type it.
- Never put member data in a commit, an issue or a message.
- Ask before anything that costs money, contacts people, or turns version 1 off.
- Check that each step worked before starting the next. If one didn't, say so plainly.
```

Something broken instead? Use this:

```
Our Readiness Hub isn't working. Use the readiness-hub skill in this repository to find out why.
Here's what people see: <describe it, without names or CAP IDs>
Look before you change anything, tell me the cause, and ask me before you fix it.
```

To use the skill from any folder, copy it: `cp -r .claude/skills/readiness-hub ~/.claude/skills/`. The skill is one readable text file, [SKILL.md](.claude/skills/readiness-hub/SKILL.md), so other assistants can follow it too.

## What changes for members

| Version 1 | Version 3 |
|---|---|
| Home page with links | Your own page, starting with what to do next |
| Senior and Cadet Dashboards | Seniors and Cadets pages that lead with who needs what, and a page for every member |
| Unit Overview scores | The teams a unit can send, who's ready, who needs to renew, strength and turnout |
| ES skill tree | Qualifications, trainees and task lists on each member's page and the Missions page |
| Org Chart | Staff: who runs each office, everyone in it, and open positions |
| 20 reports | Those, in plain language, plus commander terms, attendance and more |
| Loads the whole wing into your browser | Loads one page at a time |
| Cadet birth dates and parent emails on screen | Not shown to members |
| Google account use by unit | Under Admin, if you still produce those two files. See [docs/CAPWATCH.md](docs/CAPWATCH.md) |

## Numbers that will look different

Version 3 corrects rules version 1 had wrong. Some members version 1 called promotable aren't yet, and some it held back are. The full list with regulations is in [docs/rules/RULES.md](docs/rules/RULES.md). The ones people will notice:

- Captain to major takes four years, and major to lieutenant colonel takes five.
- A new senior member needs six months before second lieutenant.
- Lieutenant colonels aren't shown as working toward colonel, which is a special appointment.
- Senior NCO grades need selection to a position, and each needs a different one.
- Completing the Cadet Protection Advanced course renews Basic.
- One person can't fill two seats on the same mission team, so team counts drop.
- Either/or prerequisites count as either/or.
- Orientation flights show the five powered flights, and close at 18.
