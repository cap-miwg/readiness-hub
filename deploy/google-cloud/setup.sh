#!/bin/bash
# Create everything the Hub needs on Google Cloud, with a hard monthly cap.
# Safe to run again: it skips what already exists.
#
#   export PROJECT=my-wing-hub BILLING=000000-000000-000000 HOST=readiness.mywing.example.org \
#          DOMAINS=mywing.example.org ADMINS=me@mywing.example.org,backup@mywing.example.org ORGID=123
#   deploy/google-cloud/setup.sh plan     # says what it will do and what it costs, changes nothing
#   deploy/google-cloud/setup.sh go
#
# Optional: REGION (us-east5), CAP_USD (25), MACHINE (e2-small), NAME (readiness-hub).
# Needs gcloud, signed in as someone who may create projects and use the billing account.
set -euo pipefail
MODE=${1:-plan}
: "${PROJECT:?a new project id, 6 to 30 lowercase letters, digits and hyphens}" "${BILLING:?the billing account id}" "${HOST:?the web name people will type}"
: "${DOMAINS:?the Google Workspace domain whose members may sign in}" "${ADMINS:?at least one admin email, comma separated}" "${ORGID:?the CAPWATCH ORGID, which is not the charter number}"
REGION=${REGION:-us-east5}; ZONE=$REGION-a; CAP_USD=${CAP_USD:-25}; MACHINE=${MACHINE:-e2-small}; NAME=${NAME:-readiness-hub}
HERE=$(cd "$(dirname "$0")" && pwd)
export CLOUDSDK_CORE_DISABLE_PROMPTS=1

cat <<PLAN
Signed in as:  $(gcloud config get-value account 2>/dev/null)
Project:       $PROJECT, billed to $BILLING
Server:        $MACHINE in $ZONE, 20 GB disk, open to the internet on 80 and 443 only, no SSH
Web name:      https://$HOST
Who gets in:   Google accounts in $DOMAINS. Admins: $ADMINS
Cost:          about \$14 to \$18 a month for an e2-small. Check https://cloud.google.com/products/calculator
Hard cap:      past \$$CAP_USD in a month, billing comes off this project and everything in it stops
PLAN
[ "$MODE" = go ] || { echo; echo "Nothing was changed. Run it again with: go"; exit 0; }

step() { echo; echo "== $*"; }
have() { "$@" --format='value(name)' >/dev/null 2>&1; }
grant() { gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$1@$PROJECT.iam.gserviceaccount.com" --role="$2" --condition=None --format=none >/dev/null; }
# A new service account takes a few seconds to exist everywhere.
again() { for _ in 1 2 3 4 5 6; do "$@" && return 0; sleep 10; done; return 1; }

step "Project and billing"
gcloud projects describe "$PROJECT" >/dev/null 2>&1 || gcloud projects create "$PROJECT" --name="Readiness Hub"
gcloud billing projects link "$PROJECT" --billing-account="$BILLING" --format='value(billingEnabled)'
export CLOUDSDK_CORE_PROJECT=$PROJECT
gcloud services enable billingbudgets.googleapis.com cloudbilling.googleapis.com pubsub.googleapis.com cloudfunctions.googleapis.com run.googleapis.com \
  eventarc.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com logging.googleapis.com iam.googleapis.com
gcloud services enable compute.googleapis.com secretmanager.googleapis.com monitoring.googleapis.com
NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')

step "Accounts, each with only what it needs"
for sa in spend-cap hub-server hub-build; do have gcloud iam service-accounts describe "$sa@$PROJECT.iam.gserviceaccount.com" || gcloud iam service-accounts create "$sa" --display-name="Readiness Hub: $sa"; done
for r in billing.projectManager run.invoker eventarc.eventReceiver logging.logWriter; do again grant spend-cap "roles/$r"; done
again grant hub-server roles/logging.logWriter
for r in logging.logWriter artifactregistry.writer storage.admin; do again grant hub-build "roles/$r"; done

step "The spending cap, before anything that costs money"
have gcloud pubsub topics describe spend-cap || gcloud pubsub topics create spend-cap
BUDGETS=$(gcloud billing budgets list --billing-account="$BILLING" --format='value(displayName)')
if ! grep -qxF "$PROJECT monthly cap" <<<"$BUDGETS"; then
  gcloud billing budgets create --billing-account="$BILLING" --display-name="$PROJECT monthly cap" --budget-amount="${CAP_USD}USD" --filter-projects="projects/$NUMBER" --calendar-period=month \
    --threshold-rule=percent=0.6 --threshold-rule=percent=0.8 --threshold-rule=percent=1.0 --notifications-rule-pubsub-topic="projects/$PROJECT/topics/spend-cap"
fi
again gcloud functions deploy spend-cap --gen2 --region="$REGION" --runtime=python312 --entry-point=enforce --source="$HERE/spend-cap" --trigger-topic=spend-cap \
  --service-account="spend-cap@$PROJECT.iam.gserviceaccount.com" --trigger-service-account="spend-cap@$PROJECT.iam.gserviceaccount.com" \
  --set-env-vars="CAP_PROJECT=$PROJECT" --memory=256Mi --max-instances=1 --retry --ingress-settings=internal-only --no-allow-unauthenticated --format='value(state)'

step "Network and address"
have gcloud compute networks describe hub || gcloud compute networks create hub --subnet-mode=custom
have gcloud compute networks subnets describe "hub-$REGION" --region="$REGION" || gcloud compute networks subnets create "hub-$REGION" --network=hub --region="$REGION" --range=10.20.0.0/24 --enable-private-ip-google-access
have gcloud compute firewall-rules describe hub-web || gcloud compute firewall-rules create hub-web --network=hub --direction=INGRESS --allow=tcp:80,tcp:443 --source-ranges=0.0.0.0/0 --target-tags=hub
have gcloud compute addresses describe "$NAME" --region="$REGION" || gcloud compute addresses create "$NAME" --region="$REGION" --network-tier=STANDARD
IP=$(gcloud compute addresses describe "$NAME" --region="$REGION" --format='value(address)')

step "Secrets"
have gcloud secrets describe hub-db-password || openssl rand -hex 24 | tr -d '\n' | gcloud secrets create hub-db-password --replication-policy=automatic --data-file=-
have gcloud secrets describe hub-session-secret || openssl rand -hex 32 | tr -d '\n' | gcloud secrets create hub-session-secret --replication-policy=automatic --data-file=-
for s in hub-google-client-id hub-google-client-secret hub-eservices-username hub-eservices-password; do have gcloud secrets describe "$s" || gcloud secrets create "$s" --replication-policy=automatic; done
for s in hub-db-password hub-session-secret hub-google-client-id hub-google-client-secret hub-eservices-username hub-eservices-password; do
  gcloud secrets add-iam-policy-binding "$s" --member="serviceAccount:hub-server@$PROJECT.iam.gserviceaccount.com" --role=roles/secretmanager.secretAccessor --format=none >/dev/null
done

step "A private place for the image"
have gcloud artifacts repositories describe hub --location="$REGION" || gcloud artifacts repositories create hub --repository-format=docker --location="$REGION"
gcloud artifacts repositories add-iam-policy-binding hub --location="$REGION" --member="serviceAccount:hub-server@$PROJECT.iam.gserviceaccount.com" --role=roles/artifactregistry.reader --format=none >/dev/null

step "The server"
IMAGE=$REGION-docker.pkg.dev/$PROJECT/hub/app:${TAG:-first}
have gcloud compute resource-policies describe hub-daily --region="$REGION" || gcloud compute resource-policies create snapshot-schedule hub-daily --region="$REGION" --daily-schedule --start-time=07:00 --max-retention-days=7 --on-source-disk-delete=keep-auto-snapshots --storage-location=us
if ! have gcloud compute instances describe "$NAME" --zone="$ZONE"; then
  gcloud compute instances create "$NAME" --zone="$ZONE" --machine-type="$MACHINE" --image-family=debian-13 --image-project=debian-cloud --boot-disk-size=20GB --boot-disk-type=pd-balanced --boot-disk-device-name="$NAME" \
    --subnet="hub-$REGION" --network-tier=STANDARD --address="$IP" --tags=hub --service-account="hub-server@$PROJECT.iam.gserviceaccount.com" --scopes=cloud-platform \
    --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring --deletion-protection \
    --metadata="^;^enable-oslogin=TRUE;block-project-ssh-keys=TRUE;hub-image=$IMAGE;hub-host=$HOST;hub-domains=$DOMAINS;hub-admins=$ADMINS;hub-orgid=$ORGID" \
    --metadata-from-file="startup-script=$HERE/converge.sh,hub-compose=$HERE/compose.yml"
  gcloud compute disks add-resource-policies "$NAME" --zone="$ZONE" --resource-policies=hub-daily
fi

cat <<NEXT

Built. The server waits for an image, a web name and a sign-in client:

1. Build the image:   CLOUDSDK_CORE_PROJECT=$PROJECT REGION=$REGION $HERE/build.sh ${TAG:-first} logo.svg logo-white.png
2. Point $HOST at $IP (an A record).
3. Sign-in client:    https://console.cloud.google.com/auth/overview?project=$PROJECT
                      Audience "Internal", type "Web application", redirect address https://$HOST/auth/callback
4. Put the client ID and secret, and an eServices login with CAPWATCH permission, in Secret Manager yourself:
                      https://console.cloud.google.com/security/secret-manager?project=$PROJECT
5. Prove the cap works while nothing depends on it. This really does turn billing off:
                      gcloud pubsub topics publish spend-cap --project=$PROJECT --message='{"costAmount":999,"budgetAmount":$CAP_USD}'
                      then turn it back on: gcloud billing projects link $PROJECT --billing-account=$BILLING
See what the server is doing:  gcloud compute instances get-serial-port-output $NAME --project=$PROJECT --zone=$ZONE | grep hub:
NEXT
