# AGENTS.md — Typhoon (the framework)

Guidance for coding agents working on **Typhoon itself** (not an app built with
it — that has its own `AGENTS.md` inside each template).

## What this repo is

Typhoon is a fork of [tygor](https://github.com/ahimsalabs/tygor) plus a
batteries-included distribution around it. Pieces:

| Path | What it is |
|---|---|
| `typhoon/` | Go runtime: `App`, `Service`, `Query`/`Exec`/`Stream`, `LiveValue` |
| `typhoongen/` | Go → TypeScript generator |
| `cmd/typhoon/` | the `typhoon` CLI (`gen` / `check` / `dev`) |
| `middleware/`, `internal/` | net/http middleware + discovery/runner plumbing |
| `packages/client/` | `@typhoon/client` — the TS runtime client |
| `packages/vite-plugin/` | `@typhoon/vite-plugin` — hot reload + devtools |
| `packages/create-typhoon-app/` | the `npx create-typhoon-app` scaffolder |
| `templates/postgres-redis/` | the default app template (Go + React + PG + Redis) |

The module path is `typhoon.dev`; the npm scope is `@typhoon/*`.

## Prerequisites

- **Go 1.25+**, **Node 18+**, **Docker** running (for Postgres + Redis).

## Validate the whole user experience (do this first)

```bash
./scripts/e2e.sh          # or: make e2e
```

This is the single highest-signal check. It:

1. installs + builds the `@typhoon/*` packages,
2. runs `go build ./...` and `go test ./...`,
3. scaffolds a fresh app with `create-typhoon-app`,
4. boots Postgres + Redis and runs the app's smoke test (migrations + full
   Tasks API over HTTP),
5. type-checks and builds the scaffolded app.

A green run means: **`npx create-typhoon-app` produces a working, end-to-end
typesafe app.** Always run this after touching the runtime, generator, client,
vite-plugin, CLI, or template.

## Validate individual pieces

```bash
go build ./... && go test ./...          # the Go runtime + generator
npm install && npm run build             # @typhoon/client + @typhoon/vite-plugin
npm run typecheck --workspace @typhoon/vite-plugin

# Scaffold + run an app by hand:
node packages/create-typhoon-app/index.js /tmp/demo --no-git
cd /tmp/demo && docker compose up -d --wait && make smoke
```

## How the generator finds an app (important)

`typhoon gen` uses the **source provider** (static AST analysis via
`go/packages`) — it does *not* run your app. It looks for an exported function
returning `*typhoon.App` (e.g. `SetupApp`) and reads the `Register(...)` calls
and handler signatures. Keep `SetupApp()` argument-free and register handlers
that are statically resolvable (package-level funcs or method values).

## Local vs published wiring

Nothing is published to npm / a Go proxy yet, so `create-typhoon-app` runs in
**local mode**: it rewrites the scaffolded app's `go.mod` `replace typhoon.dev =>
<this checkout>` and points its `@typhoon/*` deps at `file:<checkout>/packages/*`,
then builds the `typhoon` CLI into the app's `node_modules/.bin`. Templates are
authored with a `replace typhoon.dev => ../../` that works in-repo.

## Conventions

- Commit atomically with clear messages; the repo uses no-gpg-sign commits.
- The rename from tygor is mechanical (`tygor`→`typhoon`, `@tygor/*`→`@typhoon/*`,
  module `tygor.dev`→`typhoon.dev`). If you pull upstream changes, re-apply it.
- See [`KNOWN_ISSUES.md`](./KNOWN_ISSUES.md) (e.g. the ExecImport runner on Go 1.26).
