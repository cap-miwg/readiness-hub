# Running the Hub for your wing

You need four things: a small server, a name for it, a Google sign-in client, and a member with CAPWATCH download permission.

## 1. The server

One Linux machine with Docker, 2 GB of memory and 20 GB of encrypted disk. Open ports 80 and 443 only. Point your chosen name (for example `readiness.miwg.cap.gov`) at it.

On Google Cloud, [deploy/google-cloud](../deploy/google-cloud/README.md) does all of this for you: a server with no remote login, daily snapshots, HTTPS, and a hard monthly spending cap.

Keep the Hub on its own machine. It holds member records, including cadets', so it shouldn't share a server with anything that is open to the public.

## 2. Google sign-in

In a Google Cloud project your wing owns, create an OAuth client of type "Web application" with this redirect address:

```
https://<your name>/auth/callback
```

Only accounts in the domains you list can get in.

## 3. Settings

```
git clone https://github.com/cap-miwg/readiness-hub && cd readiness-hub
./quickstart.sh            # writes the settings file with generated secrets
docker compose stop
```

Then edit the settings file it wrote:

| Setting | Value |
|---|---|
| `AUTH_MODE` | `google` |
| `BASE_URL` | `https://<your name>` |
| `HUB_HOST` | `<your name>` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | from step 2 |
| `ALLOWED_DOMAINS` | your wing's domain |
| `ADMIN_EMAILS` | at least two people |
| `CAPWATCH_ORGID` | your wing's ORGID (not its charter number; see [CAPWATCH.md](CAPWATCH.md)) |
| `ESERVICES_USERNAME`, `ESERVICES_PASSWORD` | the member who downloads CAPWATCH. Put the password in single quotes: a `$` in it is misread otherwise |

Put the official logo files in `brand/` (see `brand/README.md`).

## 4. Start it

```
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

You don't have to store an eServices login. Leave those two settings empty and choose a CAPWATCH ZIP under **Admin** whenever you want fresh records. Ask your wing's IT officer which way your wing prefers.

The start command adds HTTPS with a certificate that renews itself, and a rolling week of backups in `backups/`. Sign in, open **Admin**, and choose **Get it from eServices now**, or pick your ZIP. With a login stored, it refreshes itself at 0400 every night.

## Keeping it going

- **Watch one address.** Point a free uptime monitor at `https://<your name>/healthz/records`. It answers normally while the Hub is up and its records are recent, and fails when either stops being true. When the records go stale, the CAPWATCH login has usually lapsed: the annual security course, the attestation, or a changed password. (`/healthz` checks only that the Hub and its database are up.)
- **Read what people tell you.** Notes sent from the bottom of any page are listed under Admin. They stay on your server.
- **Updates.** Check out a release tag, then run the start command again with `--build`. The database upgrades itself.
- **Two people, always.** Two admins and, ideally, two members with CAPWATCH permission.
- **When someone leaves.** Taking a name off `ADMIN_EMAILS` and running the start command again removes their admin access at once. Suspending a Google account stops new sign-ins, but a session already open can last up to 30 days. To end it now, use **Sign everyone out** under Admin.
- **Keep a copy somewhere else.** The nightly backups sit on the same disk as the Hub, so they don't survive losing the machine. Turn on your provider's scheduled disk snapshots, or copy `backups/` to storage only the two admins can open. Those files hold member data.
- **If the server dies.** Set up a new one, restore the settings file, and load the latest CAPWATCH file. That is a complete recovery apart from notices, feedback and the activity log, which are in the nightly backup and restore with `pg_restore`.

## Local preview

`AUTH_MODE=dev` replaces sign-in with a box that opens any member's page. It is for one person on one computer. The server refuses to pair it with Google settings, and refuses real records unless `DEV_ALLOW_REAL_INGEST=true` is set on purpose. Never expose it to a network.
