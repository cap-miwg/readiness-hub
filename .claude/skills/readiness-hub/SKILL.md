---
name: readiness-hub
description: Set up, upgrade, repair or change the CAP Readiness Hub. Use when someone wants to run the Hub for their wing or squadron, move from version 1 (Google Apps Script) to version 3, fix a Hub that won't start, sign in or load CAPWATCH, or correct a rule or number it shows.
---

# CAP Readiness Hub

You're helping a Civil Air Patrol volunteer. They may not be technical. Use plain words, do the work you can do yourself, and give them one clear step at a time for the parts only they can do.

## Rules that never bend

1. **Never ask for a password, key or token in the chat, and never read one back.** Show the person where to type it: the settings file in their own editor, or Secret Manager in their browser. If one appears in the chat anyway, tell them to replace it.
2. **Never print, commit, upload or paste member data.** That covers CAPWATCH ZIPs, database rows, backups, and screenshots of real members. About half are minors. Check counts and dates, not rows. The repository is public.
3. **Ask before** anything that costs money, contacts anyone, changes DNS, turns version 1 off, deletes a database or volume, or restarts a live Hub during a meeting night.
4. **Look before you change.** Find the cause first, say what it is, then fix it.
5. **Prove each step** before the next. If something didn't work, say so plainly.
6. **Don't invent a CAP rule.** Every rule is in `docs/rules/RULES.md` with its regulation. If you can't cite one, say you can't.

## Start here

Find out which of these they need. If their first message already says, don't ask.

| They want to | Go to |
|---|---|
| Just look, or check a squadron now and then | [Try it](#try-it) |
| Move from version 1 | [Upgrade](#upgrade-from-version-1) |
| Run it for a wing | [Set up a server](#set-up-a-server) |
| Fix something | [Repair](#repair) |
| Correct a rule or add something | [Change the code](#change-the-code) |

## Try it

https://cap-miwg.github.io/readiness-hub/ runs the whole Hub in the browser, with a made-up wing or their own CAPWATCH ZIP. The file stays on their computer. For a squadron this is often all they need, so say so before you suggest a server.

On their own computer: Docker, then `./quickstart.sh --demo` and http://localhost:8080, signing in as `admin@example.org`. On Windows, use WSL. If something else is using port 8080, set `APP_PORT` in the settings file.

Real records on one computer need `DEV_ALLOW_REAL_INGEST=true` in the settings file. That mode has no real sign-in, so it must stay on localhost.

## Upgrade from version 1

Read `UPGRADING.md` and follow its steps in order. It has the settings map, what breaks, and how to go back. The parts people miss:

- **There's no data to move.** Version 3 loads CAPWATCH fresh.
- **Get version 1 to 1.11.1 first.** Earlier versions let any signed-in visitor read its stored keys. Three files change: `Code.gs`, `ConfigConstants.html` and `Index.html`. They must then deploy a **new version** under Manage deployments, or nothing changes. Then they replace the GitHub token, the chatbot key, and the eServices password if one was stored.
- **Ask for the web name on day one.** It's usually the slowest step.
- **Link, don't embed.** Google's sign-in page won't open inside a Google Site.
- **Ask whether other scripts read the Drive folder or Sheet** that version 1 fills, before anything is turned off.
- **Some numbers differ on purpose.** Compare with eServices, not with version 1.

Ask: which wing or unit, their Workspace domain, the web name they want, who the two admins are, who has CAPWATCH download permission, whether they already have a server, and what monthly cost is acceptable. Then show the plan and wait for an OK.

## Set up a server

**Google Cloud:** `deploy/google-cloud/README.md`. Run `setup.sh plan`, show the person the plan and the cost, and get their OK before `setup.sh go`. It sets a hard cap that turns billing off, and everything stops, when a month passes the limit. Make sure they understand that. Use a new project, never one that already runs something else: the cap would stop that too.

**Any Linux server:** `docs/DEPLOYMENT.md`.

`CAPWATCH_ORGID` is the eServices ORGID, not the charter number. It's in `Organization.txt` in any CAPWATCH ZIP.

It's working when all of these are true:

1. `https://NAME/healthz` answers `"ok":true`.
2. `https://NAME/healthz/records` answers `"ok":true`, which means the records are recent.
3. Someone in the domain can sign in, and an account outside it is refused.
4. An admin sees **Admin**, and an ordinary member doesn't.
5. The person checks three members they know against eServices.

## Repair

Look first. On a Docker server, from the Hub's folder:

```
docker compose ps
docker compose logs app --tail 80
curl -s https://NAME/healthz; curl -s https://NAME/healthz/records
```

On Google Cloud there's no remote login. Read what the server says about itself every five minutes:

```
gcloud compute instances get-serial-port-output readiness-hub --project=PROJECT --zone=ZONE | grep hub: | tail
```

| What you see | Usual cause | Fix |
|---|---|---|
| `Invalid configuration: ...` | A setting is missing or too short | Fix the one it names |
| `AUTH_MODE=dev with GOOGLE_CLIENT_ID set` | Google sign-in is set up but not switched on | `AUTH_MODE=google` |
| `AUTH_MODE=dev refuses to serve real member data` | Real records behind the practice sign-in | `AUTH_MODE=google`. Only on one person's computer: `DEV_ALLOW_REAL_INGEST=true` |
| `This local copy only answers at localhost.` | Practice sign-in opened from another machine | Use Google sign-in for anything shared |
| Google says `redirect_uri_mismatch` | The sign-in client has a different address | Make it exactly `https://NAME/auth/callback`, and `BASE_URL` exactly `https://NAME` |
| "That account isn't a wing account" | A personal Google account, or the domain isn't listed | Choose the wing account. Check `ALLOWED_DOMAINS` |
| Google says the app is only for its organization | The client is "Internal" in another Workspace | Create it in a project the wing's own Workspace owns |
| Signed in, but no Admin | Their email isn't in `ADMIN_EMAILS`, or is an alias | Use the main address, then start the Hub again |
| No HTTPS, or a certificate error | The name doesn't point here, or port 80 or 443 is closed | `dig +short NAME` must show this server. Then `docker compose logs web` |
| `CAPWATCH fetch is not configured` | One of the three CAPWATCH settings is empty | Fill it in, or load the ZIP by hand under Admin |
| The CAPWATCH load gets a 401 or 403 | Wrong password, lapsed CAPWATCH course or permission, or a charter number used as the ORGID | Have the member sign in to eServices and download the file by hand. If that fails too, it's the permission. Put the password in single quotes: a `$` in it is misread otherwise. After a refusal the nightly load stops trying until the login changes or **Get it from eServices now** works |
| A load fails between midnight and 0230 Central | National blocks downloads then | Try later. The default, 0400 Eastern, is clear of it |
| `required tables failed` | Not a full CAPWATCH ZIP | Download all files, unedited |
| `shrink guard` | The new file has far fewer rows than the last one | Usually a partial file or a smaller unit's. Find out why before forcing it |
| `download date regression` | An older file than the one loaded | Get a fresh one |
| `/healthz` is fine and `/healthz/records` isn't | Records are old | It's the nightly load. See the CAPWATCH rows above |
| Everything on Google Cloud stopped at once | The spending cap turned billing off | Find what spent the money first. Then raise the budget, link billing, start the server |
| Admin says copies aren't reaching GitHub | The GitHub app was removed, the repository was made public or renamed, or the key is wrong | Fix what the message names. Notes wait safely in the Hub. To reconnect, run `deploy/feedback-app.mjs` again |
| One member's page is wrong | eServices is wrong, the record is new, or a rule is | Check the date on the page, then eServices, then `RULES.md` |

If nothing matches, read the log line by line, then `docs/ARCHITECTURE.md`. If it's a fault in the Hub, offer to open an issue, and show the person the text first so nothing about a member goes out.

**Undo an update:** check out the previous release tag and start it with `--build`. On Google Cloud, set `hub-image` back to the old tag. Take a backup or snapshot before updating.

## Change the code

- `server/` is TypeScript with Fastify and PostgreSQL. `web/` is React. Run `npm ci`, `npm run typecheck` and `npm test` in `server`, and `npm test` and `npm run build` in `web`.
- Rules live in `server/src/domain`. A rule change needs the regulation and paragraph in `docs/rules/RULES.md` and a test that fails without it.
- Test with the made-up wing. Never make a test from a real member. Its people have to be possible under the regulations: `server/test/demoRules.test.ts` checks their grades, positions, ratings and boards.
- Dates are calendar days in the wing's time zone. Use `server/src/domain/dates.ts`, not 24-hour arithmetic.
- Pages say things plainly and lead with what to do. Follow `web/src/words.ts`. Keep text readable at arm's length, and check it on a phone.
- Ribbon, insignia and logo artwork follows CAPR 39-1, CAPR 39-3 and the CAP brand guide. Never commit the CAP logo.
- Before a pull request, look through the whole diff for names, CAP IDs, emails and keys.
