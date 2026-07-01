#!/usr/bin/env bash
# Typhoon end-to-end validation.
#
# Proves the whole product works: builds the packages, runs the Go tests, then
# scaffolds a fresh app with create-typhoon-app and smoke-tests it against real
# Postgres + Redis. This is the highest-signal check for a coding agent — a green
# run means create-typhoon-app produces a working, typesafe full-stack app.
#
# Requirements: Go 1.25+, Node 18+, Docker running.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

section() { printf '\n\033[1m== %s ==\033[0m\n' "$1"; }

section "1/5 Install + build the @typhoon/* packages"
npm install
npm run build

section "2/5 Go build + test (the typhoon runtime)"
go build ./...
go test ./...

section "3/5 Scaffold a fresh app with create-typhoon-app"
WORK="$(mktemp -d)"
cleanup() {
  if [ -d "$WORK/app" ]; then (cd "$WORK/app" && docker compose down -v >/dev/null 2>&1 || true); fi
  rm -rf "$WORK"
}
trap cleanup EXIT
node packages/create-typhoon-app/index.js "$WORK/app" --no-git
cd "$WORK/app"

section "4/5 Start Postgres + Redis and run the app smoke test"
docker compose up -d --wait >/dev/null 2>&1 \
  || echo "  (assuming Postgres/Redis already available on :5432 / :6379)"
SMOKE_SKIP_COMPOSE=1 SMOKE_PORT="${SMOKE_PORT:-8099}" ./scripts/smoke.sh

section "5/5 Type-check + build the scaffolded app"
npm run typecheck
go build ./...

printf '\n\033[32m\033[1m✔ Typhoon E2E passed — create-typhoon-app produces a working, typesafe app.\033[0m\n\n'
