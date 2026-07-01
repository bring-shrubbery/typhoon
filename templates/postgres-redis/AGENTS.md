# AGENTS.md — Typhoon app

Instructions for coding agents working in this repository.

## What this is

A Typhoon full-stack app. Go backend (typed RPC via `typhoon`), React + Vite
frontend, Postgres (sqlc + pgx), Redis (real-time). The Go types are the single
source of truth; the TypeScript client in `src/rpc/` is generated — **never edit
`src/rpc/` by hand.**

## Prerequisites

- Go 1.25+, Node 18+, Docker running.
- The `typhoon` CLI must be available (on PATH or in `node_modules/.bin`).

## Everyday commands

```bash
npm install            # frontend deps
npm run db:up          # start Postgres + Redis (docker compose)
npm run gen            # regenerate src/rpc from Go (safe anytime; no DB needed)
npm run dev            # full-stack dev server, hot reload
npm run typecheck      # type-check the frontend (run after gen)
make smoke             # end-to-end: services + build + API assertions
```

## Validate a change (do this before declaring success)

```bash
go build ./...         # backend compiles
npm run gen            # client regenerates cleanly
npm run typecheck      # frontend still type-checks against the new client
make smoke             # API behaves end to end (starts DB, runs migrations, curls the API)
```

`make smoke` is the highest-signal check: it boots Postgres + Redis, builds and
starts the server (running migrations), then creates/lists/toggles/deletes a task
and asserts the responses. A green smoke means the whole stack is wired correctly.

## Adding or changing an endpoint

1. Edit SQL in `db/queries.sql` (and add a migration in `db/migrations/` if the
   schema changes). Run `npm run gen` — this regenerates `internal/db` (sqlc) and
   the TS client.
2. Add/modify the handler in `tasks.go`; register it in `SetupApp` (`main.go`).
3. `go build ./...`, then `npm run gen`, then use `client.Tasks.<Method>` in `src/`.

## Gotchas

- `src/rpc/` is generated and git-ignored. If TypeScript errors reference missing
  `./rpc/...` modules, run `npm run gen`.
- Migrations are applied automatically on server startup, in filename order.
- Timestamps serialize as ISO strings (`created_at: string` in TS).
