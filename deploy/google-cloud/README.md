# The Hub on Google Cloud

One small server that looks after itself. It has no SSH: `converge.sh` runs at boot and every five minutes, and brings the server to whatever its Google Cloud settings say.

## Set it up

You need the `gcloud` tool, a Google Cloud billing account, and a Google Workspace account that can create projects.

```
gcloud auth login
export PROJECT=my-wing-hub BILLING=000000-000000-000000 HOST=readiness.mywing.org \
       DOMAINS=mywing.org ADMINS=me@mywing.org,backup@mywing.org ORGID=123
deploy/google-cloud/setup.sh plan    # says what it will make and what it costs, changes nothing
deploy/google-cloud/setup.sh go
```

It puts the spending cap in place before anything that costs money, and it's safe to run again if it stops partway. At the end it lists the steps only a person can do: the web name, the sign-in client, and typing the secrets into Secret Manager.

These are the commands that built Michigan Wing's server, gathered into one script. The script itself hasn't been run from start to finish on a new project yet, so read the plan, and tell us if a step trips.

## What's here

| Piece | What it does |
|---|---|
| `setup.sh` | Creates the project, spending cap, network, secrets and server |
| `converge.sh` | Installs Docker, reads settings and secrets, starts the Hub |
| `compose.yml` | The database, the app, and Caddy for HTTPS |
| `spend-cap/` | Turns billing off when the month's cost passes the budget |
| `build.sh`, `cloudbuild.yaml`, `brand.Dockerfile` | Build the image, with the CAP logo added privately |

## The spending cap

Google's budgets only send alerts, and its own spending caps don't cover servers. So the budget messages go to a small function that takes billing off the project once the cost passes the budget. **Everything stops until a person turns billing back on.**

- Cost data arrives hours late. The server's outbound traffic is held to 20 Mbit/s so those hours stay cheap.
- To start again: raise the budget first, or it will trip again. Then link billing to the project and start the server.
- Google may delete resources left without billing. The Hub's records come back from the next CAPWATCH load. Notices, feedback and the activity log would be lost.
- Test it any time with a pretend message. It really does turn billing off:
  `gcloud pubsub topics publish spend-cap --message='{"costAmount":26,"budgetAmount":25}'`

## Everyday jobs

Set `CLOUDSDK_CORE_PROJECT` to the project first. Each change takes effect within five minutes.

| Job | How |
|---|---|
| See what the server did last | `gcloud compute instances get-serial-port-output readiness-hub --zone=ZONE` and look for lines starting `hub:` |
| Read the app's log | Logs Explorer in the Cloud console, or `gcloud logging read 'logName:gcplogs'` |
| Fill in or change a secret | Secret Manager, open the secret, **New version** |
| Change who is an admin | `gcloud compute instances add-metadata readiness-hub --zone=ZONE --metadata=^:^hub-admins=one@example.org,two@example.org` |
| Get notes on GitHub | [Make the app](../../docs/DEPLOYMENT.md#get-notes-on-github) with `--google PROJECT`, then `add-metadata --metadata=hub-feedback-repo=OWNER/REPO,hub-feedback-assign=NAME` |
| Update the Hub | Build a new image tag, then `add-metadata --metadata=hub-image=...:TAG`. Put the old tag back to undo it |
| Update these files | `add-metadata --metadata-from-file=startup-script=converge.sh,hub-compose=compose.yml` |
| Go back to an earlier day | Make a disk from one of the last seven nightly snapshots |

To build an image from the committed code: `deploy/google-cloud/build.sh 3.0.1 logo.svg logo-white.png`.

## Sign-in

Create a Web application client under Google Auth Platform, with the audience set to **Internal**, so only accounts in your own Workspace can use it. The redirect address is `https://<your name>/auth/callback`. Put the client ID and secret in Secret Manager.

**Link to the Hub from your intranet; don't embed it.** Google's sign-in page refuses to open inside another page, and browsers hold back the sign-in cookie there.
