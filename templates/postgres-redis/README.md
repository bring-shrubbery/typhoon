# 🌀 Typhoon app

A full-stack, end-to-end typesafe app: **Go** backend, **React + Vite** frontend,
**Postgres** (sqlc + pgx) and **Redis** (real-time sync) wired in.

## Quick start

```bash
npm install          # install frontend deps
npm run db:up        # start Postgres + Redis (Docker)
npm run dev          # start Go + Vite with hot reload
```

Open http://localhost:5173. Open a second tab to watch real-time sync.

> Requires **Go 1.25+**, **Node 18+**, and **Docker**.

## How it works

- **`types.go` / `tasks.go`** — your API. Plain Go functions registered with
  `typhoon.Query` (GET) and `typhoon.Exec` (POST) in `main.go`.
- **`db/migrations/*.sql`** — schema, applied automatically on server start.
- **`db/queries.sql`** — SQL that `sqlc` turns into the typed `internal/db` package.
- **`typhoon gen`** — reads your Go and regenerates `src/rpc/` (types, client
  manifest, Zod schemas). The Vite plugin runs it automatically on save.
- **`src/App.tsx`** — the frontend, calling `client.Tasks.*` with full types.

Change a Go struct or a SQL column and your TypeScript stops compiling until you
fix it. That's the whole point.

## Adding an endpoint

1. Add SQL to `db/queries.sql`, run `make gen` (regenerates `internal/db` + client).
2. Add a handler in `tasks.go`, register it in `main.go`'s `SetupApp`.
3. Call `client.Tasks.YourMethod({...})` from the frontend — fully typed.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Full-stack dev server (Go + Vite, hot reload) |
| `npm run build` | Production build |
| `npm run gen` | Regenerate the typed client from Go |
| `npm run typecheck` | Type-check the frontend |
| `make smoke` | End-to-end smoke test (services + API assertions) |
| `make help` | List all make targets |

## Project layout

```
.
├── main.go                 # server entry, wiring, SetupApp (typhoon discovers this)
├── types.go                # request/response types (validate tags → Zod)
├── tasks.go                # handlers + Redis real-time broadcast
├── db/
│   ├── migrations/*.sql     # schema (source of truth for sqlc + migrator)
│   └── queries.sql          # sqlc queries
├── internal/
│   ├── database/            # pgx pool, migrator, redis (hand-written)
│   └── db/                  # sqlc-generated typed queries
├── src/
│   ├── App.tsx              # frontend
│   └── rpc/                 # generated client (git-ignored)
├── docker-compose.yml       # Postgres + Redis
└── vite.config.ts           # Vite + @typhoon/vite-plugin
```

See [`AGENTS.md`](./AGENTS.md) for the exact commands to build, run, and validate.
