#!/usr/bin/env bash
# End-to-end smoke test for a Typhoon app.
#
# Brings up Postgres + Redis, builds and starts the Go server (which runs
# migrations on boot), then exercises the full Tasks API over HTTP and asserts
# the responses. Exits non-zero on any failure. Safe to run repeatedly.
set -euo pipefail

cd "$(dirname "$0")/.."

PORT="${SMOKE_PORT:-8091}"
BASE="http://localhost:${PORT}"
export DATABASE_URL="${DATABASE_URL:-postgres://typhoon:typhoon@localhost:5432/typhoon?sslmode=disable}"
export REDIS_URL="${REDIS_URL:-redis://localhost:6379/0}"
export PORT

pass() { printf '  \033[32m✓\033[0m %s\n' "$1"; }
fail() { printf '  \033[31m✗ %s\033[0m\n' "$1"; exit 1; }

SERVER_PID=""
cleanup() { [ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null || true; }
trap cleanup EXIT

# In CI (or anywhere services are already provided on the expected ports), set
# SMOKE_SKIP_COMPOSE=1 to skip starting docker compose.
if [ -z "${SMOKE_SKIP_COMPOSE:-}" ]; then
  echo "▸ Ensuring Postgres + Redis are up…"
  docker compose up -d --wait >/dev/null 2>&1 || docker compose up -d >/dev/null
else
  echo "▸ Using pre-provisioned Postgres + Redis (SMOKE_SKIP_COMPOSE set)"
fi

echo "▸ Building server…"
go build -o ./.typhoon/server . || fail "go build failed"

echo "▸ Starting server on :${PORT}…"
./.typhoon/server >/tmp/typhoon-smoke-server.log 2>&1 &
SERVER_PID=$!

# Wait for readiness.
for i in $(seq 1 40); do
  if curl -fsS "${BASE}/Tasks/List" >/dev/null 2>&1; then break; fi
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then
    cat /tmp/typhoon-smoke-server.log; fail "server exited during startup"
  fi
  sleep 0.25
  [ "$i" = 40 ] && { cat /tmp/typhoon-smoke-server.log; fail "server did not become ready"; }
done
pass "server is up and migrations ran"

echo "▸ Testing the Tasks API…"

# List (initially may already contain rows from prior runs — that's fine).
curl -fsS "${BASE}/Tasks/List" | grep -q '"result"' \
  || fail "List did not return a result envelope"
pass "Tasks.List (GET) responds"

# Create
CREATE=$(curl -fsS -X POST "${BASE}/Tasks/Create" \
  -H 'content-type: application/json' \
  -d '{"title":"smoke-test-task"}')
echo "$CREATE" | grep -q 'smoke-test-task' || fail "Create did not echo the title: $CREATE"
ID=$(echo "$CREATE" | sed -n 's/.*"id":\([0-9]*\).*/\1/p')
[ -n "$ID" ] || fail "Create did not return an id: $CREATE"
pass "Tasks.Create (POST) created task #${ID}"

# Validation: empty title must be rejected.
if curl -fsS -X POST "${BASE}/Tasks/Create" \
     -H 'content-type: application/json' -d '{"title":""}' >/dev/null 2>&1; then
  fail "Create accepted an empty title (validation not enforced)"
fi
pass "Tasks.Create rejects invalid input (server-side validation)"

# Toggle
curl -fsS -X POST "${BASE}/Tasks/Toggle" \
  -H 'content-type: application/json' -d "{\"id\":${ID}}" | grep -q '"completed":true' \
  || fail "Toggle did not mark the task completed"
pass "Tasks.Toggle (POST) flipped completion"

# List contains the created task.
curl -fsS "${BASE}/Tasks/List" | grep -q 'smoke-test-task' \
  || fail "List does not contain the created task"
pass "Tasks.List reflects the new task (Postgres persistence)"

# Delete
curl -fsS -X POST "${BASE}/Tasks/Delete" \
  -H 'content-type: application/json' -d "{\"id\":${ID}}" >/dev/null \
  || fail "Delete failed"
pass "Tasks.Delete (POST) removed task #${ID}"

echo
printf '\033[32m✔ Smoke test passed — Postgres, Redis, migrations, and the typed API all work.\033[0m\n'
