#!/bin/bash
# Brings the server to the state its Google Cloud settings describe. Runs at
# boot and every five minutes, so a new image, setting or secret takes effect
# by itself. There is no SSH: read what it did with
#   gcloud compute instances get-serial-port-output readiness-hub
#
# Settings (instance metadata): hub-image, hub-host, hub-admins, hub-domains,
#   hub-orgid, hub-compose, and if notes go to GitHub, hub-feedback-repo and
#   hub-feedback-assign. Secrets (Secret Manager): hub-db-password,
#   hub-session-secret, hub-google-client-id, hub-google-client-secret,
#   hub-eservices-username, hub-eservices-password, hub-feedback-github.
set -euo pipefail
umask 077
exec 9>/run/hub-converge.lock
flock -n 9 || exit 0

META=http://metadata.google.internal/computeMetadata/v1
meta() { curl -sf --retry 5 -H 'Metadata-Flavor: Google' "$META/$1"; }
attr() { meta "instance/attributes/$1"; }
say() { echo "hub: $*"; }
# A setting that may not be there. Blank only when Google says it isn't.
maybe() {
  local reply code
  reply=$(mktemp -p /run)
  code=$(curl -s --retry 5 -o "$reply" -w '%{http_code}' -H 'Metadata-Flavor: Google' "$META/instance/attributes/$1")
  if [ "$code" = 200 ]; then cat "$reply"; elif [ "$code" != 404 ]; then rm -f "$reply"; say "could not read $1 ($code)" >&2; return 1; fi
  rm -f "$reply"
}

# --- Once ---
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  say "installing Docker"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  apt-get install -yq ca-certificates curl jq unattended-upgrades iproute2
  install -m 0755 -d /etc/apt/keyrings
  # shellcheck disable=SC1091
  . /etc/os-release
  curl -fsSL "https://download.docker.com/linux/$ID/gpg" -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/$ID $VERSION_CODENAME stable" >/etc/apt/sources.list.d/docker.list
  chmod a+r /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -yq docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi
if [ ! -f /swapfile ]; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null
  echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi
swapon -a
# Security updates by themselves, with a restart before dawn when one needs it.
cat >/etc/apt/apt.conf.d/52hub <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "02:00";
CONF
chmod 644 /etc/apt/apt.conf.d/52hub
cat >/etc/systemd/system/hub-converge.service <<'UNIT'
[Unit]
Description=Bring the Readiness Hub to its described state
After=network-online.target docker.service
[Service]
Type=oneshot
ExecStart=/bin/bash -c "umask 077; curl -sf --retry 5 -H 'Metadata-Flavor: Google' -o /run/hub-converge.sh http://metadata.google.internal/computeMetadata/v1/instance/attributes/startup-script && /bin/bash /run/hub-converge.sh 2>&1 | tee /dev/ttyS0"
UNIT
cat >/etc/systemd/system/hub-converge.timer <<'UNIT'
[Timer]
OnBootSec=5min
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable -q --now hub-converge.timer
timedatectl set-timezone America/New_York

# The spending cap acts on cost data that arrives hours late. Holding outbound
# traffic to 20 Mbit/s keeps those hours cheap whatever happens.
NIC=$(ip -o -4 route show default | awk '{print $5; exit}')
tc qdisc replace dev "$NIC" root tbf rate 20mbit burst 256kb latency 400ms

# --- Every time ---
TOKEN=$(meta instance/service-accounts/default/token | jq -r .access_token)
PROJECT=$(meta project/project-id)
# A secret nobody has filled in yet is blank. Any other failure stops here, so
# a hiccup at Google never blanks a working setting.
secret() {
  local reply code
  reply=$(mktemp -p /run)
  code=$(curl -s --retry 5 -o "$reply" -w '%{http_code}' -H "Authorization: Bearer $TOKEN" "https://secretmanager.googleapis.com/v1/projects/$PROJECT/secrets/$1/versions/latest:access")
  if [ "$code" = 200 ]; then jq -r .payload.data "$reply" | base64 -d | tr -d '\r\n'
  elif [ "$code" != 404 ]; then rm -f "$reply"; say "could not read $1 ($code)" >&2; return 1; fi
  rm -f "$reply"
}

HUB_IMAGE=$(attr hub-image)
HUB_HOST=$(attr hub-host)
DB_PASSWORD=$(secret hub-db-password)
SESSION_SECRET=$(secret hub-session-secret)
CLIENT_ID=$(secret hub-google-client-id)
CLIENT_SECRET=$(secret hub-google-client-secret)
ES_USER=$(secret hub-eservices-username)
ES_PASSWORD=$(secret hub-eservices-password)
NOTES_REPO=$(maybe hub-feedback-repo)
NOTES_ASSIGN=$(maybe hub-feedback-assign)
NOTES_KEY=
if [ -n "$NOTES_REPO" ]; then NOTES_KEY=$(secret hub-feedback-github); fi
[ -n "$DB_PASSWORD" ] && [ -n "$SESSION_SECRET" ] || { say "the generated secrets are missing"; exit 1; }

# These files live in memory. Docker keeps its own copy on the disk, which
# Google encrypts, so treat a snapshot of it as holding secrets and member data.
mkdir -p /run/hub /opt/hub
cat >/run/hub/db.env <<ENV
POSTGRES_DB=readiness
POSTGRES_USER=readiness
POSTGRES_PASSWORD=$DB_PASSWORD
ENV
cat >/run/hub/app.env <<ENV
DATABASE_URL=postgres://readiness:$DB_PASSWORD@db:5432/readiness
SESSION_SECRET=$SESSION_SECRET
AUTH_MODE=google
BASE_URL=https://$HUB_HOST
GOOGLE_CLIENT_ID=$CLIENT_ID
GOOGLE_CLIENT_SECRET=$CLIENT_SECRET
ALLOWED_DOMAINS=$(attr hub-domains)
ADMIN_EMAILS=$(attr hub-admins)
CAPWATCH_ORGID=$(attr hub-orgid)
ESERVICES_USERNAME=$ES_USER
ESERVICES_PASSWORD=$ES_PASSWORD
CAPWATCH_FETCH_CRON=0 4 * * *
FEEDBACK_GITHUB_REPO=$NOTES_REPO
FEEDBACK_GITHUB_KEY=$NOTES_KEY
FEEDBACK_GITHUB_ASSIGN=$NOTES_ASSIGN
BRAND_LOGO_FILE=/brand/logo.svg
BRAND_LOGO_WHITE_FILE=/brand/logo-white.png
TZ=America/New_York
ENV
attr hub-compose >/opt/hub/compose.yml
export HUB_IMAGE HUB_HOST

echo "$TOKEN" | docker login -u oauth2accesstoken --password-stdin "https://${HUB_IMAGE%%/*}" >/dev/null 2>&1
cd /opt/hub
docker compose -f compose.yml up -d --remove-orphans --wait --wait-timeout 240 --quiet-pull 2>&1 | grep -vE 'Running|Healthy|Waiting' || true
docker logout "https://${HUB_IMAGE%%/*}" >/dev/null 2>&1 || true
docker image prune -f >/dev/null

# Caddy waits longer after each failed certificate request, up to hours. Once
# the name points here and HTTPS still fails, start it over, at most hourly.
MY_IP=$(meta instance/network-interfaces/0/access-configs/0/external-ip)
HTTPS=waiting-for-name
NAME_IP=$(getent ahostsv4 "$HUB_HOST" | awk 'NR == 1 {print $1}' || true)
if [ "$NAME_IP" = "$MY_IP" ]; then
  if curl -sf -o /dev/null -m 10 "https://$HUB_HOST/healthz"; then HTTPS=ok
  else
    HTTPS=retrying
    if [ -z "$(find /run/hub/https-retry -mmin -60 2>/dev/null)" ]; then touch /run/hub/https-retry; docker compose -f compose.yml restart web >/dev/null 2>&1; fi
  fi
fi

HEALTH=$(docker compose -f compose.yml exec -T app node -e "fetch('http://127.0.0.1:8080/healthz').then(async r=>console.log(r.status,await r.text())).catch(e=>console.log('down',e.message))" </dev/null || echo down)
say "$(date '+%F %R') image ${HUB_IMAGE##*:} sign-in $([ -n "$CLIENT_SECRET" ] && echo set || echo waiting) nightly-login $([ -n "$ES_PASSWORD" ] && echo set || echo waiting) https $HTTPS health $HEALTH"
