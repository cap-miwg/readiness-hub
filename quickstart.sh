#!/usr/bin/env bash
# Readiness Hub quickstart: docker compose up with a working .env.
# Usage: ./quickstart.sh [--demo]
#   --demo   add a made-up wing after startup (safe, no real members)
set -euo pipefail
cd "$(dirname "$0")"

DEMO=0
for arg in "$@"; do
  case "$arg" in
    --demo) DEMO=1 ;;
    -h|--help) sed -n '2,4p' "$0"; exit 0 ;;
  esac
done

command -v docker >/dev/null || { echo "docker is required: https://docs.docker.com/get-docker/"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "docker compose v2 is required"; exit 1; }

if [ ! -f .env ]; then
  echo "Creating .env from env.example with generated secrets..."
  cp env.example .env
  gen() { openssl rand -hex "$1" 2>/dev/null || head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
  DB_PW="$(gen 24)"; SESSION="$(gen 32)"
  # portable in-place edit (BSD and GNU sed)
  sed -i.bak -e "s|^DB_PASSWORD=.*|DB_PASSWORD=${DB_PW}|" \
             -e "s|^SESSION_SECRET=.*|SESSION_SECRET=${SESSION}|" .env
  rm -f .env.bak
  chmod 600 .env   # it holds secrets: readable by you alone
  echo "Wrote .env (AUTH_MODE=dev). Edit it to enable Google sign-in."
fi

# A port set in the shell wins over the settings file, as it does for compose.
PORT="${APP_PORT:-$(grep -E '^APP_PORT=' .env | cut -d= -f2 || true)}"
PORT="${PORT:-8080}"

echo "Building and starting containers..."
if ! docker compose up -d --build; then
  echo
  echo "It didn't start. If the message above says the port is in use, set APP_PORT"
  echo "in .env to another number, such as 8081, and run this again."
  exit 1
fi

echo -n "Waiting for the app to answer"
UP=0
for _ in $(seq 1 60); do
  if curl -fsS "http://localhost:${PORT}/healthz" >/dev/null 2>&1; then
    echo " ok"
    UP=1
    break
  fi
  echo -n "."
  sleep 2
done
if [ "$UP" = "0" ]; then
  echo
  echo "No answer after two minutes. See why with: docker compose logs app --tail 50"
  exit 1
fi

if [ "$DEMO" = "1" ]; then
  echo "Adding the made-up wing..."
  docker compose exec -T app node dist/cli.js seed-demo
fi

echo
echo "Readiness Hub is running: http://localhost:${PORT}"
echo "  - Sign in as admin@example.org, then use Find a member"
if [ "$DEMO" = "0" ]; then echo "  - It has no members yet. Add a made-up wing with: ./quickstart.sh --demo"; fi
echo "  - See what it's doing: docker compose logs -f app"
