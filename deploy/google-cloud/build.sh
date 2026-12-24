#!/bin/bash
# Build the committed code, with the CAP logo added, and store it privately.
#   deploy/google-cloud/build.sh 3.0.1 /path/to/logo.svg /path/to/logo-white.png
# Set CLOUDSDK_CORE_PROJECT first. Then point the server at it with hub-image.
set -euo pipefail
TAG=${1:?a version, such as 3.0.1}; LOGO=${2:-}; WHITE=${3:-}
PROJECT=${CLOUDSDK_CORE_PROJECT:?set this to the Google Cloud project}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT

# Only committed files go up, so nothing private in the folder can.
git -C "$ROOT" archive HEAD | tar -x -C "$WORK"
# Without the logo files the Hub shows the name in words.
if [ -n "$LOGO" ] && [ -n "$WHITE" ]; then cp "$LOGO" "$WORK/brand/logo.svg"; cp "$WHITE" "$WORK/brand/logo-white.png"; else echo "No logo files given: the name will show in words."; fi
grep -vx brand "$ROOT/.dockerignore" >"$WORK/.dockerignore"
# Without its own list, the upload follows .gitignore, which leaves the logos out.
echo '#!include:.dockerignore' >"$WORK/.gcloudignore"
gcloud builds submit "$WORK" --config="$WORK/deploy/google-cloud/cloudbuild.yaml" --region=us-central1 --substitutions=_TAG="$TAG",_REGION="${REGION:-us-east5}" \
  --service-account="projects/$PROJECT/serviceAccounts/hub-build@$PROJECT.iam.gserviceaccount.com"
